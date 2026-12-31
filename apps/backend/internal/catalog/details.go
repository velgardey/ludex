package catalog

import (
	"maps"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"
)

// Details are fetched only for individual titles. All ratings use a ten-point scale.
type Details struct {
	Tagline          string                  `json:"tagline,omitempty"`
	OriginalTitle    string                  `json:"originalTitle,omitempty"`
	Countries        []string                `json:"countries,omitempty"`
	Writers          []string                `json:"writers,omitempty"`
	Studios          []string                `json:"studios,omitempty"`
	Budget           int64                   `json:"budget,omitempty"`
	Revenue          int64                   `json:"revenue,omitempty"`
	Certification    string                  `json:"certification,omitempty"`
	Awards           string                  `json:"awards,omitempty"`
	ReleaseDate      string                  `json:"releaseDate,omitempty"`
	RuntimeMinutes   int                     `json:"runtimeMinutes,omitempty"`
	Status           string                  `json:"status,omitempty"`
	SeasonCount      int                     `json:"seasonCount,omitempty"`
	EpisodeCount     int                     `json:"episodeCount,omitempty"`
	Directors        []string                `json:"directors,omitempty"`
	Creators         []string                `json:"creators,omitempty"`
	Cast             []CastMember            `json:"cast,omitempty"`
	Developers       []string                `json:"developers,omitempty"`
	Publishers       []string                `json:"publishers,omitempty"`
	IGDBURL          string                  `json:"igdbUrl,omitempty"`
	Trailers         []Trailer               `json:"trailers,omitempty"`
	Ratings          []Rating                `json:"ratings,omitempty"`
	Reviews          []Review                `json:"reviews,omitempty"`
	WatchProviders   map[string]WatchOptions `json:"watchProviders,omitempty"`
	WatchAttribution string                  `json:"watchAttribution,omitempty"`
	TimeToBeat       *GameTimeToBeat         `json:"timeToBeat,omitempty"`
	MultiplayerModes []MultiplayerMode       `json:"multiplayerModes,omitempty"`
}

// GameTimeToBeat uses hours converted from IGDB's seconds. Count is the total
// provider submission count; IGDB does not provide a separate count per goal.
type GameTimeToBeat struct {
	Hastily    float64 `json:"hastily,omitempty"`
	Normally   float64 `json:"normally,omitempty"`
	Completely float64 `json:"completely,omitempty"`
	Count      int     `json:"count,omitempty"`
}

type MultiplayerMode struct {
	Platform    string `json:"platform,omitempty"`
	OfflineCoop bool   `json:"offlineCoop,omitempty"`
	OnlineCoop  bool   `json:"onlineCoop,omitempty"`
	OfflineMax  int    `json:"offlineMax,omitempty"`
	OnlineMax   int    `json:"onlineMax,omitempty"`
	SplitScreen bool   `json:"splitScreen,omitempty"`
}

type CastMember struct {
	Name      string `json:"name"`
	Character string `json:"character,omitempty"`
	Photo     string `json:"photo,omitempty"`
}
type Trailer struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}
type Rating struct {
	Source string  `json:"source"`
	Rating float64 `json:"rating"`
	Count  int     `json:"count,omitempty"`
}
type Review struct {
	Author string  `json:"author"`
	Text   string  `json:"text"`
	Rating float64 `json:"rating,omitempty"`
	URL    string  `json:"url,omitempty"`
}
type WatchOptions struct {
	URL    string   `json:"url"`
	Stream []string `json:"stream,omitempty"`
	Free   []string `json:"free,omitempty"`
	Rent   []string `json:"rent,omitempty"`
	Buy    []string `json:"buy,omitempty"`
}

func (d Details) clone() Details {
	d.Countries = slices.Clone(d.Countries)
	d.Studios = slices.Clone(d.Studios)
	d.Writers = slices.Clone(d.Writers)
	d.Directors = slices.Clone(d.Directors)
	d.Creators = slices.Clone(d.Creators)
	d.Cast = slices.Clone(d.Cast)
	d.Developers = slices.Clone(d.Developers)
	d.Publishers = slices.Clone(d.Publishers)
	if d.TimeToBeat != nil {
		copied := *d.TimeToBeat
		d.TimeToBeat = &copied
	}
	d.MultiplayerModes = slices.Clone(d.MultiplayerModes)
	d.Trailers = slices.Clone(d.Trailers)
	d.Ratings = slices.Clone(d.Ratings)
	d.Reviews = slices.Clone(d.Reviews)
	d.WatchProviders = maps.Clone(d.WatchProviders)
	for k, w := range d.WatchProviders {
		w.Stream = slices.Clone(w.Stream)
		w.Free = slices.Clone(w.Free)
		w.Rent = slices.Clone(w.Rent)
		w.Buy = slices.Clone(w.Buy)
		d.WatchProviders[k] = w
	}
	return d
}

type tmdbProvider struct {
	Name string `json:"provider_name"`
}
type tmdbDetails struct {
	Tagline         string
	OriginalTitle   string                  `json:"original_title"`
	OriginalName    string                  `json:"original_name"`
	Countries       []struct{ Name string } `json:"production_countries"`
	Studios         []struct{ Name string } `json:"production_companies"`
	Budget, Revenue int64
	Runtime         int
	EpisodeRuntime  []int  `json:"episode_run_time"`
	SeasonsCount    int    `json:"number_of_seasons"`
	EpisodesCount   int    `json:"number_of_episodes"`
	VoteCount       int    `json:"vote_count"`
	IMDB            string `json:"imdb_id"`
	ExternalIDs     struct {
		IMDB string `json:"imdb_id"`
	} `json:"external_ids"`
	CreatedBy []struct{ Name string } `json:"created_by"`
	Credits   struct {
		Cast []struct {
			Name, Character string
			Profile         string `json:"profile_path"`
		}
		Crew []struct{ Name, Job string }
	}
	Videos struct {
		Results []struct{ Name, Site, Key, Type string }
	}
	Reviews struct {
		Results []struct {
			Author, Content, URL string
			AuthorDetails        struct{ Rating float64 } `json:"author_details"`
		}
	}
	Watch struct {
		Results map[string]struct {
			Link                           string
			Flatrate, Free, Ads, Rent, Buy []tmdbProvider
		}
	} `json:"watch/providers"`
}

func providerURL(raw, domain string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || (u.Host != domain && u.Host != "www."+domain) {
		return ""
	}
	return u.String()
}

func addName(names []string, name string) []string {
	if name = strings.TrimSpace(name); name != "" && !slices.Contains(names, name) {
		return append(names, name)
	}
	return names
}

func providerNames(groups ...[]tmdbProvider) []string {
	var names []string
	for _, group := range groups {
		for _, p := range group {
			names = addName(names, p.Name)
		}
	}
	return names
}

var youtubeID = regexp.MustCompile(`^[a-zA-Z0-9_-]{11}$`)

func (h *Hit) addTrailer(name, key string) {
	if !youtubeID.MatchString(key) || len(h.Trailers) >= 4 {
		return
	}
	if name == "" {
		name = "Trailer"
	}
	h.Trailers = append(h.Trailers, Trailer{name, "https://www.youtube.com/watch?v=" + key})
}

func (h *Hit) addRating(source string, score float64, count int) {
	if score > 0 && score <= 10 {
		h.Ratings = append(h.Ratings, Rating{source, score, count})
	}
}

func (h *Hit) addTMDBDetails(item tmdbTitleResponse, date string) {
	if _, err := time.Parse(time.DateOnly, date); err == nil {
		h.ReleaseDate = date
	}
	h.Status = item.Status
	h.Tagline = item.Tagline
	h.OriginalTitle = item.OriginalTitle
	if h.Media == "show" {
		h.OriginalTitle = item.OriginalName
	}
	h.Budget, h.Revenue = item.Budget, item.Revenue
	for _, country := range item.Countries {
		h.Countries = addName(h.Countries, country.Name)
	}
	for _, studio := range item.Studios {
		h.Studios = addName(h.Studios, studio.Name)
	}
	h.RuntimeMinutes = item.Runtime
	if h.RuntimeMinutes == 0 && len(item.EpisodeRuntime) > 0 {
		h.RuntimeMinutes = item.EpisodeRuntime[0]
	}
	h.SeasonCount, h.EpisodeCount = item.SeasonsCount, item.EpisodesCount
	imdb := item.IMDB
	if imdb == "" {
		imdb = item.ExternalIDs.IMDB
	}
	if strings.HasPrefix(imdb, "tt") && len(imdb) > 2 && allDigits(imdb[2:]) {
		h.ProviderIDs["imdb"] = imdb
	}
	for _, person := range item.CreatedBy {
		h.Creators = addName(h.Creators, person.Name)
	}
	for _, person := range item.Credits.Crew {
		switch person.Job {
		case "Writer", "Screenplay", "Story":
			h.Writers = addName(h.Writers, person.Name)
		case "Director":
			h.Directors = addName(h.Directors, person.Name)
		}
	}
	for _, person := range item.Credits.Cast {
		if person.Name != "" {
			h.Cast = append(h.Cast, CastMember{person.Name, person.Character, tmdbImage(person.Profile, "w185")})
		}
		if len(h.Cast) >= 16 {
			break
		}
	}
	for _, v := range item.Videos.Results {
		if v.Site == "YouTube" && (v.Type == "Trailer" || v.Type == "Teaser") {
			h.addTrailer(v.Name, v.Key)
		}
	}
	h.addRating("TMDB", item.VoteAverage, item.VoteCount)
	for _, r := range item.Reviews.Results {
		text := strings.TrimSpace(r.Content)
		if text == "" || r.Author == "" {
			continue
		}
		if runes := []rune(text); len(runes) > 900 {
			text = string(runes[:900]) + "…"
		}
		h.Reviews = append(h.Reviews, Review{r.Author, text, r.AuthorDetails.Rating, providerURL(r.URL, "themoviedb.org")})
		if len(h.Reviews) >= 5 {
			break
		}
	}
	for region, p := range item.Watch.Results {
		link := providerURL(p.Link, "themoviedb.org")
		if link == "" || !validRegion(region) {
			continue
		}
		if h.WatchProviders == nil {
			h.WatchProviders = make(map[string]WatchOptions)
			h.WatchAttribution = "JustWatch via TMDB"
		}
		h.WatchProviders[region] = WatchOptions{URL: link, Stream: providerNames(p.Flatrate), Free: providerNames(p.Free, p.Ads), Rent: providerNames(p.Rent), Buy: providerNames(p.Buy)}
	}
}

const igdbDetailFields = ",url,rating,rating_count,aggregated_rating,aggregated_rating_count,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,videos.name,videos.video_id,game_status.status"

type igdbDetails struct {
	URL            string
	Rating         float64
	RatingCount    int     `json:"rating_count"`
	Aggregate      float64 `json:"aggregated_rating"`
	AggregateCount int     `json:"aggregated_rating_count"`
	Companies      []struct {
		Company              igdbName
		Developer, Publisher bool
	} `json:"involved_companies"`
	Videos []struct {
		Name    string
		VideoID string `json:"video_id"`
	}
	GameStatus struct{ Status string } `json:"game_status"`
}

func (h *Hit) addIGDBDetails(item igdbGame) {
	h.IGDBURL = providerURL(item.URL, "igdb.com")
	h.Status = item.GameStatus.Status
	if item.FirstReleaseDate > 0 {
		h.ReleaseDate = time.Unix(item.FirstReleaseDate, 0).UTC().Format(time.DateOnly)
	}
	if len(h.Platforms) == 0 && h.Platform != "" {
		h.Platforms = []string{h.Platform}
	}
	for _, c := range item.Companies {
		if c.Developer {
			h.Developers = addName(h.Developers, c.Company.Name)
		}
		if c.Publisher {
			h.Publishers = addName(h.Publishers, c.Company.Name)
		}
	}
	for _, video := range item.Videos {
		name := strings.ToLower(video.Name)
		if strings.Contains(name, "trailer") || strings.Contains(name, "teaser") {
			h.addTrailer(video.Name, video.VideoID)
		}
	}
	h.addRating("IGDB critics", item.Aggregate/10, item.AggregateCount)
	h.addRating("IGDB users", item.Rating/10, item.RatingCount)
	if len(h.Ratings) == 0 {
		h.addRating("IGDB", h.Rating, int(item.TotalRatingCount))
	}
}
