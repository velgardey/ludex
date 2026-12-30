import test from "node:test";
import assert from "node:assert/strict";
import { LudexClient } from "../src/index.ts";
test("friend ratings use the current session and an encoded title ID", async () => {
  const client = new LudexClient({
    token: "test",
    fetch: async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.pathname, "/api/social/friend-ratings");
      assert.deepEqual([...url.searchParams], [["titleId", "film&x=1"]]);
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test");
      return Response.json([]);
    },
  });
  assert.deepEqual(await client.readFriendRatings("film&x=1"), []);
});
