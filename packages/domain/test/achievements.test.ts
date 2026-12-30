import test from "node:test";
import assert from "node:assert/strict";
import { emptyLibrary, readAchievement, recordAchievement, reduceProgress } from "../src/index.ts";

const game = { id: "hades", title: "Hades", media: "game" as const, providerIds: {} };

test("private game unlocks round-trip with punctuation and preserve story progress", () => {
  const item = { ...emptyLibrary(game.id), state: "completed" as const, version: 4 };
  const command = recordAchievement(game, item, "  Escape:   First try ", "casual", "event");
  assert.equal(command.baseVersion, 4);
  assert.deepEqual(command.audience, { kind: "private" });
  const after = reduceProgress(item, command.change);
  assert.deepEqual(after, { ...item, achievementIds: ["manual:Escape: First try:casual"] });
  assert.deepEqual(readAchievement(after.achievementIds[0]), {
    name: "Escape: First try", mode: "casual", manual: true,
  });
  assert.throws(() => recordAchievement(game, after, "Escape: FIRST TRY", "casual", "new"), /Already/);
  const hardcore = recordAchievement(game, after, "Escape: First try", "hardcore", "other");
  assert.equal(reduceProgress(after, hardcore.change).achievementIds.length, 2);
});

test("existing external IDs are distinct from manual names and invalid submissions are blocked", () => {
  assert.deepEqual(readAchievement("42:abc:hardcore"), { name: "42:abc", mode: "hardcore", manual: false });
  for (const name of ["   ", "x".repeat(121)])
    assert.throws(() => recordAchievement(game, undefined, name, "casual", "event"), /name/);
  assert.throws(() => recordAchievement({ ...game, media: "movie" }, undefined, "x", "casual", "event"));
  assert.throws(() => recordAchievement(game, emptyLibrary("other"), "x", "casual", "event"));
});
