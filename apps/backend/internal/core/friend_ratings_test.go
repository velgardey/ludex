package core

import (
	"net/http"
	"strings"
	"testing"
)

func TestFriendRatingsOnlyLatestVisiblePerFriend(t *testing.T) {
	pool := testDatabaseWithMaxConnections(t, 1)
	app := New(pool, Config{Env: "development", InviteCode: "invite"})
	seedTitle(t, pool, "film", "movie")
	alice := signup(t, app, "alice@example.com", "Alice")
	bob := signup(t, app, "bob@example.com", "Bob")
	viewer, author := userID(t, app, alice.Token), userID(t, app, bob.Token)
	const path = "/api/social/friend-ratings?titleId=film"
	if res := callJSON(t, app, http.MethodGet, path, nil, ""); res.Code != 401 {
		t.Fatalf("guest: %v", res.Code)
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(t.Context(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO friendships(user_low,user_high,requested_by,status)VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$1,'pending')`, viewer, author)
	exec(`INSERT INTO activities(id,author_id,title_id,caption,rating,audience_kind,spoiler_kind,spoiler_title_id,occurred_at,kind,retracted) VALUES
 ('a',$1,'film','secret',4,'public','none',null,'{}','review',false),
 ('b',$1,'film','secret',8.5,'friends','none',null,'{}','review',false),
 ('c',$1,'film','secret',9,'public','hidden','film','{}','review',false),
 ('d',$1,'film','secret',6,'private','none',null,'{}','review',false),
 ('e',$1,'film','secret',10,'public','none',null,'{}','review',true)`, author)
	check := func(expected int) {
		t.Helper()
		res := callJSON(t, app, http.MethodGet, path, nil, alice.Token)
		items := libraryValue(t, res)
		if res.Code != 200 || len(items) != expected || strings.Contains(res.Body.String(), "@") || strings.Contains(res.Body.String(), "secret") || expected > 0 && (items[0]["rating"] != 8.5 || items[0]["author"].(map[string]any)["id"] != author) {
			t.Fatalf("ratings = %d %s", res.Code, res.Body)
		}
	}
	check(0)
	exec("UPDATE friendships SET status='accepted'")
	check(1)
	exec("INSERT INTO blocks(blocker_id,blocked_id) VALUES($1,$2)", author, viewer)
	check(0)
}
