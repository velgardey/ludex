package catalog

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTMDBDetailsAndRegionalAvailability(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.URL.Query().Get("append_to_response"), "watch/providers") {
			t.Error("missing watch providers")
		}
		io.WriteString(w, `{
   "id":10,"name":"Series","first_air_date":"2022-02-01","status":"Ended",
   "episode_run_time":[44],"number_of_seasons":1,"number_of_episodes":3,
   "vote_average":7.1,"vote_count":12,"external_ids":{"imdb_id":"tt12345"},
   "created_by":[{"name":"Creator"}],
   "credits":{"cast":[{"name":"Lead","character":"Detective","profile_path":"/head.jpg"}],
              "crew":[{"job":"Director","name":"Director"},{"job":"Writer","name":"Writer"}]},
   "videos":{"results":[{"name":"Preview","type":"Trailer","site":"YouTube","key":"ABCDEFGHIJK"},
                        {"name":"Invalid","type":"Trailer","site":"YouTube","key":"malformed"}]},
   "reviews":{"results":[{"author":"Reader","author_details":{"rating":8},"content":"Great","url":"https://www.themoviedb.org/review/1"}]},
   "watch/providers":{"results":{
    "US":{"link":"https://www.themoviedb.org/tv/10/watch?locale=US","flatrate":[{"provider_name":"Service"}],"buy":[{"provider_name":"Store"}]},
    "GB":{"link":"https://www.themoviedb.org/tv/10/watch?locale=GB","ads":[{"provider_name":"Free"}],"rent":[{"provider_name":"Rental"}]},
    "FR":{"link":"https://example.org/invalid"}
   }}
  }`)
	}))
	defer server.Close()
	svc := New(Config{TMDBToken: "test", TMDBBaseURL: server.URL})
	h, err := svc.Title(t.Context(), "tmdb:show:10")
	if err != nil {
		t.Fatal(err)
	}
	if h.ReleaseDate != "2022-02-01" || h.RuntimeMinutes != 44 || h.SeasonCount != 1 || h.EpisodeCount != 3 || h.ProviderIDs["imdb"] != "tt12345" || h.Status != "Ended" {
		t.Fatalf("metadata: %+v", h)
	}
	if len(h.Directors) != 1 || h.Directors[0] != "Director" || len(h.Creators) != 1 || len(h.Cast) != 1 || h.Cast[0].Character != "Detective" || len(h.Trailers) != 1 || h.Trailers[0].URL != "https://www.youtube.com/watch?v=ABCDEFGHIJK" {
		t.Fatalf("credits: %+v", h.Details)
	}
	if len(h.Ratings) != 1 || h.Ratings[0] != (Rating{"TMDB", 7.1, 12}) || len(h.Reviews) != 1 || h.Reviews[0].Rating != 8 || h.Reviews[0].URL == "" {
		t.Fatalf("reviews: %+v", h.Details)
	}
	us, gb := h.WatchProviders["US"], h.WatchProviders["GB"]
	if len(h.WatchProviders) != 2 || h.WatchAttribution != "JustWatch via TMDB" || len(us.Stream) != 1 || us.Stream[0] != "Service" || len(us.Buy) != 1 || len(gb.Stream) != 0 || len(gb.Free) != 1 || len(gb.Rent) != 1 {
		t.Fatalf("providers: %+v", h.WatchProviders)
	}
	us.Stream[0] = "modified"
	h.Cast[0].Name = "modified"
	again, err := svc.Title(t.Context(), h.ID)
	if err != nil || again.WatchProviders["US"].Stream[0] != "Service" || again.Cast[0].Name != "Lead" {
		t.Fatal("cache shared mutable details with caller")
	}
}

func TestIGDBDetails(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			io.WriteString(w, `{"access_token":"fixture","expires_in":3600}`)
			return
		}
		if r.URL.Path == "/game_time_to_beats" {
			io.WriteString(w, `[{"hastily":3600,"normally":7200,"completely":18000,"count":25}]`)
			return
		}
		if r.URL.Path == "/multiplayer_modes" {
			io.WriteString(w, `[{"platform":{"name":"Console"},"offlinecoop":true,"onlinecoop":true,"offlinecoopmax":4,"onlinecoopmax":8,"splitscreen":true}]`)
			return
		}
		body, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(body), "involved_companies.company.name") {
			t.Error("missing company expansion")
		}
		io.WriteString(w, `[{"id":42,"name":"Game","url":"https://www.igdb.com/games/game","first_release_date":1600300800,
   "total_rating":81,"aggregated_rating":80,"aggregated_rating_count":12,"rating":82,"rating_count":210,
   "platforms":[{"name":"Console"}],"involved_companies":[{"company":{"name":"Studio"},"developer":true,"publisher":true}],
   "videos":[{"name":"Launch Trailer","video_id":"ABCDEFGHIJK"}]}]`)
	}))
	defer server.Close()
	svc := New(Config{TwitchClientID: "test", TwitchSecret: "test", TwitchTokenURL: server.URL + "/token", IGDBBaseURL: server.URL})
	h, err := svc.Title(t.Context(), "igdb:game:42")
	if err != nil {
		t.Fatal(err)
	}
	if h.ReleaseDate != "2020-09-17" || h.IGDBURL == "" || len(h.Platforms) != 1 || len(h.Trailers) != 1 || len(h.Developers) != 1 || h.Developers[0] != "Studio" || len(h.Publishers) != 1 {
		t.Fatalf("game details: %+v", h)
	}
	if len(h.Ratings) != 2 || h.Ratings[0] != (Rating{"IGDB critics", 8, 12}) || h.Ratings[1] != (Rating{"IGDB users", 8.2, 210}) {
		t.Fatalf("ratings: %+v", h.Ratings)
	}
	if h.TimeToBeat == nil || h.TimeToBeat.Hastily != 1 || h.TimeToBeat.Normally != 2 || h.TimeToBeat.Completely != 5 || h.TimeToBeat.Count != 25 {
		t.Fatalf("time to beat: %+v", h.TimeToBeat)
	}
	if len(h.MultiplayerModes) != 1 || h.MultiplayerModes[0] != (MultiplayerMode{Platform: "Console", OfflineCoop: true, OnlineCoop: true, OfflineMax: 4, OnlineMax: 8, SplitScreen: true}) {
		t.Fatalf("multiplayer modes: %+v", h.MultiplayerModes)
	}
}

func TestIGDBOptionalGameDetailsRemainAbsentWhenProviderHasNoData(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			io.WriteString(w, `{"access_token":"fixture","expires_in":3600}`)
			return
		}
		if r.URL.Path == "/game_time_to_beats" || r.URL.Path == "/multiplayer_modes" {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		io.WriteString(w, `[{"id":42,"name":"Game"}]`)
	}))
	defer server.Close()
	hit, err := New(Config{TwitchClientID: "test", TwitchSecret: "test", TwitchTokenURL: server.URL + "/token", IGDBBaseURL: server.URL}).Title(t.Context(), "igdb:game:42")
	if err != nil {
		t.Fatal(err)
	}
	if hit.TimeToBeat != nil || len(hit.MultiplayerModes) != 0 {
		t.Fatalf("missing provider data was fabricated: %+v", hit.Details)
	}
}
