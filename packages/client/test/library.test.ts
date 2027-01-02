import test from "node:test";
import assert from "node:assert/strict";
import { mergeLibraryCards, type CatalogHit, type LibraryItem } from "../src/index.ts";

test("library refresh preserves full metadata and only fetches legacy entries", async () => {
  const requests: string[] = [];
  const card = (id: string) => ({id, title: id, media: "movie"} as CatalogHit);
  const full = {...card("known"), runtimeMinutes: 94};
  const entries = ["known", "compact", "legacy", "missing"].map((titleId, index) => ({
    ...({titleId} as LibraryItem), card: index < 2 ? card(titleId) : undefined,
  }));
  const { titles, items } = await mergeLibraryCards({
    getTitle: async id => {
      requests.push(id);
      if (id === "missing") throw new Error("offline");
      return card(id);
    },
  }, [full], entries);
  assert.deepEqual(requests, ["legacy", "missing"]);
  assert.deepEqual(titles, [full, card("compact"), card("legacy")]);
  assert.deepEqual(items, entries.map(({titleId}) => ({titleId})));
});
