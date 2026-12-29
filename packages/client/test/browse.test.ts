import test from "node:test";
import assert from "node:assert/strict";
import { LudexClient } from "../src/index.ts";

test("browse sends provider IDs as lists and omits empty filters", async () => {
  const page = { hits: [], page: 2, hasMore: false };
  const client = new LudexClient({
    fetch: async (input) => {
      const url = new URL(String(input));
      assert.equal(url.pathname, "/api/catalog/browse");
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        media: "game", genre: "31,12", sort: "newest", page: "2", yearFrom: "2023",
      });
      return Response.json(page);
    },
  });
  assert.deepEqual(await client.browseCatalog({
    media: "game", genre: [31, 12], platform: [], language: undefined,
    sort: "newest", page: 2, yearFrom: 2023,
  }), page);
});

test("browse encodes credit names and series filters without changing their meaning", async () => {
  const client = new LudexClient({
    fetch: async input => {
      const params = new URL(String(input)).searchParams;
      assert.deepEqual(Object.fromEntries(params), {
        media: "show", actor: "André & Co", creator: "A. B. Smith", network: "49",
        status: "ongoing", runtimeMin: "20", runtimeMax: "60",
      });
      return Response.json({ hits: [], page: 1, hasMore: false });
    },
  });
  await client.browseCatalog({
    media: "show", actor: "André & Co", creator: "A. B. Smith", network: 49,
    status: "ongoing", runtimeMin: 20, runtimeMax: 60,
  });
});
