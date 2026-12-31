package catalog

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

func TestShowTitleLoadsOrderedEpisodeEvidenceAndOmitsUnknownAirDate(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/3/tv/42":
			w.Write([]byte(`{"id":42,"name":"Fixture series","first_air_date":"2020-01-01","status":"Ended","seasons":[{"season_number":0},{"season_number":1}]}`))
		case "/3/tv/42/season/0":
			w.Write([]byte(`{"episodes":[{"id":90,"name":"Special","episode_number":1}]}`))
		case "/3/tv/42/season/1":
			w.Write([]byte(`{"episodes":[{"id":91,"name":"Opening","episode_number":1,"air_date":"2020-01-01"},{"id":92,"name":"Unknown","episode_number":2,"air_date":null}]}`))
		default:
			t.Errorf("unexpected %s", r.URL.Path)
			w.WriteHeader(404)
		}
	}))
	defer server.Close()
	hit, e := New(Config{TMDBToken: "fixture", TMDBBaseURL: server.URL + "/3"}).Title(context.Background(), "tmdb:show:42")
	if e != nil {
		t.Fatal(e)
	}
	if len(hit.Episodes) != 3 || hit.Episodes[0].ID != "tmdb:episode:91" || hit.Episodes[0].Order != 1 || hit.Episodes[1].ReleasedAt != "" || hit.Episodes[2].ID != "tmdb:episode:90" || hit.Episodes[2].Season != 0 {
		t.Fatalf("episodes %#v", hit.Episodes)
	}
}

func TestLongSeriesKeepsTitleAndMarksUnavailableSeasonForRetry(t *testing.T) {
	var specialCalls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/3/tv/42" {
			fmt.Fprint(w, `{"id":42,"name":"Fixture series","seasons":[{"season_number":0}`)
			for season := 1; season <= 41; season++ {
				fmt.Fprintf(w, `,{"season_number":%d}`, season)
			}
			fmt.Fprint(w, `]}`)
			return
		}
		if r.URL.Path == "/3/tv/42/season/2" && specialCalls.Add(1) <= 2 {
			w.WriteHeader(http.StatusBadGateway)
			return
		}
		fmt.Fprint(w, `{"episodes":[{"id":1,"name":"Episode","episode_number":1}]}`)
	}))
	defer server.Close()
	service := New(Config{TMDBToken: "fixture", TMDBBaseURL: server.URL + "/3"})
	hit, err := service.Title(context.Background(), "tmdb:show:42")
	if err != nil {
		t.Fatal(err)
	}
	if hit.Title != "Fixture series" || !hit.EpisodesPartial || len(hit.Episodes) != 1 || hit.Episodes[0].Season != 1 {
		t.Fatalf("title and partial episode evidence: title=%q partial=%v episodes=%d", hit.Title, hit.EpisodesPartial, len(hit.Episodes))
	}
	// A partial result is not cached, so a later title request can recover the failed season.
	hit, err = service.Title(context.Background(), "tmdb:show:42")
	if err != nil {
		t.Fatal(err)
	}
	if hit.EpisodesPartial || len(hit.Episodes) != 42 || specialCalls.Load() != 3 {
		t.Fatalf("retry did not complete episode evidence: partial=%v episodes=%d failed-season calls=%d", hit.EpisodesPartial, len(hit.Episodes), specialCalls.Load())
	}
	if hit.Episodes[len(hit.Episodes)-1].Season != 0 {
		t.Fatalf("season zero specials missing: %#v", hit.Episodes[0])
	}
}
