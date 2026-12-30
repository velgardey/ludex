package core

import (
	"context"
	"encoding/json"
	"ludex/backend/internal/catalog"
	"ludex/backend/internal/companion"
	"net/http"
	"testing"
)

type showFixture struct{ catalog.Hit }

func (f showFixture) Search(_ context.Context, text, media, region string) ([]catalog.Hit, error) {
	if text != "better call saul" || media != "show" {
		return nil, nil
	}
	return []catalog.Hit{f.Hit}, nil
}
func (f showFixture) Title(_ context.Context, id string) (catalog.Hit, error) { return f.Hit, nil }

func TestCompanionThroughEpisodeConfirmation(t *testing.T) {
	pool := testDatabase(t)
	app := New(pool, Config{Env: "development", InviteCode: "invite"})
	user := signup(t, app, "viewer@example.test", "Viewer")
	show := catalog.Hit{ID: "tmdb:show:60059", Title: "Better Call Saul", Media: "show"}
	for i, id := range []string{"pilot", "second", "third", "fourth"} {
		show.Episodes = append(show.Episodes, catalog.Episode{ID: id, Season: 1, Number: i + 1, Order: i + 1})
	}
	data, _ := json.Marshal(show)
	var cached CatalogHit
	if err := json.Unmarshal(data, &cached); err != nil {
		t.Fatal(err)
	}
	if err := app.cacheTitle(t.Context(), cached); err != nil {
		t.Fatal(err)
	}
	assistant := companion.New(pool, companion.Config{ResolveUser: app.ResolveUser, Catalog: showFixture{show}, LoadLibrary: func(context.Context, string) ([]companion.LibraryRecord, error) { return nil, nil }, ApplyProgress: app.ApplyProgress})
	send := func(id string) string {
		response := callJSON(t, assistant, http.MethodPost, "/messages", map[string]string{"text": "i have watched better call saul upto ep 3 and have liked it so far", "requestId": id}, user.Token)
		var result companion.SendResponse
		if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil || len(result.AssistantMessage.Actions) != 1 || !result.AssistantMessage.Actions[0].AcceptsRating {
			t.Fatalf("proposal: %s (%v)", response.Body, err)
		}
		return "/actions/" + result.AssistantMessage.Actions[0].ID + "/confirm"
	}
	path := send("first")
	if send("first") != path {
		t.Fatal("message replay returned a different action")
	}
	stale := send("second")
	if response := callJSON(t, assistant, http.MethodPost, path, map[string]float64{"rating": 7.25}, user.Token); response.Code != 400 {
		t.Fatalf("invalid rating accepted: %s", response.Body)
	}
	load := func() []LibraryItem {
		var items []LibraryItem
		response := callJSON(t, app, http.MethodGet, "/api/library", nil, user.Token)
		if err := json.Unmarshal(response.Body.Bytes(), &items); err != nil {
			t.Fatal(err)
		}
		return items
	}
	if len(load()) != 0 {
		t.Fatal("proposal changed the library without confirmation")
	}
	for range 2 {
		response := callJSON(t, assistant, http.MethodPost, path, map[string]float64{"rating": 8.5}, user.Token)
		if response.Code != 200 || decodeMap(t, response)["status"] != "confirmed" {
			t.Fatalf("confirmation: %s", response.Body)
		}
	}
	if response := callJSON(t, assistant, http.MethodPost, stale, nil, user.Token); response.Code != 409 {
		t.Fatalf("stale confirmation: %s", response.Body)
	}
	items := load()
	if len(items) != 1 || items[0].Version != 1 || items[0].Liked == nil || !*items[0].Liked || items[0].Rating == nil || *items[0].Rating != 8.5 || len(items[0].Runs) != 1 || len(items[0].Runs[0].WatchedEpisodeIDs) != 3 {
		t.Fatalf("saved progress: %+v", items)
	}
}
