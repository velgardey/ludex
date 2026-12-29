package catalog

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"sort"
	"strings"
	"sync"
)

type credit struct {
	tmdbTitleResponse
	Job   string `json:"job"`
	Adult bool   `json:"adult"`
}

func (s *Service) creditRequest(ctx context.Context, path string, params url.Values, out any) error {
	if s.cfg.TMDBToken == "" {
		params.Set("api_key", s.cfg.TMDBKey)
	}
	endpoint := strings.TrimRight(s.cfg.TMDBBaseURL, "/") + path + "?" + params.Encode()
	req, err := s.newRequest(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return err
	}
	if s.cfg.TMDBToken != "" {
		req.Header.Set("Authorization", "Bearer "+s.cfg.TMDBToken)
	}
	return s.doJSON(req, out)
}

func (s *Service) personCredits(ctx context.Context, name, kind, job string) (map[int]credit, error) {
	var people struct {
		Results []struct {
			ID    int
			Name  string
			Adult bool
		}
	}
	err := s.creditRequest(ctx, "/search/person", url.Values{"query": {name}, "include_adult": {"false"}}, &people)
	if err != nil {
		return nil, err
	}
	// Keep TMDB relevance as the tie-breaker for namesakes and aliases.
	id := 0
	for _, p := range people.Results {
		if p.Adult || p.ID <= 0 {
			continue
		}
		if id == 0 {
			id = p.ID
		}
		if strings.EqualFold(p.Name, name) {
			id = p.ID
			break
		}
	}
	if id == 0 {
		return nil, nil
	}
	var roles struct{ Cast, Crew []credit }
	if err := s.creditRequest(ctx, fmt.Sprintf("/person/%d/%s_credits", id, kind), url.Values{}, &roles); err != nil {
		return nil, err
	}
	items := roles.Cast
	if job != "" {
		items = roles.Crew
	}
	result := make(map[int]credit)
	for _, item := range items {
		if !item.Adult && item.ID > 0 && (job == "" || item.Job == job) {
			result[item.ID] = item
		}
	}
	return result, nil
}

type creditMatch struct {
	hit  Hit
	date string
	id   int
}

func (s *Service) browseCredits(ctx context.Context, q BrowseQuery) ([]Hit, bool, error) {
	kind := "movie"
	if q.Media == "show" {
		kind = "tv"
	}
	var candidates map[int]credit
	for _, role := range []struct{ name, job string }{{q.Actor, ""}, {q.Creator, "Creator"}, {q.Director, "Director"}} {
		if role.name == "" {
			continue
		}
		items, err := s.personCredits(ctx, role.name, kind, role.job)
		if err != nil {
			return nil, false, err
		}
		if candidates == nil {
			candidates = items
		} else {
			for id := range candidates {
				if _, ok := items[id]; !ok {
					delete(candidates, id)
				}
			}
		}
		if len(candidates) == 0 {
			return []Hit{}, false, nil
		}
	}
	from, to := q.dateRange()
	var matches []creditMatch
	for _, item := range candidates {
		title, date := item.Title, item.ReleaseDate
		if q.Media == "show" {
			title, date = item.Name, item.FirstAirDate
		}
		if strings.TrimSpace(title) == "" || item.VoteAverage < q.MinRating || q.Language != "" && q.Language != item.OriginalLanguage {
			continue
		}
		if date < from || to != "" && (date == "" || date > to) {
			continue
		}
		if len(q.Genres) > 0 && !slices.ContainsFunc(item.GenreIDs, func(id int) bool { return slices.Contains(q.Genres, id) }) {
			continue
		}
		hit := tmdbHit(item.ID, q.Media, title, item.ReleaseDate, item.FirstAirDate, item.PosterPath, item.BackdropPath, item.Overview)
		hit.Rating, hit.Popularity, hit.OriginalLanguage = item.VoteAverage, item.Popularity, item.OriginalLanguage
		hit.Genres = genreNames(q.Media, item.GenreIDs)
		matches = append(matches, creditMatch{hit, date, item.ID})
	}
	sort.Slice(matches, func(i, j int) bool {
		a, b := matches[i], matches[j]
		switch q.Sort {
		case "rating":
			if a.hit.Rating != b.hit.Rating {
				return a.hit.Rating > b.hit.Rating
			}
		case "popular":
			if a.hit.Popularity != b.hit.Popularity {
				return a.hit.Popularity > b.hit.Popularity
			}
		case "newest":
			if a.date != b.date {
				return a.date > b.date
			}
		case "oldest":
			if a.date != b.date {
				return a.date != "" && (b.date == "" || a.date < b.date)
			}
		}
		if a.hit.Title != b.hit.Title {
			return a.hit.Title < b.hit.Title
		}
		return a.id < b.id
	})
	start := (q.Page - 1) * BrowsePageSize
	if start >= len(matches) {
		return []Hit{}, false, nil
	}
	end := min(len(matches), start+BrowsePageSize)
	page := matches[start:end]
	// Credits do not include networks, runtimes or TV status. Check just this
	// candidate page to bound upstream requests even for very prolific actors.
	if q.Region != "" || q.RuntimeMin > 0 || q.RuntimeMax > 0 || q.Network > 0 || q.Media == "show" && q.Status != "" {
		if err := s.checkCreditDetails(ctx, kind, q, page); err != nil {
			return nil, false, err
		}
	}
	hits := make([]Hit, 0, len(page))
	for _, item := range page {
		if item.id != 0 {
			hits = append(hits, item.hit)
		}
	}
	return hits, end < len(matches), nil
}

type creditDetails struct {
	Runtime      int
	Episodes     []int `json:"episode_run_time"`
	Networks     []struct{ ID int }
	Status       string
	ReleaseDates struct {
		Results []struct {
			Region string `json:"iso_3166_1"`
		}
	} `json:"release_dates"`
}

func (d creditDetails) matches(q BrowseQuery) bool {
	if q.Region != "" {
		found := false
		for _, release := range d.ReleaseDates.Results {
			if release.Region == q.Region {
				found = true
				break
			}
		}
		if !found {
			return false
		}
	}
	if q.Status == "ongoing" && d.Status != "Returning Series" && d.Status != "In Production" {
		return false
	}
	if q.Status == "finished" && d.Status != "Ended" && d.Status != "Canceled" {
		return false
	}
	if q.Network != 0 && !slices.ContainsFunc(d.Networks, func(n struct{ ID int }) bool { return n.ID == q.Network }) {
		return false
	}
	if q.RuntimeMin == 0 && q.RuntimeMax == 0 {
		return true
	}
	return slices.ContainsFunc(append(d.Episodes, d.Runtime), func(n int) bool { return n > 0 && n >= q.RuntimeMin && (q.RuntimeMax == 0 || n <= q.RuntimeMax) })
}

func (s *Service) checkCreditDetails(ctx context.Context, kind string, q BrowseQuery, page []creditMatch) error {
	var wg sync.WaitGroup
	var once sync.Once
	var failure error
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	for worker := range min(4, len(page)) {
		wg.Go(func() {
			for i := worker; i < len(page); i += 4 {
				var d creditDetails
				params := url.Values{}
				if q.Region != "" {
					params.Set("append_to_response", "release_dates")
				}
				if err := s.creditRequest(ctx, fmt.Sprintf("/%s/%d", kind, page[i].id), params, &d); err != nil {
					once.Do(func() { failure = err; cancel() })
					return
				}
				if !d.matches(q) {
					page[i].id = 0
				}
			}
		})
	}
	wg.Wait()
	return failure
}
