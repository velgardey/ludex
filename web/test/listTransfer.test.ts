import { describe, expect, it } from "vitest";
import { listProviderIds, parseList, matchListRow } from "../listTransfer";
import type { CatalogHit } from "@ludex/domain";

const catalog: CatalogHit[] = [
  {
    id: "new",
    title: "Dune",
    year: 2021,
    media: "movie",
    providerIds: { "tmdb:movie": "438631", imdb: "tt1160419" },
  },
  { id: "old", title: "Dune", year: 1984, media: "movie", providerIds: {} },
  { id: "show", title: "Dune", year: 2000, media: "show", providerIds: {} },
];

describe("List transfer", () => {
  it("preserves current provider IDs and rejects conflicting identity", () => {
    const film = { ...catalog[0], providerIds: { tmdb: "438631" } };
    const show = { ...catalog[2], providerIds: { tmdb: "438631" } };
    const game = { ...catalog[1], media: "game" as const, providerIds: { igdb: "42" } };
    const hits = [film, show, game];
    const rows = parseList(JSON.stringify(hits.map(hit => ({
      title: "Translated", type: hit.media, ids: listProviderIds(hit),
    })))).rows;
    expect(rows.map(row => matchListRow(row, hits))).toEqual(["new", "show", "old"]);
    expect(matchListRow({ title: "Dune", media: "movie", year: 2021, tmdb: "999" }, hits)).toBe("");
  });

  it("reads Letterboxd metadata, quoted fields and explicit positions", () => {
    const list = parseList(
      '\uFEFFLetterboxd list export v7\r\nDate,Name,Tags,Description\r\n2026-01-01,"Dune, twice",,"Two\nfilms"\r\n\r\nPosition,Name,Year,URL,Description\r\n2,Dune,1984,,"a ""quote"""\r\n1,Dune,2021,,',
    );
    expect(list.title).toBe("Dune, twice");
    expect(list.description).toBe("Two\nfilms");
    expect(list.rows.map((row) => matchListRow(row, catalog))).toEqual([
      "new",
      "old",
    ]);
  });

  it("uses IMDb constants for alternate titles and rejects conflicting IDs", () => {
    const list = parseList(
      "Position,Const,Title,Title Type,Year\n1,tt1160419,Дюна,Movie,2021\n2,tt9999,Dune,Movie,2021",
      "my-list.csv",
    );
    expect(list.title).toBe("my list");
    expect(list.rows.map((row) => matchListRow(row, catalog))).toEqual([
      "new",
      "",
    ]);
  });

  it("supports Trakt JSON ranks and media-specific identifiers", () => {
    const list = parseList(
      JSON.stringify({
        name: "My list",
        items: [
          { rank: 2, type: "show", show: { title: "Dune" } },
          {
            rank: 1,
            type: "movie",
            movie: { title: "Duna", ids: { tmdb: 438631 } },
          },
        ],
      }),
    );
    expect(list.title).toBe("My list");
    expect(list.rows.map((row) => matchListRow(row, catalog))).toEqual([
      "new",
      "show",
    ]);
  });

  it("preserves file order and leaves ambiguous titles for review", () => {
    expect(
      parseList("Title,Year\nDune,\nDune,1984\nDune,2021").rows.map((row) =>
        matchListRow(row, catalog),
      ),
    ).toEqual(["", "old", "new"]);
  });

  it("rejects unsupported files without silently losing rows", () => {
    for (const input of ["Year\n2021", 'Name\n"Dune', "[]", "[{}]"])
      expect(() => parseList(input)).toThrow();
  });
});
