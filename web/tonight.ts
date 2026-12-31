import type { CatalogHit, LibraryItem } from "@ludex/client";

/** Return planned titles whose catalog supplied runtime fits the user's time. */
export function tonightPicks(
  catalog: CatalogHit[],
  items: LibraryItem[],
  limitMinutes: number,
): Array<{ title: CatalogHit; minutes: number }> {
  const planned = new Set(
    items
      .filter((item) => !item.archived && item.state === "planned")
      .map((item) => item.titleId),
  );
  return catalog.flatMap((title) => {
    const minutes = title.runtimeMinutes;
    return planned.has(title.id) &&
      Number.isFinite(minutes) &&
      (minutes ?? 0) > 0 &&
      (limitMinutes === 0 || (minutes ?? Infinity) <= limitMinutes)
      ? [{ title, minutes: minutes! }]
      : [];
  });
}
