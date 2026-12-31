import type { CatalogHit } from "@ludex/client";

export type Reminder = {
  id: string;
  title: string;
  media: CatalogHit["media"];
  country: string;
  known: string[];
  added: string[];
  checked: number;
};

export function services(title: CatalogHit, country: string) {
  const offer = title.watchProviders?.[country];
  return [...new Set([...(offer?.stream ?? []), ...(offer?.free ?? [])])];
}

export function checkListing(
  row: Reminder,
  title: CatalogHit,
  now: number,
): Reminder {
  // A partial provider response must not erase the last known offers.
  if (title.id !== row.id || !title.watchProviders?.[row.country]) return row;
  const known = services(title, row.country);
  const added = known.filter(
    (name) => !row.known.includes(name) || row.added.includes(name),
  );
  return { ...row, checked: now, known, added };
}
