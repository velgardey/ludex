"use client";
import { useEffect, useRef, useState } from "react";
import type { CatalogHit, LudexClient } from "@ludex/client";
import { ArrowUpRight } from "@phosphor-icons/react";
import s from "./LogPicker.module.css";
import { Artwork, Modal } from "./Primitives";

export function LogPicker({
  client,
  titles,
  onClose,
  onChat,
  onChoose,
}: {
  client: LudexClient;
  titles: CatalogHit[];
  onClose: () => void;
  onChat?: () => void;
  onChoose: (title: CatalogHit) => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    term: string;
    hits: CatalogHit[];
    error?: boolean;
  }>();
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [retry, setRetry] = useState(0);
  const term = query.trim();
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return;
    const frame = requestAnimationFrame(() => search.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!term) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const hits = await client.searchCatalog({ text: term });
        if (active) setResult({ term, hits });
      } catch {
        if (active) setResult({ term, hits: [], error: true });
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, term, retry]);
  const pending = term && result?.term !== term;
  const local = term
    ? titles.filter(t => t.title.toLowerCase().includes(term.toLowerCase())).slice(0, 8)
    : titles.slice(0, 8);
  const hits = [...local, ...(result?.term === term ? result.hits.filter(t => !local.some(hit => hit.id === t.id)) : [])];
  const failed = term && !pending && result?.error;
  return (
    <Modal
      open
      onClose={onClose}
      title="Log a moment"
      description="Choose a film, series or game to update."
    >
      <input
        className="log-search"
        aria-label="Find a title to log"
        placeholder="Search by title"
        type="search"
        ref={search}
        value={query}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || !hits.length) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            results.current?.querySelector("button")?.focus();
          }
          if (event.key === "Enter" && term && !pending && hits.length === 1) onChoose(hits[0]);
        }}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!term && onChat && (
        <button className={s.chat} onClick={onChat} aria-label="Log with Luna">
          <span>Log with Luna</span>
          <small>Try “I watched up to episode 3 of Severance.”</small>
          <ArrowUpRight aria-hidden />
        </button>
      )}
      <p role="status" className={s.status}>
        {pending ? "Searching the catalog…"
          : failed ? hits.length ? "Showing local matches only." : "Catalog search unavailable."
          : !hits.length ? term ? "No matches. Try another title." : "Search for your first title."
          : term ? `${hits.length} ${hits.length === 1 ? "match" : "matches"}` : "Quick picks"}
        {failed && <button className="tiny-button" onClick={() => {
          setResult(undefined);
          setRetry(n => n + 1);
        }}>Retry</button>}
      </p>
      <div ref={results}>
        {hits.map((t) => (
          <button className={s.option} key={t.id} onClick={() => onChoose(t)}
            onKeyDown={(event) => {
              const row = event.currentTarget;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                (row.nextElementSibling as HTMLButtonElement | null)?.focus();
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                ((row.previousElementSibling as HTMLButtonElement | null) ?? search.current)?.focus();
              }
            }}>
            <div aria-hidden="true" className={s.cover}><Artwork title={t} /></div>
            <span>
              <strong>{t.title}</strong>
              <small>{[t.media === "game" ? "Game" : t.media === "show" ? "Series" : "Film", t.year].filter(Boolean).join(" · ")}</small>
            </span>
            <ArrowUpRight aria-hidden />
          </button>
        ))}
      </div>
    </Modal>
  );
}
