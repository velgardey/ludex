// Command seed-browser imports the local TypeScript sample catalog from stdin.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := browserConfig(os.Getenv("LUDEX_BROWSER_DATABASE_URL"))
	if err != nil {
		return err
	}
	data, err := io.ReadAll(os.Stdin)
	if err != nil {
		return err
	}
	var titles []json.RawMessage
	if json.Unmarshal(data, &titles) != nil || len(titles) == 0 {
		return errors.New("expected a nonempty JSON catalog array on stdin")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	conn, err := pgx.ConnectConfig(ctx, cfg)
	if err != nil {
		return errors.New("could not connect to local ludex_browser")
	}
	defer conn.Close(ctx)
	result, err := conn.Exec(ctx, `
		INSERT INTO titles (id, media, title, provider_ids, episodes, body)
		SELECT t->>'id', t->>'media', t->>'title', t->'providerIds',
		       COALESCE(t->'episodes', '[]'::jsonb), t - 'artwork' - 'backdrop'
		FROM jsonb_array_elements($1::jsonb) AS sample(t)
		ON CONFLICT DO NOTHING`, data)
	if err != nil {
		return err
	}
	fmt.Printf("Inserted %d of %d sample titles\n", result.RowsAffected(), len(titles))
	return nil
}

func browserConfig(raw string) (*pgx.ConnConfig, error) {
	invalid := errors.New("set LUDEX_BROWSER_DATABASE_URL to a local PostgreSQL URL for ludex_browser")
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "postgresql" && u.Scheme != "postgres") ||
		u.Path != "/ludex_browser" || (u.Hostname() == "" && u.Query().Get("host") == "") {
		return nil, invalid
	}
	// Check the effective target too. Query parameters can override the URL,
	// and pgx may try additional hosts if the initial connection fails.
	cfg, err := pgx.ParseConfig(raw)
	if err != nil || cfg.Database != "ludex_browser" || !local(cfg.Host) {
		return nil, invalid
	}
	for _, fallback := range cfg.Fallbacks {
		if !local(fallback.Host) {
			return nil, invalid
		}
	}
	return cfg, nil
}

func local(host string) bool {
	return host == "localhost" || host == "127.0.0.1" || host == "::1" || strings.HasPrefix(host, "/")
}
