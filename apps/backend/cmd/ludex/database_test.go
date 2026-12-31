package main

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
	"ludex/backend/internal/platform"
)

func TestNeonOptions(t *testing.T) {
	for _, host := range []string{"ep-unit", "ep-unit-pooler"} {
		cfg, err := platform.PoolConfig("postgresql://user:pass@"+host+".us-east-2.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require", 4)
		if err != nil {
			t.Fatal(err)
		}
		c := cfg.ConnConfig
		if c.ChannelBinding != "require" || c.TLSConfig == nil || c.TLSConfig.InsecureSkipVerify || c.RuntimeParams["channel_binding"] != "" {
			t.Fatal("Neon TLS or channel binding misconfigured")
		}
	}
}
func TestDatabaseStartup(t *testing.T) {
	calls := 0
	err := waitForDatabase(t.Context(), func(context.Context) error {
		calls++
		return fmt.Errorf("SECRET: %w", &pgconn.PgError{Code: "28P01", Message: "SECRET"})
	})
	if calls != 1 || !strings.Contains(databaseHint(err), "authentication") || strings.Contains(databaseHint(err), "SECRET") {
		t.Fatal("unsafe or non-specific startup diagnosis")
	}
	calls = 0
	err = waitForDatabase(t.Context(), func(context.Context) error {
		calls++
		if calls == 1 {
			return errors.New("waking up")
		}
		return nil
	})
	if err != nil || calls != 2 {
		t.Fatal("did not recover after wake")
	}
}
