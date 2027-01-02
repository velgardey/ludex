package core

import (
	"context"
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestDiscoveryIncludesViewerStatusWithOneConnection(t *testing.T) {
	pool := testDatabaseWithMaxConnections(t, 1)
	app := New(pool, Config{})
	for _, query := range []string{
		`INSERT INTO users(id,display_name,email)
		 SELECT gen_random_uuid(), 'Name' || lpad(n::text, 2, '0'), n::text || '@example.test'
		 FROM generate_series(0,53) n`,
		`INSERT INTO blocks(blocker_id,blocked_id)
		 SELECT a.id,b.id FROM users a, users b WHERE (a.display_name,b.display_name) IN (('Name00','Name01'),('Name02','Name00'))`,
		`INSERT INTO follows(follower_id,target_id)
		 SELECT a.id,b.id FROM users a, users b WHERE (a.display_name,b.display_name) IN (('Name00','Name03'),('Name03','Name04'),('Name04','Name03'))`,
		`INSERT INTO friendships(user_low,user_high,requested_by,status)
		 SELECT least(a.id,b.id),greatest(a.id,b.id),b.id,'pending' FROM users a, users b
		 WHERE a.display_name='Name00' AND b.display_name='Name03'`,
	} {
		if _, err := pool.Exec(t.Context(), query); err != nil {
			t.Fatal(err)
		}
	}
	var viewer Principal
	if err := pool.QueryRow(t.Context(), "SELECT id::text FROM users WHERE display_name='Name00'").Scan(&viewer.UserID); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), 3*time.Second)
	defer cancel()
	users, err := app.discoverUsers(ctx, viewer, "name")
	if err != nil || len(users) != 50 || users[0].DisplayName != "Name03" || users[49].DisplayName != "Name52" {
		t.Fatalf("discovered %d users after filtering: %v", len(users), err)
	}
	// Profile links must resolve even when the member is outside the first page.
	for _, name := range []string{"Name01", "Name02", "Name53"} {
		var id string
		if err := pool.QueryRow(ctx, "SELECT id::text FROM users WHERE display_name=$1", name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		matches, err := app.discoverUsers(ctx, viewer, id)
		if err != nil || (name == "Name53" && (len(matches) != 1 || matches[0].ID != id)) || (name != "Name53" && len(matches) != 0) {
			t.Fatalf("profile lookup for %s returned %d matches: %v", name, len(matches), err)
		}
	}
	for _, user := range users[:3] {
		want, err := app.socialStatus(ctx, viewer, user.ID)
		if err != nil || !reflect.DeepEqual(user.ViewerStatus, want) {
			t.Errorf("%s status = %#v, want %#v (%v)", user.DisplayName, user.ViewerStatus, want, err)
		}
	}
	data, err := json.Marshal(users)
	if err != nil || strings.Contains(string(data), `"email"`) || !strings.Contains(string(data), `"viewerStatus"`) {
		t.Fatalf("unexpected discovery JSON: %v", err)
	}
}
