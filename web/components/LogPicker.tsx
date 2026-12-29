"use client";
import { useEffect, useState } from "react";
import type { CatalogHit, LudexClient } from "@ludex/client";
import { Modal } from "./Primitives";

export function LogPicker({
  client,
  titles,
  onClose,
  onChoose,
}: {
  client: LudexClient;
  titles: CatalogHit[];
  onClose: () => void;
  onChoose: (title: CatalogHit) => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    term: string;
    hits: CatalogHit[];
    error?: boolean;
  }>();
  const term = query.trim();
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
  }, [client, term]);
  const pending = term && result?.term !== term;
  const hits = !term
    ? titles.slice(0, 8)
    : result?.term === term
      ? result.hits
      : [];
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
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="log-options">
        <p role="status">
          {pending
            ? "Searching…"
            : term && result?.error
              ? "Search unavailable. Clear the search to see recent titles."
              : !hits.length
                ? term
                  ? "No matching titles. Try a different name."
                  : "No titles loaded yet. Try searching the catalog."
                : term
                  ? `${hits.length} matches`
                  : "Quick picks"}
        </p>
        {hits.map((t) => (
          <button key={t.id} onClick={() => onChoose(t)}>
            <strong>{t.title}</strong>
            <span>{[t.media, t.year].filter(Boolean).join(" · ")}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
