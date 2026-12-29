package main

import (
	"testing"

	"ludex/backend/internal/platform"
)

func TestProductionStartup(t *testing.T) {
	check := func(t *testing.T, dsn, command string, valid bool) {
		t.Helper()
		pool, err := platform.PoolConfig(dsn, 4)
		if err != nil {
			t.Fatal(err)
		}
		if err := validateProduction(command, pool); (err == nil) != valid {
			t.Fatalf("valid=%v, got %v", valid, err)
		}
	}
	const remote = "postgres://pool.example.org/db?sslmode="
	check(t, remote+"prefer", "work", false)
	check(t, remote+"disable", "migrate", false)
	check(t, remote+"require", "work", true)
	check(t, "postgres://127.0.0.1/db?sslmode=disable", "work", true)
	t.Setenv("GOOGLE_WEB_CLIENT_ID", "client")
	t.Setenv("GOOGLE_WEB_CLIENT_SECRET", "fixture")
	t.Setenv("GOOGLE_REDIRECT_URI", "https://api.example.org/api/auth/google/callback")
	t.Setenv("LUDEX_WEB_ORIGIN", "https://example.org")
	t.Setenv("LUDEX_CORS_ORIGINS", "https://app.example.org, https://example.org")
	check(t, remote+"verify-full", "serve", true)
	for key, invalid := range map[string]string{
		"GOOGLE_WEB_CLIENT_ID":     "",
		"GOOGLE_WEB_CLIENT_SECRET": " ",
		"GOOGLE_REDIRECT_URI":      "http://localhost/api/auth/google/callback",
		"LUDEX_WEB_ORIGIN":         "https://example.org/path",
		"LUDEX_CORS_ORIGINS":       "https://app.example.org",
	} {
		t.Run(key, func(t *testing.T) {
			t.Setenv(key, invalid)
			check(t, remote+"verify-full", "serve", false)
		})
	}
}
