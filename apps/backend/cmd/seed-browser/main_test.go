package main

import "testing"

func TestBrowserConfig(t *testing.T) {
	for _, raw := range []string{
		"postgres://localhost/ludex_browser",
		"postgresql://127.0.0.1:55432/ludex_browser?sslmode=disable",
		"postgresql://[::1]/ludex_browser",
		"postgresql:///ludex_browser?host=/tmp/pg&port=55432&sslmode=disable",
	} {
		if _, err := browserConfig(raw); err != nil {
			t.Errorf("rejected %q: %v", raw, err)
		}
	}
	for _, raw := range []string{
		"",
		"postgres:///ludex_browser",
		"postgres://localhost/ludex",
		"postgres://localhost/ludex_browser?dbname=ludex",
		"postgres://example.com/ludex_browser",
		"postgres://localhost/ludex_browser?host=example.com",
		"postgres:///ludex_browser?host=localhost,example.com",
		"postgres:///ludex_browser?host=./pg",
	} {
		if _, err := browserConfig(raw); err == nil {
			t.Errorf("accepted %q", raw)
		}
	}
}
