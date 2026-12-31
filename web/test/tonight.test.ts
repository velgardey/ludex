import { describe, expect, it } from "vitest";
import { tonightPicks } from "../tonight";
import type { CatalogHit, LibraryItem } from "@ludex/client";

const title = (id: string, runtimeMinutes?: number) =>
  ({
    id,
    title: id,
    media: "movie",
    providerIds: {},
    runtimeMinutes,
  }) as CatalogHit;
const item = (titleId: string, state: LibraryItem["state"], archived = false) =>
  ({
    titleId,
    state,
    archived,
  }) as LibraryItem;

describe("tonightPicks", () => {
  it("uses only saved runtimes and planned, active library entries", () => {
    const catalog = [
      title("short", 28),
      title("long", 95),
      title("missing"),
      title("done", 20),
    ];
    const items = [
      item("short", "planned"),
      item("long", "planned"),
      item("missing", "planned"),
      item("done", "completed"),
    ];
    expect(
      tonightPicks(catalog, items, 30).map(({ title: t, minutes }) => [
        t.id,
        minutes,
      ]),
    ).toEqual([["short", 28]]);
    expect(tonightPicks(catalog, items, 0).map(({ title: t }) => t.id)).toEqual(
      ["short", "long"],
    );
  });

  it("omits archived titles", () => {
    expect(
      tonightPicks([title("old", 20)], [item("old", "planned", true)], 60),
    ).toEqual([]);
  });
});
