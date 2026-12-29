"use client";

import { useEffect, useRef, useState } from "react";
import type { CatalogHit, LudexClient } from "@ludex/client";
import { matchListRow, parseList } from "../listTransfer";
import styles from "./Connections.module.css";

type Props = {
  client: Pick<LudexClient, "saveCollection" | "searchCatalog">;
  catalog: CatalogHit[];
  onSaved?: () => void;
};

const pageSize = 20;
const bytes = (text: string) => new TextEncoder().encode(text).length;

export function ListTransfer({ client, catalog, onSaved }: Props) {
  const [source, setSource] = useState("");
  const [filename, setFilename] = useState("");
  const [list, setList] = useState<
    ReturnType<typeof parseList> & { id: string }
  >();
  const [choices, setChoices] = useState<string[]>([]);
  const [extra, setExtra] = useState<CatalogHit[]>([]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const options = [
    ...catalog,
    ...extra.filter((t) => !catalog.some((c) => c.id === t.id)),
  ];
  const titleIds = [...new Set(choices.filter(Boolean))];
  const start = page * pageSize;

  async function read(file: File) {
    setBusy(true);
    setError("");
    setSource("");
    setFilename("");
    try {
      if (file.size > 5 * 1024 * 1024)
        throw new Error("Choose a list smaller than 5 MiB.");
      setSource(await file.text());
      setFilename(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the list.");
    } finally {
      setBusy(false);
    }
  }

  function preview() {
    setError("");
    setSaved("");
    try {
      const parsed = parseList(source, filename);
      setList({ ...parsed, id: crypto.randomUUID() });
      setManual(new Set());
      setChoices(parsed.rows.map((row) => matchListRow(row, options)));
      setPage(0);
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "Check that your JSON file is complete."
          : e instanceof Error
            ? e.message
            : "Could not read this list.",
      );
    }
  }

  const cancelled = useRef(false);
  const [manual, setManual] = useState(new Set<number>());
  const [progress, setProgress] = useState("");
  useEffect(() => () => { cancelled.current = true; }, []);

  const unmatched = choices.slice(start, start + pageSize)
    .map((id, i) => id ? -1 : start + i)
    .filter(i => i >= 0 && list?.rows[i].title && !manual.has(i));

  async function search(indices: number[]) {
    if (!list || busy) return;
    cancelled.current = false;
    setBusy(true);
    setError("");
    const found = new Map(extra.map(t => [t.id, t]));
    const next = [...choices];
    try {
      for (const [position, index] of indices.entries()) {
        if (cancelled.current) break;
        const row = list.rows[index];
        setProgress(`Searching ${position + 1} of ${indices.length}…`);
        const hits = await client.searchCatalog({ text: row.title, media: row.media });
        if (cancelled.current) break;
        hits.forEach(hit => found.set(hit.id, hit));
        const id = matchListRow(row, hits);
        if (id) next[index] = id;
        else if (indices.length === 1)
          setError(hits.length ? `Choose a match for ${row.title} from the updated menu.` : "No catalog results for this title.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Catalog search failed.");
    } finally {
      setExtra([...found.values()]);
      setChoices(next);
      setProgress("");
      setBusy(false);
    }
  }

  async function save() {
    if (!list || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await client.saveCollection({
        id: list.id,
        commandId: crypto.randomUUID(),
        version: 0,
        title: list.title.trim(),
        description: list.description,
        audience: { kind: "private" },
        titleIds,
      });
      if (result.status !== "accepted")
        throw new Error("Check your collections before trying again.");
      setSaved(
        `Saved “${list.title.trim()}” with ${titleIds.length} titles in Collections.`,
      );
      setSource("");
      setFilename("");
      setList(undefined);
      onSaved?.();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save this collection.",
      );
    } finally {
      setBusy(false);
    }
  }

  const issue =
    list &&
    (titleIds.length > 200
      ? "Choose up to 200 unique titles per collection."
      : bytes(list.title.trim()) > 100
        ? "Shorten the collection name to 100 bytes."
        : bytes(list.description) > 2000
          ? "Shorten the description to 2,000 bytes."
          : "");

  return (
    <div className={`${styles.importForm} ${styles.transfer}`}>
      <p className={styles.intro}>
        Bring a Letterboxd or IMDb CSV, Trakt or Ludex JSON, or another CSV with a Title
        or Name column. Review matches before saving a private collection. Your
        journal stays unchanged.
      </p>
      {saved && <p role="status">{saved}</p>}
      {!list ? (
        <>
          <label className={styles.fileField}>
            Choose list export
            <input
              type="file"
              accept=".csv,.json"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void read(file);
              }}
            />
          </label>
          <label className={styles.field}>
            Or paste a list
            <textarea
              disabled={busy}
              value={source}
              placeholder={"Title,Year\nPast Lives,2023"}
              onChange={(event) => setSource(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="button"
            disabled={busy || !source.trim()}
            onClick={preview}
          >
            Preview list
          </button>
        </>
      ) : (
        <>
          <label className={styles.field}>
            Collection name
            <input
              disabled={busy}
              value={list.title}
              onChange={(event) =>
                setList({ ...list, title: event.target.value })
              }
            />
          </label>
          {list.description && (
            <label className={styles.field}>
              Description
              <textarea
                disabled={busy}
                value={list.description}
                onChange={(event) =>
                  setList({ ...list, description: event.target.value })
                }
              />
            </label>
          )}
          <p className={styles.intro} role="status">
            {titleIds.length} unique titles ·{" "}
            {choices.filter((id) => !id).length} skipped ·{" "}
            {choices.filter(Boolean).length - titleIds.length} duplicates. Only
            the first occurrence is saved.
          </p>
          {progress ? (
            <div className={styles.previewSummary}>
              <span role="status">{progress}</span>
              <button type="button" className={styles.textButton} onClick={() => { cancelled.current = true; }}>Stop search</button>
            </div>
          ) : unmatched.length > 0 && (
            <button type="button" disabled={busy} className="button secondary" onClick={() => void search(unmatched)}>
              Find matches on this page ({unmatched.length})
            </button>
          )}
          <ol className={styles.importRows}>
            {list.rows.slice(start, start + pageSize).map((row, offset) => {
              const index = offset + start;
              const id = choices[index];
              return (
                <li className={styles.previewRow} key={index}>
                  <label className={styles.field}>
                    {index + 1}. {row.title || "Unknown title"} {row.year}{" "}
                    {id && choices.indexOf(id) !== index && "· Duplicate"}
                    <select
                      disabled={busy}
                      value={id}
                      onChange={(event) => {
                        setManual(previous => new Set(previous).add(index));
                        setChoices(
                          choices.map((value, i) =>
                            i === index ? event.target.value : value,
                          ),
                        );
                      }}
                    >
                      <option value="">Skip this row</option>
                      {options.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} · {t.year} · {t.media}
                        </option>
                      ))}
                    </select>
                  </label>
                  {row.title && (
                    <button
                      type="button"
                      disabled={busy}
                      className={styles.textButton}
                      onClick={() => void search([index])}
                    >
                      Search catalog
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          {choices.length > pageSize && (
            <nav className={styles.pagination} aria-label="List pages">
              <button
                type="button"
                disabled={busy || !page}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>
                {page + 1} / {Math.ceil(choices.length / pageSize)}
              </span>
              <button
                type="button"
                disabled={busy || start + pageSize >= choices.length}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </nav>
          )}
          <div className={styles.previewSummary}>
            <button
              type="button"
              className={styles.textButton}
              disabled={busy}
              onClick={() => {
                setList(undefined);
                setError("");
              }}
            >
              Back
            </button>
            <button
              type="button"
              className="button"
              disabled={
                busy || !titleIds.length || !!issue || !list.title.trim()
              }
              onClick={() => void save()}
            >
              Save private collection
            </button>
          </div>
        </>
      )}
      {(issue || error) && (
        <p className={styles.inlineError} role="alert">
          {issue || error}
        </p>
      )}
    </div>
  );
}
