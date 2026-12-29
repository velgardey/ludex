package catalog

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// TMDB discover has a fixed page size and caps traversal at 500 pages.
const BrowsePageSize = 20
const MaxBrowsePage = 500

type BrowseQuery struct {
	Media, Sort, Language, Region    string
	Actor, Director, Creator, Status string
	RuntimeMin, RuntimeMax, Network  int
	YearFrom, YearTo, Page           int
	MinRating                        float64
	Genres, Platforms                []int
}

func ParseBrowse(values url.Values) (BrowseQuery, error) {
	q := BrowseQuery{Media: values.Get("media"), Sort: values.Get("sort"), Page: 1, Language: strings.ToLower(values.Get("language")), Region: strings.ToUpper(values.Get("region"))}
	if q.Media != "game" && q.Media != "movie" && q.Media != "show" {
		return q, ErrInvalidQuery
	}
	q.Status = values.Get("status")
	if q.Status != "" {
		if q.Media == "show" {
			if q.Status != "ongoing" && q.Status != "finished" {
				return q, ErrInvalidQuery
			}
		} else if q.Status != "upcoming" && q.Status != "released" {
			return q, ErrInvalidQuery
		}
	}
	for key, target := range map[string]*string{"actor": &q.Actor, "director": &q.Director, "creator": &q.Creator} {
		name := strings.TrimSpace(values.Get(key))
		if name == "" {
			continue
		}
		if !utf8.ValidString(name) || utf8.RuneCountInString(name) > 120 || strings.IndexFunc(name, unicode.IsControl) >= 0 {
			return q, ErrInvalidQuery
		}
		if q.Media == "game" || key == "director" && q.Media != "movie" || key == "creator" && q.Media != "show" {
			return q, ErrInvalidQuery
		}
		*target = name
	}
	for key, target := range map[string]*int{"runtimeMin": &q.RuntimeMin, "runtimeMax": &q.RuntimeMax, "network": &q.Network} {
		if raw := values.Get(key); raw != "" {
			n, err := strconv.Atoi(raw)
			if err != nil || n < 1 || q.Media == "game" {
				return q, ErrInvalidQuery
			}
			if key == "network" {
				if q.Media != "show" || n > 1_000_000 {
					return q, ErrInvalidQuery
				}
			} else if n > 1440 {
				return q, ErrInvalidQuery
			}
			*target = n
		}
	}
	if q.RuntimeMax != 0 && q.RuntimeMin > q.RuntimeMax {
		return q, ErrInvalidQuery
	}
	switch q.Sort {
	case "":
		q.Sort = "popular"
	case "popular", "rating", "newest", "oldest", "title":
	default:
		return q, ErrInvalidQuery
	}
	if q.Language != "" && (!validRegion(strings.ToUpper(q.Language)) || q.Media == "game") {
		return q, ErrInvalidQuery
	}
	if q.Region != "" && (!validRegion(q.Region) || q.Media != "movie") {
		return q, ErrInvalidQuery
	}
	if values.Get("platform") != "" && q.Media != "game" {
		return q, ErrInvalidQuery
	}
	if raw := values.Get("page"); raw != "" {
		page, err := strconv.Atoi(raw)
		if err != nil || page < 1 || page > MaxBrowsePage {
			return q, ErrInvalidQuery
		}
		q.Page = page
	}
	for name, target := range map[string]*int{"yearFrom": &q.YearFrom, "yearTo": &q.YearTo} {
		if raw := values.Get(name); raw != "" {
			n, err := strconv.Atoi(raw)
			if err != nil || n < 1800 || n > 3000 {
				return q, ErrInvalidQuery
			}
			*target = n
		}
	}
	if q.YearTo != 0 && q.YearFrom > q.YearTo {
		return q, ErrInvalidQuery
	}
	if raw := values.Get("minRating"); raw != "" {
		r, err := strconv.ParseFloat(raw, 64)
		if err != nil || math.IsNaN(r) || r < 0 || r > 10 {
			return q, ErrInvalidQuery
		}
		q.MinRating = r
	}
	for name, target := range map[string]*[]int{"genre": &q.Genres, "platform": &q.Platforms} {
		if raw := values.Get(name); raw != "" {
			for _, id := range strings.Split(raw, ",") {
				n, err := strconv.Atoi(id)
				if err != nil || n < 1 || n > 1_000_000 || len(*target) >= 32 {
					return q, ErrInvalidQuery
				}
				*target = append(*target, n)
			}
		}
	}
	return q, nil
}

func (s *Service) Browse(ctx context.Context, q BrowseQuery) ([]Hit, bool, error) {
	if from, to := q.dateRange(); to != "" && from > to {
		return []Hit{}, false, nil
	}
	encoded, _ := json.Marshal(q)
	key := "browse" + string(encoded)
	if hits, more, ok := s.getCachedHits(key); ok {
		return hits, more, nil
	}
	var hits []Hit
	var more bool
	var err error
	if q.Media == "game" {
		if !s.igdbConfigured() {
			return nil, false, ErrProviderUnconfigured
		}
		hits, err = s.igdbResults(ctx, q.gameQuery(), BrowsePageSize+1)
		if len(hits) > BrowsePageSize {
			more = true
			hits = hits[:BrowsePageSize]
		}
	} else {
		if !s.tmdbConfigured() {
			return nil, false, ErrProviderUnconfigured
		}
		if q.HasPerson() {
			hits, more, err = s.browseCredits(ctx, q)
		} else {
			var pages int
			hits, pages, err = s.discoverTMDB(ctx, q)
			more = q.Page < pages
		}
	}
	if err != nil {
		return nil, false, err
	}
	more = more && q.Page < MaxBrowsePage
	s.setCachedHits(key, hits, more)
	return hits, more, nil
}

func joinIDs(ids []int, sep string) string {
	parts := make([]string, len(ids))
	for i, id := range ids {
		parts[i] = strconv.Itoa(id)
	}
	return strings.Join(parts, sep)
}

func (s *Service) discoverTMDB(ctx context.Context, q BrowseQuery) ([]Hit, int, error) {
	kind, date, title := "movie", "primary_release_date", "title"
	if q.Media == "show" {
		kind, date, title = "tv", "first_air_date", "name"
	}
	endpoint, err := url.Parse(strings.TrimRight(s.cfg.TMDBBaseURL, "/") + "/discover/" + kind)
	if err != nil {
		return nil, 0, err
	}
	params := endpoint.Query()
	params.Set("page", strconv.Itoa(q.Page))
	params.Set("include_adult", "false")
	params.Set("sort_by", map[string]string{"popular": "popularity.desc", "rating": "vote_average.desc", "newest": date + ".desc", "oldest": date + ".asc", "title": title + ".asc"}[q.Sort])
	if q.Sort == "rating" {
		params.Set("vote_count.gte", "50")
	}
	if q.MinRating > 0 {
		params.Set("vote_average.gte", strconv.FormatFloat(q.MinRating, 'f', -1, 64))
	}
	if q.Language != "" {
		params.Set("with_original_language", q.Language)
	}
	if q.Region != "" {
		params.Set("region", q.Region)
	}
	if len(q.Genres) > 0 {
		params.Set("with_genres", joinIDs(q.Genres, "|"))
	}
	from, to := q.dateRange()
	if from != "" {
		params.Set(date+".gte", from)
	}
	if to != "" {
		params.Set(date+".lte", to)
	}
	if q.Status == "ongoing" {
		params.Set("with_status", "0|2")
	}
	if q.Status == "finished" {
		params.Set("with_status", "3|4")
	}
	if q.Network > 0 {
		params.Set("with_networks", strconv.Itoa(q.Network))
	}
	if q.RuntimeMin > 0 {
		params.Set("with_runtime.gte", strconv.Itoa(q.RuntimeMin))
	}
	if q.RuntimeMax > 0 {
		params.Set("with_runtime.lte", strconv.Itoa(q.RuntimeMax))
	}
	return s.tmdbResults(ctx, endpoint, params, q.Media, BrowsePageSize)
}

func (q BrowseQuery) HasPerson() bool { return q.Actor != "" || q.Director != "" || q.Creator != "" }

func (q BrowseQuery) dateRange() (string, string) {
	var from, to string
	today := time.Now().UTC()
	if q.YearFrom != 0 {
		from = fmt.Sprintf("%04d-01-01", q.YearFrom)
	}
	if q.YearTo != 0 {
		to = fmt.Sprintf("%04d-12-31", q.YearTo)
	}
	if q.Status == "upcoming" {
		from = max(from, today.AddDate(0, 0, 1).Format(time.DateOnly))
	} else if q.Status == "released" || (q.Sort == "newest" && q.YearTo == 0 && q.YearFrom <= today.Year()) {
		if to == "" || to > today.Format(time.DateOnly) {
			to = today.Format(time.DateOnly)
		}
	}
	return from, to
}

func (q BrowseQuery) gameQuery() string {
	order := map[string]string{"popular": "total_rating_count desc", "rating": "total_rating desc", "newest": "first_release_date desc", "oldest": "first_release_date asc", "title": "name asc"}[q.Sort]
	where := []string{"cover != null", "first_release_date != null"}
	if len(q.Platforms) > 0 {
		where = append(where, "platforms = ("+joinIDs(q.Platforms, ",")+")")
	}
	if len(q.Genres) > 0 {
		where = append(where, "genres = ("+joinIDs(q.Genres, ",")+")")
	}
	start := func(y int) int64 { return time.Date(y, 1, 1, 0, 0, 0, 0, time.UTC).Unix() }
	if q.YearFrom != 0 {
		where = append(where, fmt.Sprintf("first_release_date >= %d", start(q.YearFrom)))
	}
	if q.YearTo != 0 {
		where = append(where, fmt.Sprintf("first_release_date < %d", start(q.YearTo+1)))
	}
	if q.Status == "upcoming" {
		where = append(where, fmt.Sprintf("first_release_date > %d", time.Now().Unix()))
		if q.Sort == "popular" {
			order = "hypes desc"
		}
	} else if q.Status == "released" || q.Sort == "newest" && q.YearTo == 0 && q.YearFrom <= time.Now().UTC().Year() {
		where = append(where, fmt.Sprintf("first_release_date <= %d", time.Now().Unix()))
	}
	if q.Sort == "rating" {
		where = append(where, "total_rating_count >= 10")
	}
	if q.Sort == "popular" && q.Status != "upcoming" {
		where = append(where, "total_rating_count != null")
	}
	if q.MinRating > 0 {
		where = append(where, "total_rating >= "+strconv.FormatFloat(q.MinRating*10, 'f', -1, 64))
	}
	return fmt.Sprintf(igdbFields+" where %s; sort %s; limit %d; offset %d;", strings.Join(where, " & "), order, BrowsePageSize+1, (q.Page-1)*BrowsePageSize)
}

var tmdbGenres = map[int]string{
	28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy",
	80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
	14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music",
	9648: "Mystery", 10749: "Romance", 878: "Science Fiction", 10770: "TV Movie",
	53: "Thriller", 10752: "War", 37: "Western", 10759: "Action & Adventure",
	10762: "Kids", 10763: "News", 10764: "Reality", 10765: "Sci-Fi & Fantasy",
	10766: "Soap", 10767: "Talk", 10768: "War & Politics",
}

var gameGenres = map[int]string{
	2: "Point-and-click", 4: "Fighting", 5: "Shooter", 7: "Music",
	8: "Platform", 9: "Puzzle", 10: "Racing", 11: "Real Time Strategy (RTS)",
	12: "Role-playing (RPG)", 13: "Simulator", 14: "Sport", 15: "Strategy",
	16: "Turn-based strategy (TBS)", 24: "Tactical", 25: "Hack and slash/Beat 'em up", 26: "Quiz/Trivia",
	30: "Pinball", 31: "Adventure", 32: "Indie", 33: "Arcade",
	34: "Visual Novel", 35: "Card & Board Game", 36: "MOBA",
}

var gamePlatforms = map[int]string{
	6: "PC (Microsoft Windows)", 167: "PlayStation 5", 48: "PlayStation 4", 169: "Xbox Series X|S",
	49: "Xbox One", 130: "Nintendo Switch", 508: "Nintendo Switch 2", 14: "Mac",
	3: "Linux", 39: "iOS", 34: "Android", 4: "Nintendo 64",
}

func names(ids []int, lookup map[int]string) []string {
	var result []string
	for _, id := range ids {
		if name := lookup[id]; name != "" {
			result = append(result, name)
		}
	}
	return result
}

func genreNames(media string, ids []int) []string {
	if media == "game" {
		return names(ids, gameGenres)
	}
	return names(ids, tmdbGenres)
}

func (q BrowseQuery) GenreNames() []string    { return genreNames(q.Media, q.Genres) }
func (q BrowseQuery) PlatformNames() []string { return names(q.Platforms, gamePlatforms) }
