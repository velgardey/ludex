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
