package core

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"

	"github.com/jackc/pgx/v5"

	"ludex/backend/internal/catalog"
)

func (a *App) GetTitle(ctx context.Context, id string) (CatalogHit, error) {
	return a.getTitle(ctx, id)
}

func (a *App) SearchCatalog(ctx context.Context, text, media, region string) ([]CatalogHit, error) {
	if a.cfg.CatalogSearch != nil {
		items, err := a.cfg.CatalogSearch(ctx, text, media, region)
		if errors.Is(err, catalog.ErrProviderUnconfigured) {
			return a.searchCachedCatalog(ctx, text, media)
		}
		if err != nil {
			return nil, catalogProblem(err)
		}
		for _, item := range items {
			if err := a.cacheSearchTitle(ctx, item); err != nil {
				return nil, err
			}
		}
		return items, nil
	}
	return a.searchCachedCatalog(ctx, text, media)
}

func catalogProblem(err error) error {
	switch {
	case errors.Is(err, catalog.ErrInvalidQuery):
		return badRequest("invalid-catalog-query")
	case errors.Is(err, catalog.ErrProviderUnconfigured):
		return problem(503, "catalog-unavailable")
	case errors.Is(err, catalog.ErrTitleNotFound):
		return notFound("title-not-found")
	default:
		return problem(502, "catalog-provider-error")
	}
}

func (a *App) searchCachedCatalog(ctx context.Context, text, media string) ([]CatalogHit, error) {
	if a.db == nil {
		return nil, problem(503, "catalog-unavailable")
	}
	rows, err := a.db.Query(ctx, `
		SELECT id,media,title,provider_ids,episodes,body FROM titles
		WHERE (strpos(lower(title), lower($1)) > 0 OR
          strpos(regexp_replace(lower(title), '[[:punct:][:space:]]+', ' ', 'g'),
            nullif(trim(regexp_replace(lower($1), '[[:punct:][:space:]]+', ' ', 'g')), '')) > 0)
		  AND ($2 = '' OR media = $2)
		ORDER BY title LIMIT 50`, strings.TrimSpace(text), media)
	if err != nil {
		return nil, fmt.Errorf("search cached catalog: %w", err)
	}
	return readCatalogRows(rows)
}

func readCatalogRows(rows pgx.Rows) ([]CatalogHit, error) {
	defer rows.Close()
	result := make([]CatalogHit, 0)
	for rows.Next() {
		var id, media, title string
		var providerIDs, episodes, raw []byte
		if err := rows.Scan(&id, &media, &title, &providerIDs, &episodes, &raw); err != nil {
			return nil, fmt.Errorf("read cached catalog hit: %w", err)
		}
		item, err := decodeCatalogHit(id, media, title, providerIDs, episodes, raw)
		if err != nil {
			return nil, fmt.Errorf("decode cached catalog hit: %w", err)
		}
		result = append(result, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate cached catalog: %w", err)
	}
	return result, nil
}

func (a *App) getTitle(ctx context.Context, id string) (CatalogHit, error) {
	if strings.TrimSpace(id) == "" {
		return CatalogHit{}, badRequest("title-required")
	}
	if a.cfg.CatalogGet != nil {
		item, err := a.cfg.CatalogGet(ctx, id)
		if err != nil {
			if a.db == nil {
				return CatalogHit{}, catalogProblem(err)
			}
			cached, cacheErr := a.loadCachedTitle(ctx, id)
			if cacheErr == nil {
				return cached, nil
			}
			if errors.Is(cacheErr, pgx.ErrNoRows) {
				return CatalogHit{}, catalogProblem(err)
			}
			return CatalogHit{}, fmt.Errorf("catalog provider failed and cached title fallback failed: %w", cacheErr)
		}
		if item.ID != id {
			return CatalogHit{}, badRequest("catalog-id-mismatch")
		}
		if err := a.cacheTitle(ctx, item); err != nil {
			return CatalogHit{}, err
		}
		return item, nil
	}
	if a.db == nil {
		return CatalogHit{}, problem(503, "catalog-unavailable")
	}
	item, err := a.loadCachedTitle(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return CatalogHit{}, notFound("title-not-found")
	}
	if err != nil {
		return CatalogHit{}, err
	}
	return item, nil
}

func (a *App) loadCachedTitle(ctx context.Context, id string) (CatalogHit, error) {
	var media, title string
	var providerIDs, episodes, raw []byte
	err := a.db.QueryRow(ctx, `SELECT media,title,provider_ids,episodes,body FROM titles WHERE id=$1`, id).Scan(&media, &title, &providerIDs, &episodes, &raw)
	if err != nil {
		return CatalogHit{}, fmt.Errorf("load title: %w", err)
	}
	item, err := decodeCatalogHit(id, media, title, providerIDs, episodes, raw)
	if err != nil {
		return CatalogHit{}, fmt.Errorf("decode title: %w", err)
	}
	return item, nil
}

func decodeCatalogHit(id, media, title string, providerIDs, episodes, raw []byte) (CatalogHit, error) {
	var item CatalogHit
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &item); err != nil {
			return CatalogHit{}, err
		}
	}
	if item.ID == "" {
		item.ID = id
	}
	if item.Media == "" {
		item.Media = media
	}
	if item.Title == "" {
		item.Title = title
	}
	if len(item.ProviderIDs) == 0 {
		_ = json.Unmarshal(providerIDs, &item.ProviderIDs)
	}
	if item.ProviderIDs == nil {
		item.ProviderIDs = map[string]string{}
	}
	if len(item.Episodes) == 0 {
		_ = json.Unmarshal(episodes, &item.Episodes)
	}
	if item.Episodes == nil {
		item.Episodes = []Episode{}
	}
	return item, nil
}

func (a *App) cacheTitle(ctx context.Context, item CatalogHit) error {
	return a.writeCatalogTitle(ctx, item, false)
}

func (a *App) cacheSearchTitle(ctx context.Context, item CatalogHit) error {
	if item.ID == "" || item.Title == "" || (item.Media != "movie" && item.Media != "show" && item.Media != "game") {
		return badRequest("invalid-catalog-item")
	}
	if a.db == nil {
		return problem(503, "database-unavailable")
	}
	// Search and browse summaries lack detail fields. Only title reads refresh cached details.
	return a.writeCatalogTitle(ctx, item, true)
}

func (a *App) writeCatalogTitle(ctx context.Context, item CatalogHit, preserveExisting bool) error {
	if a.db == nil {
		return problem(503, "database-unavailable")
	}
	if item.ID == "" || item.Title == "" || (item.Media != "movie" && item.Media != "show" && item.Media != "game") {
		return badRequest("invalid-catalog-item")
	}
	// Partial episode lists are useful for the current response, but must never
	// become the canonical title cache: they could make a later completion check
	// believe that missing seasons do not exist.
	if item.EpisodesPartial {
		return nil
	}
	if item.ProviderIDs == nil {
		item.ProviderIDs = map[string]string{}
	}
	if item.Episodes == nil {
		item.Episodes = []Episode{}
	}
	body, err := json.Marshal(item)
	if err != nil {
		return fmt.Errorf("encode title: %w", err)
	}
	providerIDs, err := json.Marshal(item.ProviderIDs)
	if err != nil {
		return fmt.Errorf("encode provider IDs: %w", err)
	}
	episodes, err := json.Marshal(item.Episodes)
	if err != nil {
		return fmt.Errorf("encode episodes: %w", err)
	}
	query := `
		INSERT INTO titles(id,media,title,provider_ids,episodes,body,updated_at)
		VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,now())
		ON CONFLICT(id) DO UPDATE SET media=EXCLUDED.media,title=EXCLUDED.title,
		provider_ids=EXCLUDED.provider_ids,
		episodes=EXCLUDED.episodes,
		body=EXCLUDED.body,
		updated_at=now()`
	if preserveExisting {
		query = `
			INSERT INTO titles(id,media,title,provider_ids,episodes,body,updated_at)
			VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,now())
			ON CONFLICT(id) DO NOTHING`
	}
	args := []any{item.ID, item.Media, item.Title, jsonText(providerIDs), jsonText(episodes), jsonText(body)}
	_, err = a.db.Exec(ctx, query, args...)
	if err != nil {
		return fmt.Errorf("cache catalog title: %w", err)
	}
	return nil
}

func (a *App) searchCatalog(ctx context.Context, query url.Values) ([]CatalogHit, error) {
	media := query.Get("media")
	if media != "" && media != "movie" && media != "show" && media != "game" {
		return nil, badRequest("invalid-media")
	}
	return a.SearchCatalog(ctx, query.Get("text"), media, query.Get("region"))
}

type browsePage struct {
	Hits    []CatalogHit `json:"hits"`
	Page    int          `json:"page"`
	HasMore bool         `json:"hasMore"`
}

func (a *App) browseCatalog(ctx context.Context, values url.Values) (browsePage, error) {
	q, err := catalog.ParseBrowse(values)
	if err != nil {
		return browsePage{}, catalogProblem(err)
	}
	if a.cfg.CatalogBrowse == nil {
		return a.browseCachedCatalog(ctx, q)
	}
	items, more, err := a.cfg.CatalogBrowse(ctx, q)
	if errors.Is(err, catalog.ErrProviderUnconfigured) {
		return a.browseCachedCatalog(ctx, q)
	}
	if err != nil {
		return browsePage{}, catalogProblem(err)
	}
	if items == nil {
		items = []CatalogHit{}
	}
	page := browsePage{Page: q.Page, HasMore: more, Hits: items}
	for _, item := range page.Hits {
		if err := a.cacheSearchTitle(ctx, item); err != nil {
			return browsePage{}, err
		}
	}
	return page, nil
}

func (a *App) browseCachedCatalog(ctx context.Context, q catalog.BrowseQuery) (browsePage, error) {
	if a.db == nil {
		return browsePage{}, problem(503, "catalog-unavailable")
	}
	// Network IDs are only available from TMDB discover.
	if q.Network > 0 {
		return browsePage{}, catalogProblem(catalog.ErrProviderUnconfigured)
	}
	order := map[string]string{
		"popular": "(body->>'popularity')::float8 DESC NULLS LAST",
		"rating":  "(body->>'rating')::float8 DESC NULLS LAST",
		"newest":  "(body->>'year')::integer DESC NULLS LAST",
		"oldest":  "(body->>'year')::integer ASC NULLS LAST",
		"title":   "lower(title)",
	}[q.Sort]
	rows, err := a.db.Query(ctx, `
 SELECT id,media,title,provider_ids,episodes,body FROM titles
 WHERE media=$1
 AND ($2::int=0 OR (body->>'year')::int >= $2)
 AND ($3::int=0 OR (body->>'year')::int <= $3)
 AND ($4::float8=0 OR (body->>'rating')::float8 >= $4)
 AND ($5::text='' OR body->>'originalLanguage'=$5)
 AND ($6::bool OR body->'genres' ?| $7::text[])
 AND ($8::bool OR body->'platforms' ?| $9::text[] OR body->>'platform'=ANY($9::text[]))
 AND ($12::int=0 OR (body->>'runtimeMinutes')::int >= $12)
 AND ($13::int=0 OR (body->>'runtimeMinutes')::int <= $13)
 AND ($14::text='' OR EXISTS (SELECT 1 FROM jsonb_array_elements(body->'cast') c WHERE lower(c->>'name')=lower($14)))
 AND ($15::text='' OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(body->'directors') d WHERE lower(d)=lower($15)))
 AND ($16::text='' OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(body->'creators') c WHERE lower(c)=lower($16)))
 AND CASE $17::text
 WHEN 'ongoing' THEN body->>'status' IN ('Returning Series','In Production')
 WHEN 'finished' THEN body->>'status' IN ('Ended','Canceled') OR body->>'ended'='true'
 WHEN 'released' THEN COALESCE(body->>'releaseDate' <= to_char(current_date,'YYYY-MM-DD'), (body->>'year')::int < extract(year from current_date))
 WHEN 'upcoming' THEN COALESCE(body->>'releaseDate' > to_char(current_date,'YYYY-MM-DD'), (body->>'year')::int > extract(year from current_date))
 ELSE true END
 ORDER BY `+order+`,title,id LIMIT $10 OFFSET $11`, q.Media, q.YearFrom, q.YearTo, q.MinRating, q.Language, len(q.Genres) == 0, q.GenreNames(), len(q.Platforms) == 0, q.PlatformNames(), catalog.BrowsePageSize+1, (q.Page-1)*catalog.BrowsePageSize, q.RuntimeMin, q.RuntimeMax, q.Actor, q.Director, q.Creator, q.Status)
	if err != nil {
		return browsePage{}, fmt.Errorf("browse cached catalog: %w", err)
	}
	hits, err := readCatalogRows(rows)
	if err != nil {
		return browsePage{}, err
	}
	more := len(hits) > catalog.BrowsePageSize
	if more {
		hits = hits[:catalog.BrowsePageSize]
	}
	return browsePage{Page: q.Page, Hits: hits, HasMore: more && q.Page < catalog.MaxBrowsePage}, nil
}
