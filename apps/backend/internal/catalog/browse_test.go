package catalog

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestBrowseRejectsInvalidQueries(t *testing.T) {
	for _, raw := range []string{"", "media=book", "media=movie&page=501", "media=show&sort=unknown", "media=game&genre=12%29%3B", "media=game&yearFrom=2020&yearTo=2019", "media=game&minRating=NaN", "media=movie&platform=6", "media=show&language=eng", "media=movie&minRating=11"} {
		v, _ := url.ParseQuery(raw)
		if _, err := ParseBrowse(v); err == nil {
			t.Errorf("accepted %q", raw)
		}
	}
}

func TestBrowseTMDB(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.URL.Path != "/discover/tv" || r.Header.Get("Authorization") != "Bearer token" {
			t.Errorf("wrong request %s", r.URL)
		}
		for key, want := range map[string]string{"page": "2", "include_adult": "false", "sort_by": "first_air_date.desc", "first_air_date.gte": "2000-01-01", "first_air_date.lte": "2010-12-31", "with_genres": "18|16", "with_original_language": "ja", "vote_average.gte": "7.5"} {
			if got := r.URL.Query().Get(key); got != want {
				t.Errorf("%s=%q want %q", key, got, want)
			}
		}
		fmt.Fprint(w, `{"total_pages":3,"results":[{"id":44,"name":"Example","first_air_date":"2004-07-01","genre_ids":[18],"vote_average":8.2}]}`)
	}))
	defer srv.Close()
	s := New(Config{TMDBToken: "token", TMDBBaseURL: srv.URL})
	values, _ := url.ParseQuery("media=show&sort=newest&yearFrom=2000&yearTo=2010&page=2&genre=18,16&language=ja&minRating=7.5")
	q, err := ParseBrowse(values)
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		hits, more, err := s.Browse(t.Context(), q)
		if err != nil || !more || len(hits) != 1 || hits[0].Rating != 8.2 || hits[0].Genres[0] != "Drama" || hits[0].Year != 2004 {
			t.Fatalf("%+v %v %v", hits, more, err)
		}
	}
	if calls != 1 {
		t.Fatalf("calls = %d", calls)
	}
}

func TestBrowseIGDB(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			fmt.Fprint(w, `{"access_token":"token","expires_in":3600}`)
			return
		}
		body, _ := io.ReadAll(r.Body)
		for _, want := range []string{"platforms = (6,48)", "genres = (12)", "first_release_date >= 1577836800", "first_release_date < 1609459200", "total_rating >= 75", "sort total_rating desc", "limit 21; offset 20;"} {
			if !strings.Contains(string(body), want) {
				t.Errorf("missing %s in %s", want, body)
			}
		}
		fmt.Fprint(w, "[")
		for id := 1; id <= 21; id++ {
			if id > 1 {
				fmt.Fprint(w, ",")
			}
			fmt.Fprintf(w, `{"id":%d,"name":"Game","total_rating":85}`, id)
		}
		fmt.Fprint(w, "]")
	}))
	defer srv.Close()
	s := New(Config{TwitchClientID: "client", TwitchSecret: "secret", TwitchTokenURL: srv.URL + "/token", IGDBBaseURL: srv.URL})
	v, _ := url.ParseQuery("media=game&page=2&yearFrom=2020&yearTo=2020&platform=6,48&genre=12&minRating=7.5&sort=rating")
	q, err := ParseBrowse(v)
	if err != nil {
		t.Fatal(err)
	}
	hits, more, err := s.Browse(t.Context(), q)
	if err != nil || !more || len(hits) != 20 || hits[0].Rating != 8.5 {
		t.Fatalf("%+v %v %v", hits, more, err)
	}
}

func TestCreditFilters(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("api_key") != "test" {
			t.Error("missing provider credentials")
		}
		switch r.URL.Path {
		case "/search/person":
			if r.URL.Query().Get("query") == "A Person" {
				fmt.Fprint(w, `{"results":[{"name":"Namesake","id":9},{"name":"A Person","id":1}]}`)
			} else {
				fmt.Fprint(w, `{"results":[{"id":2}]}`)
			}
		case "/person/1/movie_credits":
			fmt.Fprint(w, `{"cast":[{"id":1,"title":"Producer"},{"id":2,"title":"Match","genre_ids":[18],"vote_average":8.2,"release_date":"2000-03-01"},{"id":3,"title":"Comedy","genre_ids":[35]}]}`)
		case "/person/2/movie_credits":
			fmt.Fprint(w, `{"crew":[{"id":1,"job":"Producer"},{"id":2,"job":"Director"},{"id":3,"job":"Director"},{"id":4,"job":"Director"}]}`)
		case "/person/1/tv_credits":
			fmt.Fprint(w, `{"crew":[{"id":5,"name":"Wrong","job":"Executive Producer"},{"id":6,"name":"Example","job":"Creator"},{"id":7,"name":"Finished","job":"Creator"}]}`)
		case "/tv/6":
			fmt.Fprint(w, `{"episode_run_time":[45],"networks":[{"id":42}],"status":"Returning Series"}`)
		case "/tv/7":
			fmt.Fprint(w, `{"episode_run_time":[45],"networks":[{"id":42}],"status":"Ended"}`)
		default:
			t.Errorf("unexpected path %s", r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	s := New(Config{TMDBKey: "test", TMDBBaseURL: srv.URL})
	for _, tc := range []struct {
		query string
		want  string
	}{
		{"media=movie&actor=A+Person&director=B&genre=18&minRating=8&yearTo=2005", "Match"},
		{"media=show&creator=A+Person&runtimeMin=44&network=42&status=ongoing", "Example"},
	} {
		values, _ := url.ParseQuery(tc.query)
		q, err := ParseBrowse(values)
		if err != nil {
			t.Fatal(err)
		}
		hits, more, err := s.Browse(t.Context(), q)
		if err != nil || more || len(hits) != 1 || hits[0].Title != tc.want {
			t.Fatalf("%s got %+v %v %v", tc.query, hits, more, err)
		}
	}
}

func TestBrowseStatusAndRuntime(t *testing.T) {
	for _, raw := range []string{"media=show&director=Joe", "media=movie&creator=Joe", "media=movie&status=finished", "media=game&runtimeMin=90", "media=movie&runtimeMax=30&runtimeMin=31", "media=game&actor=Joe", "media=movie&network=1", "media=movie&actor=" + strings.Repeat("a", 121)} {
		v, _ := url.ParseQuery(raw)
		if _, err := ParseBrowse(v); err == nil {
			t.Errorf("accepted %s", raw)
		}
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		params := r.URL.Query()
		if r.URL.Path == "/discover/movie" {
			if params.Get("primary_release_date.gte") == "" || params.Get("primary_release_date.lte") != "" {
				t.Errorf("wrong dates %s", r.URL)
			}
		} else if params.Get("with_status") != "3|4" || params.Get("with_runtime.lte") != "60" || params.Get("with_networks") != "7" {
			t.Errorf("wrong show filters %s", r.URL)
		}
		fmt.Fprint(w, `{"results":[]}`)
	}))
	defer srv.Close()
	s := New(Config{TMDBKey: "test", TMDBBaseURL: srv.URL})
	for _, query := range []string{"media=movie&sort=newest&status=upcoming", "media=show&runtimeMax=60&network=7&status=finished"} {
		values, _ := url.ParseQuery(query)
		q, err := ParseBrowse(values)
		if err != nil {
			t.Fatal(err)
		}
		if _, _, err := s.Browse(t.Context(), q); err != nil {
			t.Fatal(err)
		}
	}
	for status, want := range map[string]string{"upcoming": "first_release_date > ", "released": "first_release_date <= "} {
		q := BrowseQuery{Media: "game", Sort: "popular", Page: 1, Status: status}
		if !strings.Contains(q.gameQuery(), want) {
			t.Errorf("bad game filter %s", q.gameQuery())
		}
	}
}
