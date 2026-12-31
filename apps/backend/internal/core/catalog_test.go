package core

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"ludex/backend/internal/catalog"
)

func TestUnconfiguredCatalogSearchUsesCache(t *testing.T) {
	pool := testDatabase(t)
	provider := catalog.New(catalog.Config{})
	app := New(pool, Config{CatalogSearch: func(ctx context.Context, text, media, region string) ([]CatalogHit, error) {
		_, err := provider.Search(ctx, text, media, region)
		return nil, err
	}})
	empty := callJSON(t, app, http.MethodGet, "/api/catalog/search", nil, "")
	if empty.Code != 200 || empty.Body.String() != "[]\n" {
		t.Fatalf("empty search = %d %s", empty.Code, empty.Body)
	}
	seedTitle(t, pool, "movie-1", "movie")
	seedTitle(t, pool, "game-1", "game")
	if _, err := pool.Exec(t.Context(), "UPDATE titles SET title = 'Example: Part Two' WHERE id = 'movie-1'"); err != nil {
		t.Fatal(err)
	}
	for query, count := range map[string]int{"exa": 1, "Example+Part+Two": 1, "example-part+two": 1, "unrelated": 0, "%25": 0, "_": 0} {
		res := callJSON(t, app, http.MethodGet, "/api/catalog/search?media=movie&text="+query, nil, "")
		if res.Code != 200 || len(libraryValue(t, res)) != count {
			t.Errorf("search %q = %d %s", query, res.Code, res.Body)
		}
	}
}

func TestCatalogProviderErrors(t *testing.T) {
	for _, tc := range []struct {
		err    error
		status int
		code   string
	}{
		{catalog.ErrInvalidQuery, 400, "invalid-catalog-query"},
		{catalog.ErrProviderUnconfigured, 503, "catalog-unavailable"},
		{catalog.ErrTitleNotFound, 404, "title-not-found"},
		{errors.New("provider failure"), 502, "catalog-provider-error"},
	} {
		app := New(nil, Config{
			CatalogGet:    func(context.Context, string) (CatalogHit, error) { return CatalogHit{}, tc.err },
			CatalogSearch: func(context.Context, string, string, string) ([]CatalogHit, error) { return nil, tc.err },
		})
		for _, path := range []string{"/api/catalog/title?id=tmdb:movie:1", "/api/catalog/search"} {
			res := callJSON(t, app, http.MethodGet, path, nil, "")
			if res.Code != tc.status || decodeMap(t, res)["code"] != tc.code {
				t.Errorf("%s with %v returned %d %s", path, tc.err, res.Code, res.Body)
			}
		}
	}
}

func TestBrowseCatalogPublicCacheAndFallback(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{CatalogBrowse: func(ctx context.Context, q catalog.BrowseQuery) ([]catalog.Hit, bool, error) {
		return []catalog.Hit{{ID: "igdb:game:1", Media: "game", Title: "Test", Year: 2020, Rating: 8.1, Genres: []string{"Indie"}, Platforms: []string{"Android", "Nintendo Switch"}}}, true, nil
	}})
	path := "/api/catalog/browse?media=game&platform=130&genre=32&minRating=8&yearFrom=2019&yearTo=2021"
	res := callJSON(t, app, http.MethodGet, path, nil, "")
	if res.Code != 200 || decodeMap(t, res)["hasMore"] != true {
		t.Fatalf("live = %d %s", res.Code, res.Body)
	}
	fallback := New(pool, Config{CatalogBrowse: catalog.New(catalog.Config{}).Browse})
	for query, want := range map[string]int{path: 1, path + "&page=2": 0, "/api/catalog/browse?media=game&minRating=9": 0, "/api/catalog/browse?media=movie": 0, "/api/catalog/browse?media=game&platform=48": 0} {
		res = callJSON(t, fallback, http.MethodGet, query, nil, "")
		if res.Code != 200 || decodeMap(t, res)["hasMore"] != false || len(decodeMap(t, res)["hits"].([]any)) != want {
			t.Fatalf("%s cached = %d %s", query, res.Code, res.Body)
		}
	}
}

func TestCachedMovieDetailsSurviveSearch(t *testing.T) {
	app := New(testDatabase(t), Config{})
	movie := CatalogHit{ID: "tmdb:movie:123", Title: "Example", Media: "movie", Details: catalog.Details{Directors: []string{"Director"}, ReleaseDate: "2021-03-01"}}
	if err := app.cacheTitle(t.Context(), movie); err != nil {
		t.Fatal(err)
	}
	movie.Details = catalog.Details{}
	if err := app.cacheSearchTitle(t.Context(), movie); err != nil {
		t.Fatal(err)
	}
	hit, err := app.GetTitle(t.Context(), movie.ID)
	if err != nil || hit.ReleaseDate != "2021-03-01" || len(hit.Directors) != 1 || hit.Directors[0] != "Director" {
		t.Fatalf("cached details: %+v %v", hit, err)
	}
}

func TestCachedBrowseDetails(t *testing.T) {
	app := New(testDatabase(t), Config{})
	hit := CatalogHit{ID: "tmdb:movie:1", Media: "movie", Title: "Example", Details: catalog.Details{Directors: []string{"A Director"}, RuntimeMinutes: 105, ReleaseDate: "2001-05-01", Cast: []catalog.CastMember{{Name: "A Person"}}}}
	if err := app.cacheTitle(t.Context(), hit); err != nil {
		t.Fatal(err)
	}
	for query, want := range map[string]int{"actor=A+Person&director=a+director&runtimeMax=110&status=released": 1, "actor=Someone": 0, "status=upcoming": 0, "runtimeMin=110": 0} {
		res := callJSON(t, app, http.MethodGet, "/api/catalog/browse?media=movie&"+query, nil, "")
		if res.Code != 200 || len(decodeMap(t, res)["hits"].([]any)) != want {
			t.Fatalf("%s cached = %d %s", query, res.Code, res.Body)
		}
	}
}
