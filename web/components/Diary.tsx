"use client";
import { useEffect, useState } from "react";
import type { CatalogHit, JournalEntry, LudexClient } from "@ludex/client";
import { CalendarDots, CaretLeft, CaretRight } from "@phosphor-icons/react";
import s from "./Diary.module.css";

const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2024, i, 1).toLocaleString("en", { month: "long" }),
);
const thisYear = new Date().getFullYear();
export function Diary({
  client,
  revision,
  onTitle,
}: {
  client: LudexClient;
  revision: number;
  onTitle: (title: CatalogHit) => void;
}) {
  const [year, setYear] = useState<number | "unknown">(thisYear);
  const [month, setMonth] = useState(0);
  const [day, setDay] = useState("");
  const [events, setEvents] = useState<JournalEntry[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState("");
  useEffect(() => {
    if (!open) return;
    let current = true;
    client.readJournal(year).then(
      (rows) => {
        if (current) { setEvents(rows); setError(""); }
      },
      () => {
        if (current) setError("Could not open this year. Try again.");
      },
    );
    return () => {
      current = false;
    };
  }, [client, year, retry, open, revision]);
  function switchYear(value: typeof year) {
    setYear(value);
    setLimit(25);
    setDay("");
    setMonth(0);
    setEvents(undefined);
    setError("");
    setRetry((n) => n + 1);
  }
  const rows = (events ?? []).filter(
    (e) =>
      (!month || Number(e.date.slice(5, 7)) === month) &&
      (!media || media === e.media),
  );
  const days = new Set(rows.map((e) => e.date));
  const visible = day ? rows.filter((e) => e.date === day) : rows;
  const titleCount = new Set(visible.map((e) => e.titleId)).size;
  const ratings = visible.flatMap((e) => (e.rating == null ? [] : [e.rating]));
  const times = visible.reduce((sum, e) => sum + (e.minutes ?? 0), 0);
  const [limit, setLimit] = useState(25);
  return (
    <details
      className={s.diary}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        setEvents(undefined);
        setError("");
      }}
    >
      <summary>
        <CalendarDots weight="duotone" size={24} /> My diary{" "}
        <small>Calendar &amp; statistics</small>
      </summary>
      {open && (
        <>
          <div className={s.row}>
            <button
              aria-label="Previous year"
              disabled={year === 1878 || year === "unknown"}
              onClick={() => switchYear(Number(year) - 1)}
            >
              <CaretLeft />
            </button>
            <select
              aria-label="Diary year"
              value={year}
              onChange={(e) =>
                switchYear(
                  e.target.value === "unknown"
                    ? "unknown"
                    : Number(e.target.value),
                )
              }
            >
              {Array.from({ length: thisYear - 1877 }, (_, i) => (
                <option key={i}>{thisYear - i}</option>
              ))}
              <option value="unknown">Undated</option>
            </select>
            <button
              aria-label="Next year"
              disabled={year === thisYear || year === "unknown"}
              onClick={() => switchYear(Number(year) + 1)}
            >
              <CaretRight />
            </button>
            {year !== "unknown" && (
              <select
                aria-label="Diary month"
                value={month}
                onChange={(e) => {
                  setLimit(25);
                  setMonth(Number(e.target.value));
                  setDay("");
                }}
              >
                <option value={0}>Whole year</option>
                {months.map((m, i) => (
                  <option value={i + 1} key={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Diary format"
              value={media}
              onChange={(e) => {
                setMedia(e.target.value);
                setLimit(25);
                setDay("");
              }}
            >
              <option value="">All formats</option>
              <option value="movie">Films</option>
              <option value="show">Series</option>
              <option value="game">Games</option>
            </select>
            <button onClick={() => {
              if (year !== thisYear) switchYear(thisYear);
              setDay("");
              setLimit(25);
              setMonth(new Date().getMonth() + 1);
            }}>This month</button>
          </div>
          {error ? (
            <div role="alert">
              {error} <button onClick={() => switchYear(year)}>Retry</button>
            </div>
          ) : !events ? (
            <p role="status">Opening diary…</p>
          ) : (
            <>
              {month > 0 && typeof year === "number" && (
                <div className={s.grid}>
                  {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((n) => (
                    <small key={n}>{n}</small>
                  ))}
                  {Array.from(
                    { length: new Date(year, month, 0).getDate() },
                    (_, i) => {
                      const date = [
                        year,
                        String(month).padStart(2, "0"),
                        String(i + 1).padStart(2, "0"),
                      ].join("-");
                      return (
                        <button
                          key={date}
                          style={
                            i === 0
                              ? {
                                  gridColumnStart:
                                    ((new Date(year, month - 1, 1).getDay() +
                                      6) %
                                      7) +
                                    1,
                                }
                              : undefined
                          }
                          aria-label={date}
                          disabled={!days.has(date)}
                          aria-pressed={day === date}
                          onClick={() => { setLimit(25); setDay(day === date ? "" : date); }}
                        >
                          {i + 1}
                        </button>
                      );
                    },
                  )}
                </div>
              )}
              <div className={s.stats} aria-live="polite">
                <span>{visible.length} {visible.length === 1 ? "entry" : "entries"}</span>
                <span>
                  {titleCount} {titleCount === 1 ? "title" : "titles"}
                </span>
                {times > 0 && <span>{times} min played</span>}
                {ratings.length > 0 && (
                  <span>
                    {(
                      ratings.reduce((a, b) => a + b, 0) / ratings.length
                    ).toFixed(1)}{" "}
                    mean rating
                  </span>
                )}
                {day && <button onClick={() => setDay("")}>Clear day</button>}
              </div>
              {visible.length === 0 && <p>No entries for this selection.</p>}
              {visible.slice(0, limit).map((e) => (
                <button
                  className={s.entry}
                  key={e.id}
                  onClick={() =>
                    onTitle({
                      id: e.titleId,
                      title: e.title,
                      media: e.media,
                      providerIds: {},
                    })
                  }
                >
                  <small>{e.date || "Undated"}</small>
                  <strong>{e.title}</strong>
                  <span>
                    {e.kind.replaceAll("-", " ")}
                    {e.rating != null ? " · " + e.rating + "/10" : ""}
                  </span>
                </button>
              ))}
              {visible.length > limit && (
                <button
                  className="button secondary"
                  onClick={() => setLimit(limit + 25)}
                >
                  More entries
                </button>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
