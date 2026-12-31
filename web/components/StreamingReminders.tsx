"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { CatalogHit, LudexClient } from "@ludex/client";
import { checkListing, services, type Reminder } from "../streaming";
import s from "./Diary.module.css";

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("ludex-reminders", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("ludex-reminders", update);
  };
}

function decode(raw: string | null): Reminder[] {
  try {
    const data = JSON.parse(raw ?? "[]");
    return Array.isArray(data)
      ? data.filter(
          (r) =>
            r &&
            typeof r.id === "string" &&
            typeof r.title === "string" &&
            typeof r.country === "string" &&
            Array.isArray(r.known) &&
            Array.isArray(r.added),
        )
      : [];
  } catch {
    return [];
  }
}

function useReminders(owner: string) {
  const key = "ludex-streaming:" + owner;
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const rows = useMemo(() => decode(raw), [raw]);
  const [error, setError] = useState(false);
  const update = useMemo(
    () => (change: (rows: Reminder[]) => Reminder[]) => {
      try {
        localStorage.setItem(
          key,
          JSON.stringify(change(decode(localStorage.getItem(key)))),
        );
        window.dispatchEvent(new Event("ludex-reminders"));
        setError(false);
      } catch {
        setError(true);
      }
    },
    [key],
  );
  return { rows, update, error };
}

const same = (a: Reminder, b: Pick<Reminder, "id" | "country">) =>
  a.country === b.country && a.id === b.id;

export function StreamingToggle({
  owner,
  title,
  country,
}: {
  owner: string;
  title: CatalogHit;
  country: string;
}) {
  const { rows, update, error } = useReminders(owner);
  const target = { id: title.id, country };
  const saved = rows.some((row) => same(row, target));
  return (
    <>
      <button
        type="button"
        className="button secondary"
        aria-pressed={saved}
        onClick={() =>
          update((current) =>
            saved
              ? current.filter((r) => !same(r, target))
              : [
                  ...current.filter((r) => !same(r, target)),
                  {
                    ...target,
                    media: title.media,
                    title: title.title,
                    known: services(title, country),
                    added: [],
                    checked: Date.now(),
                  },
                ],
          )
        }
      >
        {saved ? "Stop tracking" : "Track streaming"} · {country}
      </button>
      <p>
        Open your library on this device to check for new subscription and free
        options.
      </p>
      {error && <p role="alert">Could not save on this device.</p>}
    </>
  );
}

export function StreamingReminders({
  owner,
  client,
  onTitle,
}: {
  owner: string;
  client: LudexClient;
  onTitle: (title: CatalogHit) => void;
}) {
  const { rows, update, error } = useReminders(owner);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      let initial: Reminder[];
      try {
        initial = decode(localStorage.getItem("ludex-streaming:" + owner));
      } catch {
        setFailed(true);
        return;
      }
      for (const row of initial) {
        if (Date.now() - row.checked < 86400000) continue;
        try {
          const title = await client.getTitle(row.id);
          if (!active) return;
          const next = checkListing(row, title, Date.now());
          if (next === row) {
            if (!title.watchProviders) setFailed(true);
            continue;
          }
          update((current) =>
            current.map((r) =>
              same(r, row) && r.checked === row.checked
                ? checkListing(r, title, next.checked)
                : r,
            ),
          );
        } catch {
          if (active) setFailed(true);
        }
        if (!active) return;
      }
    }
    void refresh();
    return () => {
      active = false;
    };
  }, [client, owner, update]);
  if (!rows.length) return null;
  const changes = rows.filter((r) => r.added.length).length;
  return (
    <details className={s.diary}>
      <summary>Streaming updates · {changes} new</summary>
      <p>
        Checked daily when you open your library. Listings from JustWatch via
        TMDB.
      </p>
      {(failed || error) && (
        <p role="status">Some listings could not be updated on this device.</p>
      )}
      {rows.map((row) => (
        <div className={s.row} key={row.id + row.country}>
          <button
            className="button secondary"
            onClick={() => {
              update((current) =>
                current.map((r) => (same(r, row) ? { ...r, added: [] } : r)),
              );
              onTitle({
                id: row.id,
                title: row.title,
                media: row.media,
                providerIds: {},
              });
            }}
          >
            {row.title} · {row.country}
          </button>
          {row.added.length > 0 && (
            <strong>New on {row.added.join(", ")}</strong>
          )}
          <button
            aria-label={"Stop tracking " + row.title + " in " + row.country}
            onClick={() =>
              update((current) => current.filter((r) => !same(r, row)))
            }
          >
            Remove
          </button>
        </div>
      ))}
    </details>
  );
}
