package core

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"

	"strings"
	"testing"
	"time"

	"ludex/backend/db"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestUnknownRouteIsNotReportedAsSuccessful(t *testing.T) {
	app := New(nil, Config{Env: "development"})
	response := httptest.NewRecorder()
	app.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/not-a-route", nil))
	if response.Code != http.StatusNotFound {
		t.Fatalf("unknown route status = %d, want 404; body=%s", response.Code, response.Body.String())
	}
}

func TestLocalSignupIsDisabledOutsideDevelopment(t *testing.T) {
	app := New(nil, Config{Env: "production", InviteCode: "invite"})
	body := bytes.NewBufferString(`{"inviteCode":"invite","email":"a@example.test","password":"correct horse battery staple","displayName":"Alice"}`)
	response := httptest.NewRecorder()
	app.ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/api/auth/signup", body))
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("production signup status = %d, want 503; body=%s", response.Code, response.Body.String())
	}
	var problem map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &problem); err != nil {
		t.Fatalf("response is not JSON: %v", err)
	}
	if problem["code"] != "local-auth-disabled" {
		t.Fatalf("problem code = %v, want local-auth-disabled", problem["code"])
	}
}

func TestGoogleStartKeepsInviteInServerState(t *testing.T) {
	pool := testDatabase(t)
	const invite = "shared-invite-secret"
	app := New(pool, Config{
		Env: "development", InviteCode: invite, GoogleWebClientID: "google-client",
		GoogleWebClientSecret: "google-secret", RedirectURI: "http://localhost:8080/api/auth/google/callback",
	})

	form := url.Values{"inviteCode": {invite}}.Encode()
	request := httptest.NewRequest(http.MethodPost, "/api/auth/google/start", strings.NewReader(form))
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	response := httptest.NewRecorder()
	app.ServeHTTP(response, request)
	if response.Code != http.StatusSeeOther {
		t.Fatalf("POST google start status = %d; body=%s", response.Code, response.Body.String())
	}
	location := response.Header().Get("Location")
	parsed, err := url.Parse(location)
	if err != nil || !strings.HasPrefix(location, "https://accounts.google.com/") || strings.Contains(location, invite) {
		t.Fatalf("Google redirect leaked invite or was invalid: %q (%v)", location, err)
	}
	state := parsed.Query().Get("state")
	var storedHash []byte
	if err := pool.QueryRow(t.Context(), `SELECT invite_code_hash FROM oauth_states WHERE state_hash=$1`, tokenHash(state)).Scan(&storedHash); err != nil {
		t.Fatalf("read stored OAuth invitation hash: %v", err)
	}
	if !bytes.Equal(storedHash, tokenHash(invite)) {
		t.Fatal("OAuth state did not store the invitation hash")
	}

	request = httptest.NewRequest(http.MethodGet, "/api/auth/google/start?inviteCode="+url.QueryEscape(invite), nil)
	response = httptest.NewRecorder()
	app.ServeHTTP(response, request)
	if response.Code != http.StatusSeeOther || strings.Contains(response.Header().Get("Location"), invite) {
		t.Fatalf("GET google start redirect = %d %q", response.Code, response.Header().Get("Location"))
	}
	parsed, err = url.Parse(response.Header().Get("Location"))
	if err != nil {
		t.Fatalf("parse GET Google redirect: %v", err)
	}
	var hasNoInvite bool
	if err := pool.QueryRow(t.Context(), `SELECT invite_code_hash IS NULL FROM oauth_states WHERE state_hash=$1`, tokenHash(parsed.Query().Get("state"))).Scan(&hasNoInvite); err != nil || !hasNoInvite {
		t.Fatalf("GET google start stored an invitation: null=%v error=%v", hasNoInvite, err)
	}

	claims := googleClaims{Issuer: googleIssuer, Subject: "new-google-user", Name: "New Google User"}
	if _, err := app.googleSession(t.Context(), claims, ""); err == nil {
		t.Fatal("new Google identity was created without a posted invitation")
	} else if status, code, _ := statusFor(err); status != http.StatusForbidden || code != "invitation-required" {
		t.Fatalf("missing-invite error = %d %s", status, code)
	}
	if _, err := app.googleSession(t.Context(), claims, invite); err != nil {
		t.Fatalf("create Google identity with invitation: %v", err)
	}
	if _, err := app.googleSession(t.Context(), claims, ""); err != nil {
		t.Fatalf("existing Google identity could not sign in without invitation: %v", err)
	}
}

func TestLocalSessionLifecyclePersistsAndRevokes(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{Env: "development", InviteCode: "invite"})
	registered := signup(t, app, "session@example.test", "Session User")
	registeredID := userID(t, app, registered.Token)

	login := callJSON(t, app, http.MethodPost, "/api/auth/login", map[string]any{
		"email": "session@example.test", "password": "correct horse battery staple",
	}, "")
	if login.Code != http.StatusOK {
		t.Fatalf("login status = %d; body=%s", login.Code, login.Body.String())
	}
	var authenticated testSession
	if err := json.Unmarshal(login.Body.Bytes(), &authenticated); err != nil || authenticated.Token == "" {
		t.Fatalf("login session = %s (%v)", login.Body.String(), err)
	}
	if got := userID(t, app, authenticated.Token); got != registeredID {
		t.Fatalf("login resolved user %q; want %q", got, registeredID)
	}

	logout := callJSON(t, app, http.MethodPost, "/api/auth/logout", nil, authenticated.Token)
	if logout.Code != http.StatusOK {
		t.Fatalf("logout status = %d; body=%s", logout.Code, logout.Body.String())
	}
	revoked := callJSON(t, app, http.MethodGet, "/api/auth/me", nil, authenticated.Token)
	if revoked.Code != http.StatusUnauthorized {
		t.Fatalf("revoked session status = %d; body=%s", revoked.Code, revoked.Body.String())
	}
}

func TestCatalogSearchIsPublicAndCachesJSONBInExecMode(t *testing.T) {
	pool := testDatabase(t)
	want := CatalogHit{
		ID:          "catalog-cache-show",
		Media:       "show",
		Title:       "Cached Show",
		ProviderIDs: map[string]string{"tmdb": "42"},
		Episodes:    []Episode{{ID: "s1e1", Order: 1}},
	}
	movie := CatalogHit{ID: "catalog-cache-movie", Media: "movie", Title: "Cached Movie"}
	app := New(pool, Config{Env: "development", CatalogSearch: func(context.Context, string, string, string) ([]CatalogHit, error) {
		return []CatalogHit{want, movie}, nil
	}})
	response := callJSON(t, app, http.MethodGet, "/api/catalog/search?text=Cached", nil, "")
	if response.Code != http.StatusOK {
		t.Fatalf("anonymous catalog search status = %d; body=%s", response.Code, response.Body.String())
	}
	var results []CatalogHit
	if err := json.Unmarshal(response.Body.Bytes(), &results); err != nil || len(results) != 2 || results[0].ID != want.ID || results[1].ID != movie.ID {
		t.Fatalf("catalog search results = %s (%v)", response.Body.String(), err)
	}
	got, err := app.GetTitle(t.Context(), want.ID)
	if err != nil {
		t.Fatalf("load cached catalog title: %v", err)
	}
	if got.ID != want.ID || got.Media != want.Media || got.Title != want.Title || got.ProviderIDs["tmdb"] != "42" || len(got.Episodes) != 1 || got.Episodes[0].ID != "s1e1" {
		t.Fatalf("cached catalog title = %#v; want %#v", got, want)
	}
	got, err = app.GetTitle(t.Context(), movie.ID)
	if err != nil || got.ProviderIDs == nil || got.Episodes == nil {
		t.Fatalf("cached movie defaults = %#v, error = %v", got, err)
	}
}

func TestGetTitleFallsBackToCachedCatalogWhenProviderFails(t *testing.T) {
	pool := testDatabase(t)
	want := CatalogHit{
		ID:          "tmdb:show:42",
		Media:       "show",
		Title:       "Cached Show",
		ProviderIDs: map[string]string{"tmdb": "42"},
		Episodes:    []Episode{{ID: "tmdb:episode:7", Order: 1}},
	}
	seed := New(pool, Config{})
	if err := seed.cacheTitle(t.Context(), want); err != nil {
		t.Fatalf("seed cached title: %v", err)
	}
	app := New(pool, Config{CatalogGet: func(context.Context, string) (CatalogHit, error) {
		return CatalogHit{}, fmt.Errorf("provider unavailable")
	}})

	got, err := app.GetTitle(t.Context(), want.ID)
	if err != nil {
		t.Fatalf("GetTitle should use the valid cached catalog title when the provider is unavailable: %v", err)
	}
	if got.ID != want.ID || got.Title != want.Title || len(got.Episodes) != 1 || got.Episodes[0].ID != want.Episodes[0].ID {
		t.Fatalf("cached title = %#v, want %#v", got, want)
	}

	if _, err := app.GetTitle(t.Context(), "tmdb:show:404"); err == nil {
		t.Fatal("GetTitle succeeded for a provider failure with no cached title")
	}
}

func TestCatalogSearchSummaryPreservesDetailedShowForProviderFallback(t *testing.T) {
	pool := testDatabase(t)
	detailed := CatalogHit{
		ID:       "tmdb:show:42",
		Media:    "show",
		Title:    "Cached Show",
		Ended:    true,
		Synopsis: "Full provider synopsis.",
		Genres:   []string{"Drama"},
		Episodes: []Episode{{ID: "tmdb:episode:7", Order: 1, Title: "Pilot"}},
	}
	summary := CatalogHit{
		ID:       detailed.ID,
		Media:    "show",
		Title:    detailed.Title,
		Synopsis: "Short search synopsis.",
	}
	providerAvailable := true
	providerTitle := detailed
	app := New(pool, Config{
		CatalogGet: func(context.Context, string) (CatalogHit, error) {
			if !providerAvailable {
				return CatalogHit{}, fmt.Errorf("provider unavailable")
			}
			return providerTitle, nil
		},
		CatalogSearch: func(context.Context, string, string, string) ([]CatalogHit, error) {
			return []CatalogHit{summary}, nil
		},
	})

	if _, err := app.GetTitle(t.Context(), detailed.ID); err != nil {
		t.Fatalf("initial detailed lookup failed: %v", err)
	}
	if _, err := app.SearchCatalog(t.Context(), "Cached Show", "show", ""); err != nil {
		t.Fatalf("summary search failed: %v", err)
	}
	providerAvailable = false
	got, err := app.GetTitle(t.Context(), detailed.ID)
	if err != nil {
		t.Fatalf("cached detailed lookup failed after provider failure: %v", err)
	}
	if !got.Ended || got.Synopsis != detailed.Synopsis || len(got.Genres) != 1 || got.Genres[0] != "Drama" || len(got.Episodes) != 1 || got.Episodes[0].ID != "tmdb:episode:7" {
		t.Fatalf("summary search erased cached show details: %#v", got)
	}

	fresh := CatalogHit{
		ID:       detailed.ID,
		Media:    "show",
		Title:    "Cached Show",
		Synopsis: "Fresh provider synopsis.",
		Episodes: []Episode{{ID: "tmdb:episode:8", Order: 1, Title: "New Pilot"}},
	}
	providerAvailable = true
	providerTitle = fresh
	if _, err := app.GetTitle(t.Context(), fresh.ID); err != nil {
		t.Fatalf("fresh detailed lookup failed: %v", err)
	}
	providerAvailable = false
	got, err = app.GetTitle(t.Context(), fresh.ID)
	if err != nil {
		t.Fatalf("fresh cached detailed lookup failed after provider failure: %v", err)
	}
	if got.Synopsis != fresh.Synopsis || len(got.Episodes) != 1 || got.Episodes[0].ID != "tmdb:episode:8" {
		t.Fatalf("fresh provider details were not used: %#v", got)
	}
}

func TestCatalogSearchSummaryCannotRaceWithDetailedShowCache(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{})
	detailed := CatalogHit{
		ID:       "tmdb:show:race",
		Media:    "show",
		Title:    "Detailed Show",
		Ended:    true,
		Episodes: []Episode{{ID: "tmdb:episode:race", Order: 1}},
	}
	summary := CatalogHit{ID: detailed.ID, Media: "show", Title: "Summary Show"}
	start := make(chan struct{})
	errs := make(chan error, 2)
	go func() {
		<-start
		errs <- app.cacheSearchTitle(t.Context(), summary)
	}()
	go func() {
		<-start
		errs <- app.cacheTitle(t.Context(), detailed)
	}()
	close(start)
	for range 2 {
		if err := <-errs; err != nil {
			t.Fatalf("concurrent catalog cache write failed: %v", err)
		}
	}

	got, err := app.GetTitle(t.Context(), detailed.ID)
	if err != nil {
		t.Fatalf("load concurrently cached show: %v", err)
	}
	if got.Title != detailed.Title || !got.Ended || len(got.Episodes) != 1 || got.Episodes[0].ID != detailed.Episodes[0].ID {
		t.Fatalf("summary write replaced concurrent detailed show: %#v", got)
	}
}

func TestDiscoverUsersSearchWorksInPostgres(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{Env: "development", InviteCode: "invite"})
	alice := signup(t, app, "alice-search@example.test", "Alice")
	_ = signup(t, app, "bob-search@example.test", "Bob")
	response := callJSON(t, app, http.MethodGet, "/api/social/users?text=Bob", nil, alice.Token)
	if response.Code != http.StatusOK {
		t.Fatalf("discover users status = %d; body=%s", response.Code, response.Body.String())
	}
	var users []map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &users); err != nil || len(users) != 1 || users[0]["displayName"] != "Bob" {
		t.Fatalf("discovered users = %s (%v)", response.Body.String(), err)
	}
}

func TestProgressReplayAndVisibilityPersistInPostgres(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{Env: "development", InviteCode: "invite"})

	alice := signup(t, app, "alice@example.test", "Alice")
	bob := signup(t, app, "bob@example.test", "Bob")
	aliceID := userID(t, app, alice.Token)
	bobID := userID(t, app, bob.Token)
	seedTitle(t, pool, "show-1", "show")
	progress := map[string]any{
		"commandId": "progress-1", "titleId": "show-1", "baseVersion": 0, "rating": 0.5,
		"change":     map[string]any{"kind": "episode-watched", "titleId": "show-1", "episodeId": "s1e1", "runId": "run-1"},
		"occurredAt": map[string]any{"precision": "day", "day": "2026-10-07"},
		"audience":   map[string]any{"kind": "public"},
		"spoiler":    map[string]any{"kind": "episodes", "showId": "show-1", "requiredEpisodeIds": []string{"s1e2"}},
	}
	first := callJSON(t, app, http.MethodPost, "/api/progress", progress, alice.Token)
	if first.Code != http.StatusOK {
		t.Fatalf("first progress status = %d; body=%s", first.Code, first.Body.String())
	}
	logged := libraryValue(t, callJSON(t, app, http.MethodGet, "/api/library", nil, alice.Token))
	if len(logged) != 1 || logged[0]["rating"] != 0.5 {
		t.Fatalf("logged rating: %#v", logged)
	}
	readJournal := func(token string) []journalEntry {
		resp := callJSON(t, app, http.MethodGet, "/api/journal?year=2026", nil, token)
		var entries []journalEntry
		if resp.Code != 200 || json.Unmarshal(resp.Body.Bytes(), &entries) != nil {
			t.Fatal(resp.Body.String())
		}
		return entries
	}
	if entries := readJournal(alice.Token); len(entries) != 1 || entries[0].Date != "2026-10-07" || entries[0].Rating == nil || *entries[0].Rating != 0.5 {
		t.Fatalf("unexpected calendar entries: %+v", entries)
	}
	if len(readJournal(bob.Token)) != 0 {
		t.Fatal("journal crossed accounts")
	}
	firstBody := decodeMap(t, first)
	if firstBody["status"] != "accepted" || firstBody["version"] != float64(1) {
		t.Fatalf("first progress result = %#v", firstBody)
	}
	replay := callJSON(t, app, http.MethodPost, "/api/v1/progress", progress, alice.Token)
	if replay.Code != http.StatusOK || decodeMap(t, replay)["eventId"] != firstBody["eventId"] {
		t.Fatalf("identical retry did not replay receipt: %d %s", replay.Code, replay.Body.String())
	}
	changed := cloneMap(progress)
	changed["note"] = "different payload"
	mismatch := callJSON(t, app, http.MethodPost, "/api/progress", changed, alice.Token)
	if mismatch.Code != http.StatusConflict {
		t.Fatalf("same command id with changed body status = %d; body=%s", mismatch.Code, mismatch.Body.String())
	}
	follow := callJSON(t, app, http.MethodPost, "/api/social/follow", map[string]any{"targetId": aliceID, "following": true}, bob.Token)
	if follow.Code != http.StatusOK {
		t.Fatalf("follow status = %d; body=%s", follow.Code, follow.Body.String())
	}
	status := callJSON(t, app, http.MethodGet, "/api/social/status?userId="+aliceID, nil, bob.Token)
	if got := decodeMap(t, status); status.Code != http.StatusOK || got["following"] != true || got["followers"] != float64(1) {
		t.Fatalf("social profile status = %d %#v", status.Code, got)
	}

	feed := callJSON(t, app, http.MethodGet, "/api/feed?filter=following", nil, bob.Token)
	items := decodeMap(t, feed)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("public progress was not visible to another account: %#v", items)
	}
	activity := items[0].(map[string]any)
	if activity["detailHidden"] != true || activity["note"] != nil || activity["rating"] != nil {
		t.Fatalf("unearned episode spoiler leaked: %#v", activity)
	}

	// Older clients can send a reply with no explicit spoiler scope.
	parentID := activity["id"].(string)
	postReply := callJSON(t, app, http.MethodPost, "/api/social/reply", map[string]any{
		"commandId": "episode-reply", "activityId": parentID, "text": "Ending details", "spoiler": map[string]any{"kind": "none"},
	}, alice.Token)
	if postReply.Code != http.StatusOK {
		t.Fatal(postReply.Body.String())
	}
	for _, viewer := range []struct {
		token  string
		hidden bool
	}{{bob.Token, true}, {alice.Token, false}} {
		result := callJSON(t, app, http.MethodGet, "/api/social/replies?activityId="+parentID, nil, viewer.token)
		var thread []Reply
		if json.Unmarshal(result.Body.Bytes(), &thread) != nil || len(thread) != 1 || thread[0].DetailHidden != viewer.hidden || (thread[0].Text == nil) != viewer.hidden {
			t.Fatalf("reply did not respect parent scope: %s", result.Body.String())
		}
	}

	// Command IDs are local to an account. A private entry can have the
	// same ID as another account's public activity.
	private := cloneMap(progress)
	private["audience"] = map[string]any{"kind": "private"}
	other := callJSON(t, app, http.MethodPost, "/api/progress", private, bob.Token)
	if got := decodeMap(t, other); got["status"] != "accepted" {
		t.Fatal(got)
	}
	undo := callJSON(t, app, http.MethodPost, "/api/progress/correct", map[string]any{
		"commandId": "undo-private", "eventId": decodeMap(t, other)["eventId"], "baseVersion": 1, "retract": true,
	}, bob.Token)
	if got := decodeMap(t, undo); got["status"] != "accepted" {
		t.Fatal(got)
	}
	afterUndo := callJSON(t, app, http.MethodGet, "/api/feed?filter=following", nil, bob.Token)
	if len(decodeMap(t, afterUndo)["items"].([]any)) != 1 {
		t.Fatal("private correction removed another user's post")
	}

	stale := cloneMap(progress)
	stale["commandId"] = "progress-stale"
	conflict := callJSON(t, app, http.MethodPost, "/api/progress", stale, alice.Token)
	if got := decodeMap(t, conflict); got["status"] != "conflict" || got["currentVersion"] != float64(1) {
		t.Fatalf("stale library version result = %#v", got)
	}
	correction := callJSON(t, app, http.MethodPost, "/api/progress/correct", map[string]any{
		"commandId": "correction-1", "eventId": firstBody["eventId"], "baseVersion": 1, "retract": true,
	}, alice.Token)
	if correction.Code != http.StatusOK {
		t.Fatalf("correction status = %d; body=%s", correction.Code, correction.Body.String())
	}
	if got := decodeMap(t, correction); got["status"] != "accepted" || got["version"] != float64(2) {
		t.Fatalf("correction result = %#v", got)
	}
	library := callJSON(t, app, http.MethodGet, "/api/library", nil, alice.Token)
	if library.Code != http.StatusOK {
		t.Fatalf("library status = %d; body=%s", library.Code, library.Body.String())
	}
	if len(readJournal(alice.Token)) != 0 {
		t.Fatal("retracted entry still in calendar")
	}
	libraryItems := libraryValue(t, library)
	if len(libraryItems) != 1 || libraryItems[0]["state"] != "planned" || len(libraryItems[0]["runs"].([]any)) != 0 {
		t.Fatalf("retracted progress was not replayed out of library: %#v", libraryItems)
	}
	feed = callJSON(t, app, http.MethodGet, "/api/feed?filter=following", nil, bob.Token)
	if got := decodeMap(t, feed)["items"].([]any); len(got) != 0 {
		t.Fatalf("retracted progress remained in feed: %#v", got)
	}
	edit := callJSON(t, app, http.MethodPost, "/api/library/edit", map[string]any{
		"commandId": "edit-1", "titleId": "show-1", "baseVersion": 2,
		"patch": map[string]any{"rating": 8.5, "liked": true, "note": "A favorite"},
	}, alice.Token)
	if edit.Code != http.StatusOK {
		t.Fatalf("library edit status = %d; body=%s", edit.Code, edit.Body.String())
	}
	if got := decodeMap(t, edit); got["status"] != "accepted" || got["version"] != float64(3) {
		t.Fatalf("library edit result = %#v", got)
	}
	library = callJSON(t, app, http.MethodGet, "/api/library", nil, alice.Token)
	libraryItems = libraryValue(t, library)
	if len(libraryItems) != 1 || libraryItems[0]["rating"] != 8.5 || libraryItems[0]["liked"] != true || libraryItems[0]["note"] != "A favorite" {
		t.Fatalf("library edit did not persist fields: %#v", libraryItems)
	}
	showcase := callJSON(t, app, http.MethodPost, "/api/showcase", map[string]any{
		"commandId": "showcase-1", "baseVersion": 0,
		"showcase": map[string]any{"userId": aliceID, "version": 0, "theme": "midnight", "shelves": []any{
			map[string]any{"id": "shelf-1", "title": "Favorites", "layout": "covers", "itemIds": []string{"show-1"}, "audience": map[string]any{"kind": "public"}},
			map[string]any{"id": "shelf-2", "title": "Private notes", "layout": "spread", "itemIds": []string{"show-1"}, "audience": map[string]any{"kind": "private"}},
		}},
	}, alice.Token)
	if showcase.Code != http.StatusOK || decodeMap(t, showcase)["status"] != "accepted" {
		t.Fatalf("showcase save failed: %d %s", showcase.Code, showcase.Body.String())
	}
	showcaseRead := callJSON(t, app, http.MethodGet, "/api/v1/showcase?userId="+aliceID, nil, bob.Token)
	if got := decodeMap(t, showcaseRead); got["theme"] != "midnight" || len(got["shelves"].([]any)) != 1 {
		t.Fatalf("showcase did not persist for follower: %#v", got)
	}
	anonymousShowcase := callJSON(t, app, http.MethodGet, "/api/showcase?userId="+aliceID, nil, "")
	if got := decodeMap(t, anonymousShowcase); anonymousShowcase.Code != http.StatusOK || len(got["shelves"].([]any)) != 1 {
		t.Fatalf("anonymous showcase leaked private shelf: %d %#v", anonymousShowcase.Code, got)
	}
	ownerShowcase := callJSON(t, app, http.MethodGet, "/api/showcase?userId="+aliceID, nil, alice.Token)
	if got := decodeMap(t, ownerShowcase); len(got["shelves"].([]any)) != 2 {
		t.Fatalf("showcase owner did not retain private shelf: %#v", got)
	}
	collection := callJSON(t, app, http.MethodPost, "/api/collection", map[string]any{
		"commandId": "collection-1", "id": "00000000-0000-4000-8000-000000000001", "version": 0,
		"title": "Shared favorites", "titleIds": []string{"show-1"}, "audience": map[string]any{"kind": "public"},
	}, alice.Token)
	if collection.Code != http.StatusOK || decodeMap(t, collection)["status"] != "accepted" {
		t.Fatalf("collection save failed: %d %s", collection.Code, collection.Body.String())
	}
	collectionRead := callJSON(t, app, http.MethodGet, "/api/collection?id=00000000-0000-4000-8000-000000000001", nil, bob.Token)
	if got := decodeMap(t, collectionRead); got["title"] != "Shared favorites" || len(got["titleIds"].([]any)) != 1 {
		t.Fatalf("collection did not persist: %#v", got)
	}
	draft := callJSON(t, app, http.MethodPost, "/api/social/review/draft", map[string]any{
		"id": "draft-1", "titleId": "show-1", "text": "A thoughtful show", "version": 0, "rating": 9.5,
	}, alice.Token)
	if draft.Code != http.StatusOK || decodeMap(t, draft)["version"] != float64(1) {
		t.Fatalf("review draft save failed: %d %s", draft.Code, draft.Body.String())
	}
	drafts := libraryValue(t, callJSON(t, app, http.MethodGet, "/api/social/review/drafts", nil, alice.Token))
	if len(drafts) != 1 || drafts[0]["rating"] != 9.5 {
		t.Fatalf("draft ratings: %#v", drafts)
	}
	published := callJSON(t, app, http.MethodPost, "/api/social/review/publish", map[string]any{
		"commandId": "review-1", "draftId": "draft-1", "baseVersion": 1,
		"audience": map[string]any{"kind": "public"}, "spoiler": map[string]any{"kind": "none"},
	}, alice.Token)
	if published.Code != http.StatusOK {
		t.Fatalf("review publish failed: %d %s", published.Code, published.Body.String())
	}
	reviewID := decodeMap(t, published)["activityId"].(string)
	review := callJSON(t, app, http.MethodGet, "/api/activity?id="+reviewID, nil, bob.Token)
	if got := decodeMap(t, review); got["note"] != "A thoughtful show" || got["rating"] != 9.5 {
		t.Fatalf("published review did not preserve draft: %#v", got)
	}
	reply := callJSON(t, app, http.MethodPost, "/api/social/reply", map[string]any{
		"commandId": "reply-1", "activityId": reviewID, "text": "I agree", "spoiler": map[string]any{"kind": "none"},
	}, bob.Token)
	if reply.Code != http.StatusOK {
		t.Fatalf("reply create failed: %d %s", reply.Code, reply.Body.String())
	}
	if decodeMap(t, reply)["replyId"] == nil {
		t.Fatalf("reply id missing: %s", reply.Body.String())
	}
	replies := callJSON(t, app, http.MethodGet, "/api/social/replies?activityId="+reviewID, nil, alice.Token)
	var replyItems []map[string]any
	if err := json.Unmarshal(replies.Body.Bytes(), &replyItems); err != nil || len(replyItems) != 1 || replyItems[0]["text"] != "I agree" || replyItems[0]["author"].(map[string]any)["id"] != bobID {
		t.Fatalf("reply did not persist: %s (%v)", replies.Body.String(), err)
	}
	reaction := callJSON(t, app, http.MethodPost, "/api/social/react", map[string]any{"activityId": reviewID, "liked": true}, bob.Token)
	if reaction.Code != http.StatusOK {
		t.Fatalf("reaction failed: %d %s", reaction.Code, reaction.Body.String())
	}
	review = callJSON(t, app, http.MethodGet, "/api/activity?id="+reviewID, nil, bob.Token)
	if got := decodeMap(t, review); got["reactionCount"] != float64(1) || got["likedByViewer"] != true {
		t.Fatalf("reaction was not reflected: %#v", got)
	}
	settings := callJSON(t, app, http.MethodPost, "/api/account/settings", map[string]any{
		"region": "GB", "timeZone": "Asia/Kolkata", "defaultAudience": "friends", "lowData": true,
		"notificationPreferences": map[string]bool{"directReplies": true},
	}, alice.Token)
	if settings.Code != http.StatusOK || decodeMap(t, settings)["region"] != "GB" {
		t.Fatalf("settings save failed: %d %s", settings.Code, settings.Body.String())
	}
	settingsRead := callJSON(t, app, http.MethodGet, "/api/account/settings", nil, alice.Token)
	if got := decodeMap(t, settingsRead); got["timeZone"] != "Asia/Kolkata" || got["lowData"] != true {
		t.Fatalf("settings did not persist: %#v", got)
	}
	block := callJSON(t, app, http.MethodPost, "/api/social/block", map[string]any{"targetId": aliceID}, bob.Token)
	if block.Code != http.StatusOK {
		t.Fatalf("block failed: %d %s", block.Code, block.Body.String())
	}
	blockedReview := callJSON(t, app, http.MethodGet, "/api/activity?id="+reviewID, nil, bob.Token)
	if blockedReview.Code != http.StatusNotFound {
		t.Fatalf("blocked activity status = %d; body=%s", blockedReview.Code, blockedReview.Body.String())
	}
}

type testSession struct {
	Token string `json:"token"`
}

func signup(t *testing.T, app http.Handler, email, displayName string) testSession {
	t.Helper()
	body := map[string]any{"inviteCode": "invite", "email": email, "password": "correct horse battery staple", "displayName": displayName}
	response := callJSON(t, app, http.MethodPost, "/api/auth/signup", body, "")
	if response.Code != http.StatusOK {
		t.Fatalf("signup %s status = %d; body=%s", email, response.Code, response.Body.String())
	}
	var session testSession
	if err := json.Unmarshal(response.Body.Bytes(), &session); err != nil {
		t.Fatalf("decode signup session: %v", err)
	}
	if session.Token == "" {
		t.Fatal("signup returned empty session token")
	}
	return session
}

func userID(t *testing.T, app http.Handler, token string) string {
	t.Helper()
	response := callJSON(t, app, http.MethodGet, "/api/auth/me", nil, token)
	if response.Code != http.StatusOK {
		t.Fatalf("auth/me status = %d; body=%s", response.Code, response.Body.String())
	}
	return decodeMap(t, response)["id"].(string)
}

func callJSON(t *testing.T, app http.Handler, method, target string, body any, token string) *httptest.ResponseRecorder {
	t.Helper()
	var payload *bytes.Buffer
	if body == nil {
		payload = bytes.NewBuffer(nil)
	} else {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request: %v", err)
		}
		payload = bytes.NewBuffer(encoded)
	}
	request := httptest.NewRequest(method, target, payload)
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	response := httptest.NewRecorder()
	app.ServeHTTP(response, request)
	return response
}

func decodeMap(t *testing.T, response *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var result map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatalf("decode response %q: %v", response.Body.String(), err)
	}
	return result
}

func libraryValue(t *testing.T, response *httptest.ResponseRecorder) []map[string]any {
	t.Helper()
	var value []map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &value); err != nil {
		t.Fatalf("decode library %q: %v", response.Body.String(), err)
	}
	return value
}

func cloneMap(input map[string]any) map[string]any {
	copy := make(map[string]any, len(input))
	for key, value := range input {
		copy[key] = value
	}
	return copy
}

func testDatabase(t *testing.T) *pgxpool.Pool {
	return testDatabaseWithMaxConnections(t, 0)
}

func testDatabaseWithMaxConnections(t *testing.T, maxConnections int32) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("LUDEX_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("LUDEX_TEST_DATABASE_URL is not set")
	}
	admin, err := pgxpool.New(t.Context(), url)
	if err != nil {
		t.Fatalf("connect integration database: %v", err)
	}
	schema := fmt.Sprintf("ludex_core_test_%d", time.Now().UnixNano())
	if _, err := admin.Exec(t.Context(), `CREATE SCHEMA "`+schema+`"`); err != nil {
		admin.Close()
		t.Fatalf("create isolated test schema: %v", err)
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		_, _ = admin.Exec(t.Context(), `DROP SCHEMA "`+schema+`" CASCADE`)
		admin.Close()
		t.Fatalf("parse LUDEX_TEST_DATABASE_URL: %v", err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	if maxConnections > 0 {
		cfg.MaxConns = maxConnections
	}
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		_, _ = admin.Exec(t.Context(), `DROP SCHEMA "`+schema+`" CASCADE`)
		admin.Close()
		t.Fatalf("connect integration database: %v", err)
	}
	t.Cleanup(func() {
		pool.Close()
		if _, err := admin.Exec(context.Background(), `DROP SCHEMA "`+schema+`" CASCADE`); err != nil {
			t.Errorf("drop test schema: %v", err)
		}
		admin.Close()
	})
	if err := db.Migrate(t.Context(), pool); err != nil {
		t.Fatalf("apply migrations: %v", err)
	}
	return pool
}

func seedTitle(t *testing.T, pool *pgxpool.Pool, id, media string) {
	t.Helper()
	_, err := pool.Exec(t.Context(), `INSERT INTO titles (id, media, title, provider_ids, episodes) VALUES ($1, $2, $3, '{}'::jsonb, '[{"id":"s1e1","order":1},{"id":"s1e2","order":2}]'::jsonb) ON CONFLICT (id) DO NOTHING`, id, media, "Example")
	if err != nil {
		t.Fatalf("seed title: %v", err)
	}
}

func TestHealthRequiresAppliedMigrations(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{})
	check := func(want int) {
		t.Helper()
		w := httptest.NewRecorder()
		app.ServeHTTP(w, httptest.NewRequest("GET", "/api/health", nil))
		if w.Code != want {
			t.Fatalf("health status %d, want %d", w.Code, want)
		}
	}
	check(http.StatusOK)
	if _, err := pool.Exec(t.Context(), "DELETE FROM ludex_schema_migrations WHERE name=(SELECT min(name) FROM ludex_schema_migrations)"); err != nil {
		t.Fatal(err)
	}
	check(http.StatusServiceUnavailable)
}

func TestAuthConfigReportsBrowserSignInAvailability(t *testing.T) {
	for _, tc := range []struct {
		cfg     Config
		enabled bool
	}{
		{Config{GoogleAndroidClientID: "android"}, false},
		{Config{GoogleWebClientID: "web", RedirectURI: "https://api.example.org/api/auth/google/callback"}, false},
		{Config{GoogleWebClientID: "web", GoogleWebClientSecret: "fixture", RedirectURI: "https://api.example.org/api/auth/google/callback"}, true},
	} {
		w := httptest.NewRecorder()
		New(nil, tc.cfg).ServeHTTP(w, httptest.NewRequest("GET", "/api/auth/config", nil))
		var result struct {
			GoogleEnabled *bool `json:"googleEnabled"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || result.GoogleEnabled == nil || *result.GoogleEnabled != tc.enabled {
			t.Fatalf("expected googleEnabled=%v, got %s", tc.enabled, w.Body)
		}
	}
}

func TestFeedCursorAcrossReplicas(t *testing.T) {
	cfg := Config{CursorSigningKey: bytes.Repeat([]byte{1}, 32)}
	input := feedCursor{Viewer: "reader", Revision: 1, After: "item"}
	cursor, err := New(nil, cfg).encodeCursor(input)
	if err != nil {
		t.Fatal(err)
	}
	got, err := New(nil, cfg).decodeCursor(cursor)
	if err != nil || got != input {
		t.Fatalf("cursor on another replica: %v %v", got, err)
	}
	if _, err := New(nil, Config{}).decodeCursor(cursor); err == nil {
		t.Fatal("unrelated instance accepted cursor")
	}
}

func TestGameDeviceAndCompletionRoundTrip(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{Env: "development", InviteCode: "invite"})
	user := signup(t, app, "play@example.test", "Player")
	seedTitle(t, pool, "game-1", "game")
	for index, kind := range []string{"game-session", "story-completed"} {
		change := map[string]any{"kind": kind, "titleId": "game-1", "runId": "run-1", "minutes": 35}
		if index == 0 {
			change["playedOn"] = "Steam Deck"
			change["emulator"] = "Dolphin"
		}
		resp := callJSON(t, app, http.MethodPost, "/api/progress", map[string]any{
			"commandId": kind, "titleId": "game-1", "baseVersion": index, "change": change,
			"occurredAt": map[string]any{"precision": "day", "day": "2025-10-07"},
			"audience":   map[string]any{"kind": "private"}, "spoiler": map[string]any{"kind": "none"},
		}, user.Token)
		if got := decodeMap(t, resp); got["status"] != "accepted" {
			t.Fatal(got)
		}
	}
	resp := callJSON(t, app, http.MethodGet, "/api/library", nil, user.Token)
	var items []LibraryItem
	if err := json.Unmarshal(resp.Body.Bytes(), &items); err != nil || len(items) != 1 || len(items[0].Runs) != 1 {
		t.Fatal(resp.Body.String())
	}
	run := items[0].Runs[0]
	if run.Minutes != 70 || run.PlayedOn != "Steam Deck" || run.Emulator != "Dolphin" || !run.StoryCompleted {
		t.Fatalf("unexpected run %#v", run)
	}
}
