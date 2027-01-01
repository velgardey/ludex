import { useEffect, useState } from "react";
import type { CatalogHit } from "@ludex/domain";
import { useLudex } from "../../state";

// Shared shelves can contain titles outside the viewer's personal library.
// Fetch only visible IDs, with at most four lookups in flight.
export function useSharedTitles(ids: string[]) {
  const { client, catalog } = useLudex();
  const [extra, setExtra] = useState<CatalogHit[]>([]);
  const titles = new Map([...extra, ...catalog].map((t) => [t.id, t]));
  const missing = JSON.stringify(
    [...new Set(ids)].filter((id) => id !== "hidden" && !titles.has(id)),
  );
  useEffect(() => {
    let active = true;
    const pending: string[] = JSON.parse(missing);
    async function load() {
      const fetched: CatalogHit[] = [];
      while (active && pending.length) {
        const results = await Promise.allSettled(
          pending.splice(0, 4).map((id) => client.getTitle(id)),
        );
        for (const result of results)
          if (result.status === "fulfilled") fetched.push(result.value);
      }
      if (active && fetched.length) setExtra((rows) => [...rows, ...fetched]);
    }
    void load();
    return () => {
      active = false;
    };
  }, [client, missing]);
  return titles;
}
