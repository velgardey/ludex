package catalog

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

type ratingTransport func(*http.Request) (*http.Response, error)

func (f ratingTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestOptionalExternalRatings(t *testing.T) {
	body := `{"imdbID":"tt123","Rated":"PG","Awards":"N/A","Ratings":[{"Source":"Internet Movie Database","Value":"8.8/10"},{"Source":"Rotten Tomatoes","Value":"0%"},{"Source":"Metacritic","Value":"67/100"},{"Source":"Metacritic","Value":"101/100"}]}`
	client := &http.Client{Transport: ratingTransport(func(r *http.Request) (*http.Response, error) {
		if r.URL.Query().Get("i") != "tt123" || r.URL.Query().Get("apikey") != "fixture" {
			t.Fatal("wrong provider query")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}
	s := New(Config{HTTPClient: client, OMDBKey: "fixture"})
	hit := Hit{ProviderIDs: map[string]string{"imdb": "tt123"}}
	hit.addRating("TMDB", 8, 12)
	s.addOMDB(t.Context(), &hit)
	if hit.Certification != "PG" || hit.Awards != "" || len(hit.Ratings) != 4 || hit.Ratings[1].Rating != 8.8 || hit.Ratings[2].Rating != 0 || hit.Ratings[3].Rating != 6.7 {
		t.Fatalf("unexpected metadata: %+v", hit)
	}
	for _, body = range []string{`{"imdbID":"tt999","Rated":"R"}`, `{"Response":"False"}`, "invalid"} {
		s.addOMDB(t.Context(), &hit)
		if hit.Certification != "PG" || len(hit.Ratings) != 4 {
			t.Fatal("invalid response changed title")
		}
	}
}
