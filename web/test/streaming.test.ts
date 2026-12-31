import { describe, expect, it } from "vitest";
import { checkListing, services, type Reminder } from "../streaming";
import type { CatalogHit } from "@ludex/client";

const row: Reminder = {
  id: "a",
  title: "Test",
  media: "movie",
  country: "US",
  known: ["Mubi"],
  added: [],
  checked: 1,
};
const title: CatalogHit = {
  id: "a",
  title: "Test",
  media: "movie",
  providerIds: {},
  watchProviders: {
    US: {
      url: "",
      stream: ["Mubi", "Max"],
      free: ["Max", "Tubi"],
      rent: ["Store"],
    },
    DE: { url: "", stream: ["Other"] },
  },
};
describe("streaming reminders", () => {
  it("reports only new regional subscriptions and free services once", () => {
    expect(services(title, "US")).toEqual(["Mubi", "Max", "Tubi"]);
    const next = checkListing(row, title, 2);
    expect(next.added).toEqual(["Max", "Tubi"]);
    expect(checkListing(next, title, 3).added).toEqual(next.added);
    expect(checkListing({ ...next, added: [] }, title, 4).added).toEqual([]);
  });
  it("retains known listings when provider data is incomplete or unrelated", () => {
    expect(checkListing(row, { ...title, id: "b" }, 2)).toBe(row);
    expect(checkListing(row, { ...title, watchProviders: {} }, 2)).toBe(row);
  });
});
