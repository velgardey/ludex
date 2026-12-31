import { expect, test } from "vitest";
import { makeLog, nextUnwatched } from "../commands";
test("TV log selects the first missing episode, never the max seen", () => {
  const title = {
    id: "show",
    media: "show" as const,
    title: "Show",
    providerIds: {},
    episodes: [
      { id: "e1", order: 1, releasedAt: "2025-01-01" },
      { id: "e2", order: 2, releasedAt: "2025-01-02" },
      { id: "e3", order: 3, releasedAt: "2025-01-03" },
    ],
  };
  expect(nextUnwatched(title, ["e1", "e3"], [])).toBe("e2");
  const command = makeLog(title, undefined, {
    note: "Quiet night",
    audience: "private",
  });
  expect(command.audience).toEqual({ kind: "private" });
  expect(command.change.kind).toBe("episode-watched");
  expect(command.rating).toBeUndefined();
});
test("game session records minutes without inventing story completion", () => {
  const command = makeLog(
    { id: "game", media: "game", title: "Game", providerIds: {} },
    undefined,
    { minutes: 45, audience: "public" },
  );
  expect(command.change).toMatchObject({ kind: "game-session", minutes: 45 });
});

test("backdated story completion includes the final session in one command", () => {
  const command = makeLog(
    { id: "game", media: "game", title: "Game", providerIds: {} },
    undefined,
    { minutes: 37, complete: true, day: "2025-01-10", audience: "private" },
  );
  expect(command.change).toMatchObject({ kind: "story-completed", minutes: 37 });
  expect(command.occurredAt).toEqual({ precision: "day", day: "2025-01-10" });
});

test("a show log uses the selected run even when it is not first", () => {
  const title = { id: "show", media: "show" as const, title: "Show", providerIds: {}, episodes: [
    { id: "e1", order: 1, releasedAt: "2025-01-01" },
    { id: "e2", order: 2, releasedAt: "2025-01-02" },
  ] };
  const item = {
    titleId: "show", version: 4, state: "active" as const,
    runs: [
      { id: "older", watchedEpisodeIds: ["e1", "e2"], skippedEpisodeIds: [], movieViewed: false, storyCompleted: false, minutes: 0, milestoneIds: [], sessionActive: false },
      { id: "current", watchedEpisodeIds: ["e1"], skippedEpisodeIds: [], movieViewed: false, storyCompleted: false, minutes: 0, milestoneIds: [], sessionActive: false },
    ], achievementIds: [],
  };
  const command = makeLog(title, item, { audience: "private", runId: "current" });
  expect(command.change).toMatchObject({ kind: "episode-watched", runId: "current", episodeId: "e2" });
});

test("a game log creates the requested new run rather than choosing array position", () => {
  const item = {
    titleId: "game", version: 3, state: "active" as const,
    runs: ["first", "last"].map(id => ({ id, watchedEpisodeIds: [], skippedEpisodeIds: [], movieViewed: false, storyCompleted: false, minutes: 0, milestoneIds: [], sessionActive: false })),
    achievementIds: [],
  };
  const command = makeLog({ id: "game", media: "game", title: "Game", providerIds: {} }, item, { audience: "private", minutes: 30 });
  if (command.change.kind !== "game-session") throw new Error("Expected game session.");
  expect(command.change).toMatchObject({ kind: "game-session", minutes: 30 });
  expect(["first", "last"]).not.toContain(command.change.runId);
});

test("each movie rewatch gets a new run", () => {
  const title = { id: "film", media: "movie" as const, title: "Film", providerIds: {} };
  const item = {
    titleId: "film", version: 2, state: "completed" as const,
    runs: [{ id: "first-view", watchedEpisodeIds: [], skippedEpisodeIds: [], movieViewed: true, storyCompleted: false, minutes: 0, milestoneIds: [], sessionActive: false }],
    achievementIds: [],
  };
  const first = makeLog(title, item, { audience: "private" });
  const second = makeLog(title, item, { audience: "private" });
  if (first.change.kind !== "movie-viewed" || second.change.kind !== "movie-viewed") throw new Error("Expected movie-viewed commands.");
  expect(first.change.runId).not.toBe("first-view");
  expect(second.change.runId).not.toBe(first.change.runId);
});
