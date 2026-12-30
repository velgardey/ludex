import test from "node:test";
import assert from "node:assert/strict";
import { genreId, genres, ratingLabel } from "../src/index.ts";

test("detail labels select the right browse filter for each media type", () => {
  for (const media of ["movie", "show", "game"] as const) {
    for (const [label, id] of Object.entries(genres[media])) {
      assert.equal(genreId(media, label), id);
    }
  }
  assert.equal(genreId("movie", "Science Fiction"), 878);
  assert.equal(genreId("show", "Sci-Fi & Fantasy"), 10765);
  assert.equal(genreId("game", "Role-playing (RPG)"), 12);
  assert.equal(genreId("game", "Hack and slash/Beat 'em up"), 25);
  assert.equal(genreId("movie", "Shooter"), undefined);
});

test("provider ratings use their original scale", () => {
  assert.equal(ratingLabel("IMDb", 8.8), "8.8/10");
  assert.equal(ratingLabel("Rotten Tomatoes", 8.1), "81%");
  assert.equal(ratingLabel("Metacritic", 6.7), "67/100");
});
