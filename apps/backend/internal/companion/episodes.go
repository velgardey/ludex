package companion

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Only handle affirmative, first-person statements locally. A bare episode
// number means season one, and the preview spells out that interpretation.
var throughPattern = regexp.MustCompile(`(?i)^i(?:['’]ve| have)?\s+watched\s+(.+?)\s+(?:up\s*to|through)\s+(?:ep(?:isode)?\.?\s*)([1-9][0-9]{0,2})(?:,?\s+and\s+((?:i\s+)?(?:have\s+)?(?:like|liked|love|loved)\s+it(?:\s+so\s+far)?))?[.!]*$`)

func (s *Service) episodeProposal(ctx context.Context, userID string, match []string) (string, []Citation, []proposalDraft) {
	const unavailable = "I couldn’t verify that show and episode. Check the title and episode number, then try again. Nothing was saved."
	const ambiguous = "I found multiple matches. Open the show in your library to pick the right series and run. Nothing was saved."
	if s.cfg.LoadLibrary == nil || s.cfg.Catalog == nil || s.cfg.ApplyProgress == nil {
		return unavailable, nil, nil
	}
	records, err := s.cfg.LoadLibrary(ctx, userID)
	if err != nil {
		return unavailable, nil, nil
	}
	name := strings.TrimSpace(match[1])
	var record LibraryRecord
	for _, r := range records {
		if r.Media == "show" && strings.EqualFold(r.Title, name) {
			if record.TitleID != "" {
				return ambiguous, nil, nil
			}
			record = r
		}
	}
	if record.TitleID == "" {
		hits, err := s.cfg.Catalog.Search(ctx, name, "show", "")
		if err != nil {
			return unavailable, nil, nil
		}
		for _, h := range hits {
			if h.Media != "show" || !strings.EqualFold(h.Title, name) {
				continue
			}
			if record.TitleID != "" {
				return ambiguous, nil, nil
			}
			record = LibraryRecord{TitleID: h.ID, Title: h.Title, Media: h.Media}
		}
	}
	if record.TitleID == "" {
		return unavailable, nil, nil
	}
	hit, err := s.cfg.Catalog.Title(ctx, record.TitleID)
	count, _ := strconv.Atoi(match[2])
	if err != nil || hit.ID != record.TitleID || hit.Media != "show" || !strings.EqualFold(hit.Title, name) || len(hit.Episodes) < count {
		return unavailable, nil, nil
	}
	var ids []string
	for i, e := range hit.Episodes[:count] {
		if e.ID == "" || e.Season != 1 || e.Number != i+1 {
			return unavailable, nil, nil
		}
		if date, err := time.Parse(time.RFC3339, e.ReleasedAt); err == nil && date.After(time.Now()) {
			return unavailable, nil, nil
		}
		ids = append(ids, e.ID)
	}
	var runs []progressRunContext
	if len(record.Runs) > 0 && json.Unmarshal(record.Runs, &runs) != nil {
		return unavailable, nil, nil
	}
	if len(runs) > 1 || record.State == "completed" {
		return "Which viewing are you updating? Open the show to choose a run or start a rewatch. Nothing was saved.", nil, nil
	}
	runID := uuid.NewString()
	if len(runs) == 1 {
		runID = runs[0].ID
	}
	if runID == "" {
		return unavailable, nil, nil
	}
	cmd := progressCommand{
		CommandID: uuid.NewString(), TitleID: hit.ID, BaseVersion: record.Version,
		Change:     progressChange{Kind: "episodes-through", RunID: runID, TitleID: hit.ID, EpisodeIDs: ids},
		OccurredAt: dateValue{Precision: "unknown"},
	}
	cmd.Audience.Kind = "private"
	cmd.Spoiler.Kind = "none"
	summary := fmt.Sprintf("Mark season 1 through episode %d as watched", count)
	if match[3] != "" {
		liked := true
		cmd.Liked = &liked
		summary += " and like the show"
	}
	payload, _ := json.Marshal(cmd)
	proposal := newProposal(userID, hit.Title, summary+". This update is private.", payload, record.Version, time.Now().Add(s.cfg.MaxProposalAge))
	proposal.AcceptsRating = true
	return fmt.Sprintf("You’re through episode %d of %s. Want to give it a rating out of 10? You can also confirm without one.", count, hit.Title), []Citation{catalogDocument(hit).Citation}, []proposalDraft{proposal}
}
