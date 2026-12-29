import { expect, it } from "vitest";
import { readJournalPanels, readViewerStatuses } from "../refresh";

it("a catalog outage preserves successful library and social panel responses", async () => {
  const panels = await readJournalPanels({
    catalog: async () => {
      throw new Error("catalog unavailable");
    },
    feed: async () => ({ items: [{ id: "activity" }] }),
    library: async () => [{ titleId: "movie" }],
    people: async () => [],
    showcase: async () => ({ shelves: [] }),
  });
  expect(panels.library).toEqual([{ titleId: "movie" }]);
  expect(panels.feed).toEqual({ items: [{ id: "activity" }] });
  expect(panels.catalog).toBeUndefined();
  expect(panels.failures).toEqual(["catalog"]);
});

it("uses the viewer-specific discovery snapshot and only requests missing statuses", async () => {
  const user = { displayName: "Lee", roles: [] };
  const viewerStatus = {
    following: true,
    followers: 2,
    followingCount: 1,
    friendship: null,
  };
  const calls: string[] = [];
  const result = await readViewerStatuses(
    [
      { ...user, id: "batched", viewerStatus },
      { ...user, id: "legacy" },
      { ...user, id: "missing" },
    ],
    {
      async socialStatus(id) {
        calls.push(id);
        if (id === "missing") throw new Error("unavailable");
        return { ...viewerStatus, following: false };
      },
    },
  );
  expect(calls).toEqual(["legacy", "missing"]);
  expect(result).toEqual({
    batched: viewerStatus,
    legacy: { ...viewerStatus, following: false },
  });
});
