package main

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Check every pgx fallback too: the default sslmode=prefer allows plaintext.
func validateProduction(command string, pool *pgxpool.Config) error {
	checkHost := func(host string, tls bool) error {
		if tls || strings.HasPrefix(host, "/") || host == "localhost" || net.ParseIP(host).IsLoopback() {
			return nil
		}
		return fmt.Errorf("production requires TLS for remote PostgreSQL connections; use sslmode=verify-full")
	}
	c := pool.ConnConfig
	if err := checkHost(c.Host, c.TLSConfig != nil); err != nil {
		return err
	}
	for _, f := range c.Fallbacks {
		if err := checkHost(f.Host, f.TLSConfig != nil); err != nil {
			return err
		}
	}
	if command != "serve" {
		return nil
	}
	for _, key := range []string{"GOOGLE_WEB_CLIENT_ID", "GOOGLE_WEB_CLIENT_SECRET"} {
		if strings.TrimSpace(os.Getenv(key)) == "" {
			return fmt.Errorf("%s is required for production sign-in", key)
		}
	}
	callback := os.Getenv("GOOGLE_REDIRECT_URI")
	if !strings.HasSuffix(callback, "/api/auth/google/callback") || !httpsOrigin(strings.TrimSuffix(callback, "/api/auth/google/callback")) {
		return fmt.Errorf("GOOGLE_REDIRECT_URI must be the HTTPS /api/auth/google/callback URL")
	}
	web := strings.TrimSuffix(os.Getenv("LUDEX_WEB_ORIGIN"), "/")
	if !httpsOrigin(web) {
		return fmt.Errorf("LUDEX_WEB_ORIGIN must be an HTTPS origin")
	}
	found := false
	for _, origin := range strings.Split(os.Getenv("LUDEX_CORS_ORIGINS"), ",") {
		origin = strings.TrimSuffix(strings.TrimSpace(origin), "/")
		if !httpsOrigin(origin) {
			return fmt.Errorf("LUDEX_CORS_ORIGINS must contain only HTTPS origins")
		}
		found = found || origin == web
	}
	if !found {
		return fmt.Errorf("LUDEX_CORS_ORIGINS must include LUDEX_WEB_ORIGIN")
	}
	return nil
}

func httpsOrigin(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.Hostname() != "" && !strings.Contains(u.Host, "*") && raw == "https://"+u.Host
}
