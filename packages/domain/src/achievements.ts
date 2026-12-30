import type { CatalogHit, LibraryItem, ProgressCommand } from "./types.ts";

export type AchievementMode = "casual" | "hardcore";

// The library wire format is providerGameId:achievementId:mode. Only the
// first and last separators are structural for manually entered names.
export function readAchievement(key: string) {
  const first = key.indexOf(":");
  const last = key.lastIndexOf(":");
  const mode = key.slice(last + 1);
  if (first < 1 || last <= first || (mode !== "casual" && mode !== "hardcore")) {
    return { name: key, mode: undefined, manual: false };
  }
  const manual = key.slice(0, first) === "manual";
  return {
    name: manual ? key.slice(first + 1, last) : key.slice(0, last),
    mode,
    manual,
  };
}

export function recordAchievement(
  game: CatalogHit,
  item: LibraryItem | undefined,
  name: string,
  mode: AchievementMode,
  commandId: string,
): ProgressCommand {
  if (game.media !== "game" || game.id === "hidden" || (item && item.titleId !== game.id))
    throw new Error("Choose a game to record an achievement.");
  const label = name.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!label || label.length > 120)
    throw new Error("Enter an achievement name of 1–120 characters.");
  if (item?.achievementIds.some(key =>
    key.toLowerCase() === `manual:${label.toLowerCase()}:${mode}`
  )) throw new Error("Already recorded in this mode.");
  return {
    commandId,
    titleId: game.id,
    baseVersion: item?.version ?? 0,
    change: {
      kind: "achievement",
      titleId: game.id,
      providerGameId: "manual",
      achievementId: label,
      mode,
    },
    occurredAt: { precision: "instant", iso: new Date().toISOString() },
    audience: { kind: "private" },
    spoiler: { kind: "none" },
  };
}
