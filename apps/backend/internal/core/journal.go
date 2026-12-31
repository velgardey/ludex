package core

import (
	"context"
	"fmt"
	"strconv"
)

// Journal entries reflect active commands, including corrections. Exclude notes,
// audience details and provider payloads from this compact calendar projection.
type journalEntry struct {
	ID      string   `json:"id"`
	TitleID string   `json:"titleId"`
	Title   string   `json:"title"`
	Media   string   `json:"media"`
	Date    string   `json:"date"`
	Kind    string   `json:"kind"`
	Minutes int      `json:"minutes,omitempty"`
	Rating  *float64 `json:"rating,omitempty"`
}

func (a *App) journal(ctx context.Context, userID, year string) ([]journalEntry, error) {
	if year != "unknown" {
		n, err := strconv.Atoi(year)
		if err != nil || len(year) != 4 || n < 1000 || n > 9999 {
			return nil, badRequest("invalid-journal-year")
		}
	}
	rows, err := a.db.Query(ctx, `
 WITH entries AS (
 SELECT e.event_id,e.title_id,t.title,t.media,e.sequence,
 CASE e.command->'occurredAt'->>'precision'
 WHEN 'instant' THEN left(e.command->'occurredAt'->>'iso',10)
 WHEN 'day' THEN e.command->'occurredAt'->>'day'
 WHEN 'month' THEN e.command->'occurredAt'->>'month'
 ELSE '' END AS day,
 e.change->>'kind' AS kind,coalesce((e.change->>'minutes')::int,0) AS minutes,
 (e.command->>'rating')::float8 AS rating
 FROM progress_events e JOIN titles t ON t.id=e.title_id
 WHERE e.user_id=$1 AND e.active)
 SELECT event_id,title_id,title,media,day,kind,minutes,rating FROM entries
 WHERE CASE WHEN $2='unknown' THEN day='' ELSE left(day,4)=$2 END
 ORDER BY day DESC, sequence DESC,event_id`, userID, year)
	if err != nil {
		return nil, fmt.Errorf("read journal: %w", err)
	}
	defer rows.Close()
	result := []journalEntry{}
	for rows.Next() {
		var e journalEntry
		if err := rows.Scan(&e.ID, &e.TitleID, &e.Title, &e.Media, &e.Date, &e.Kind, &e.Minutes, &e.Rating); err != nil {
			return nil, err
		}
		result = append(result, e)
	}
	return result, rows.Err()
}
