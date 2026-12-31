package main

import (
	"context"
	"crypto/tls"
	"errors"
	"net"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

// Allow a suspended Neon compute to wake up. Do not retry rejected credentials.
func waitForDatabase(ctx context.Context, ping func(context.Context) error) error {
	for attempt := 0; ; attempt++ {
		probe, cancel := context.WithTimeout(ctx, 10*time.Second)
		err := ping(probe)
		cancel()
		if err == nil || attempt >= 2 || ctx.Err() != nil {
			return err
		}
		var pg *pgconn.PgError
		if errors.As(err, &pg) && pg.Code != "57P03" && pg.Code != "53300" {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Duration(1<<attempt) * time.Second):
		}
	}
}

// A driver error can contain credentials and connection parameters.
func databaseHint(err error) string {
	var pg *pgconn.PgError
	var dns *net.DNSError
	var cert *tls.CertificateVerificationError
	var network net.Error
	switch {
	case errors.As(err, &pg):
		switch pg.Code {
		case "28P01", "28000":
			return "PostgreSQL rejected authentication. Check the Neon role, password and network access rules"
		case "3D000":
			return "database does not exist on this branch. Check the database name"
		case "53300":
			return "database connection limit reached"
		case "57P03":
			return "database is starting or unavailable"
		case "42704", "22023", "08P01":
			return "PostgreSQL rejected a connection option. Check the URI parameters"
		}
		return "PostgreSQL rejected the connection. Check the Neon endpoint and access rules"
	case errors.As(err, &cert):
		return "TLS certificate verification failed. Check the Neon hostname"
	case errors.As(err, &dns):
		return "database hostname lookup failed. Copy the hostname from Neon Connect"
	case errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &network) && network.Timeout()):
		return "database connection timed out. Check Neon compute status and allowed IP addresses"
	default:
		return "database connection failed. Check the Neon connection string, TLS and network access"
	}
}
