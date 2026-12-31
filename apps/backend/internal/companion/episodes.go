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
var throughPattern = regexp.MustCompile(`(?i)^i(?:['’]ve| have)?\s+watched\s+(.+?)\s+(?:up\s*to|through)\s+(?:(?:season\s*|s)([1-9][0-9]{0,2})\s*,?\s*)?(?:episode|ep|e)\.?\s*([1-9][0-9]{0,2})(?:,?\s+and\s+((?:i\s+)?(?:have\s+)?(?:like|liked|love|loved)\s+it(?:\s+so\s+far)?))?[.!]*$`)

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
	season := 1
	if match[2] != "" {
		season, _ = strconv.Atoi(match[2])
	}
	count, _ := strconv.Atoi(match[3])
	if err != nil || hit.ID != record.TitleID || hit.Media != "show" || !strings.EqualFold(hit.Title, name) || len(hit.Episodes) < count {
		return unavailable, nil, nil
	}
	var ids []string
	prevSeason, prevNumber := 1, 0
	found := false
	for _, e := range hit.Episodes {
		if e.Season == prevSeason+1 {
			prevSeason = e.Season
			prevNumber = 0
		}
		if e.ID == "" || e.Season != prevSeason || e.Number != prevNumber+1 || e.Season > season {
			return unavailable, nil, nil
		}
		prevNumber = e.Number
		if date, err := time.Parse(time.RFC3339, e.ReleasedAt); err == nil && date.After(time.Now()) {
			return unavailable, nil, nil
		}
		ids = append(ids, e.ID)
		if e.Season == season && e.Number == count {
			found = true
			break
		}
	}
	if !found {
		return unavailable, nil, nil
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
	if season > 1 {
		summary = fmt.Sprintf("Mark all episodes through season %d, episode %d as watched", season, count)
	}
	summary += ", keeping any skips"
	if match[4] != "" {
		liked := true
		cmd.Liked = &liked
		summary += " and like the show"
	}
	payload, _ := json.Marshal(cmd)
	proposal := newProposal(userID, hit.Title, summary+". This update is private.", payload, record.Version, time.Now().Add(s.cfg.MaxProposalAge))
	proposal.AcceptsRating = true
	return fmt.Sprintf("You’re through season %d, episode %d of %s. Want to give it a rating out of 10? You can also confirm without one.", season, count, hit.Title), []Citation{catalogDocument(hit).Citation}, []proposalDraft{proposal}
}
