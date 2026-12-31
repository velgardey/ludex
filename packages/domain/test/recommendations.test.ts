import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyLibrary,
  recommendBacklog,
  type CatalogHit,
  type LibraryItem,
} from "../src/index.ts";

function title(id: string, ...genres: string[]): CatalogHit {
  return { id, title: id, genres, media: "movie", providerIds: {} };
}

function rated(id: string, rating: number): LibraryItem {
  return { ...emptyLibrary(id), state: "completed", rating };
}

test("cold start keeps library order and excludes unavailable or ineligible titles", () => {
  const library = [
    emptyLibrary("z"),
    emptyLibrary("missing"),
    { ...rated("private", 10), archived: true },
    { ...emptyLibrary("archive"), archived: true },
    ...(["active", "paused", "dropped"] as const).map((state) => ({
      ...emptyLibrary(state),
      state,
    })),
    emptyLibrary("a"),
  ];
  const catalog = library.filter((item) => item.titleId !== "missing")
    .map((item) => title(item.titleId));
  const { trainingCount, picks } = recommendBacklog(library, catalog);
  assert.equal(trainingCount, 0);
  assert.deepEqual(picks.map((pick) => pick.title.id), ["z", "a"]);
  assert.ok(picks.every((pick) => pick.score === 0 && pick.reason === "In your backlog"));
  assert.deepEqual(recommendBacklog([], catalog).picks, []);
});

test("learned genre preferences transfer across media and reverse with new ratings", () => {
  const catalog = [
    title("first", "Drama"),
    title("second", "Comedy"),
    { ...title("play", " drama ", "DRAMA"), media: "game" as const },
    title("watch", "Comedy"),
  ];
  function rank(a: number, b: number) {
    return recommendBacklog(
      [rated("first", a), rated("second", b), emptyLibrary("watch"), emptyLibrary("play")],
      catalog,
    );
  }
  const { picks, trainingCount } = rank(10, 1);
  assert.equal(trainingCount, 2);
  assert.equal(picks[0].title.id, "play");
  assert.match(picks[0].reason, /drama/i);
  assert.ok(picks[0].score > 0 && picks[1].score < 0);
  assert.equal(rank(1, 10).picks[0].title.id, "watch");
  assert.deepEqual(rank(10, 1).picks, picks);
});

test("completion gives a weaker signal than liking, low ratings override completion", () => {
  const catalog = [title("seen"), title("next")];
  function score(patch: Partial<LibraryItem>) {
    const { picks } = recommendBacklog(
      [{ ...emptyLibrary("seen"), state: "completed", ...patch }, emptyLibrary("next")],
      catalog,
    );
    assert.deepEqual(picks.map((pick) => pick.title.id), ["next"]);
    return picks[0].score;
  }
  const completion = score({ state: "completed" });
  assert.ok(completion > 0 && completion < score({ liked: true }));
  assert.ok(score({ state: "completed", rating: 1 }) < 0);
  assert.ok(score({ state: "completed", rating: 1.5 }) < 0);
});

test("held-out pair accuracy improves on library order for contrasting synthetic tastes", () => {
  const catalog = [
    title("a", "Mystery"), title("b", "Comedy"),
    title("c", "Mystery", "Drama"), title("d", "Comedy", "Drama"),
  ];
  let correct = 0;
  let baseline = 0;
  for (const prefersMystery of [true, false]) {
    const expected = prefersMystery ? "c" : "d";
    const heldOut = [emptyLibrary("c"), emptyLibrary("d")];
    const { picks } = recommendBacklog([
      rated("a", prefersMystery ? 9 : 2),
      rated("b", prefersMystery ? 2 : 9),
      ...heldOut,
    ], catalog);
    if (picks[0].title.id === expected) correct++;
    if (heldOut[0].titleId === expected) baseline++;
  }
  assert.equal(correct, 2);
  assert.equal(baseline, 1);
});

test("discovery excludes every existing library title and scores unseen options", () => {
  const catalog = [title("seen","Drama"),title("saved","Drama")];
  const library = [rated("seen",10), {...emptyLibrary("saved"),liked:true}];
  const options = [...catalog, title("other","Comedy"),title("match","Drama"),title("match","Drama")];
  assert.deepEqual(recommendBacklog(library,catalog,options).picks.map(p=>p.title.id),["match","other"]);
  assert.deepEqual(recommendBacklog(library,catalog).picks.map(p=>p.title.id),["saved"]);
});
