package companion

import (
	"context"
	"encoding/json"
	"ludex/backend/internal/catalog"
	"testing"
)

func TestThroughEpisodeUsesSingleExistingRun(t *testing.T) {
	fixture := &retrievalCatalogFixture{title: catalog.Hit{ID: "show", Title: "Example", Media: "show", Episodes: []catalog.Episode{
		{ID: "pilot", Season: 1, Number: 1}, {ID: "next", Season: 1, Number: 2},
	}}}
	record := LibraryRecord{Title: "Example", Media: "show", TitleID: "show", Version: 4, Runs: json.RawMessage(`[{"id":"run-1","watchedEpisodeIds":["pilot"]}]`)}
	service := Service{cfg: Config{
		Catalog: fixture, LoadLibrary: func(context.Context, string) ([]LibraryRecord, error) { return []LibraryRecord{record}, nil },
		ApplyProgress: func(context.Context, string, json.RawMessage) (json.RawMessage, error) {
			t.Fatal("applied before confirmation")
			return nil, nil
		},
	}}
	match := throughPattern.FindStringSubmatch("I've watched Example through episode 2.")
	_, _, actions := service.episodeProposal(t.Context(), "viewer", match)
	if len(actions) != 1 {
		t.Fatal("missing proposal")
	}
	cmd, _, err := decodeProgressCommand(string(actions[0].Payload))
	if err != nil || cmd.BaseVersion != 4 || cmd.Change.RunID != "run-1" || cmd.Liked != nil || cmd.Rating != nil || cmd.Audience.Kind != "private" {
		t.Fatalf("proposal: %#v %v", cmd, err)
	}
	fixture.title.Episodes = append(fixture.title.Episodes, catalog.Episode{ID: "second-season", Season: 2, Number: 1})
	for _, text := range []string{"I watched Example through S2E1", "I have watched Example up to season 2 episode 1 and liked it so far"} {
		parts := throughPattern.FindStringSubmatch(text)
		if parts == nil {
			t.Fatal(text)
		}
		_, _, drafts := service.episodeProposal(t.Context(), "viewer", parts)
		if len(drafts) != 1 {
			t.Fatalf("missing proposal for %s", text)
		}
		cmd, _, err := decodeProgressCommand(string(drafts[0].Payload))
		if err != nil || len(cmd.Change.EpisodeIDs) != 3 || cmd.Change.EpisodeIDs[2] != "second-season" {
			t.Fatalf("incorrect range: %+v", cmd)
		}
	}
	record.Runs = json.RawMessage(`[{"id":"run-1"},{"id":"run-2"}]`)
	if _, _, actions := service.episodeProposal(t.Context(), "viewer", match); len(actions) != 0 {
		t.Fatal("guessed a run")
	}
	record.Runs = nil
	fixture.title.Episodes[1].Number = 3
	if _, _, actions := service.episodeProposal(t.Context(), "viewer", match); len(actions) != 0 {
		t.Fatal("accepted a missing episode")
	}
}
