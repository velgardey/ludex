"use client";

import { useState } from "react";
import { Trophy } from "@phosphor-icons/react";
import type { CatalogHit, LibraryItem, LudexClient } from "@ludex/client";
import { readAchievement, recordAchievement } from "@ludex/domain";
import s from "./GameAchievements.module.css";

export function GameAchievements({ title, item, client, onRefresh }: {
  title: CatalogHit;
  item?: LibraryItem;
  client: LudexClient;
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [hardcore, setHardcore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<{ eventId: string; version: number }>();
  const keys = item?.achievementIds ?? [];
  if (title.media !== "game" || title.id === "hidden") return null;

  async function save(retract = false) {
    if (busy) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = retract && undo
        ? await client.correctProgress({
            commandId: crypto.randomUUID(),
            eventId: undo.eventId,
            baseVersion: item?.version ?? undo.version,
            retract: true,
          })
        : await client.applyProgress(recordAchievement(
            title, item, name, hardcore ? "hardcore" : "casual", crypto.randomUUID(),
          ));
      if (result.status !== "accepted") {
        await onRefresh();
        setError(result.status === "conflict"
          ? "Your library changed. Check the latest unlocks and try again."
          : "This change couldn’t be saved. Check the entry and try again.");
        return;
      }
      if (!retract) setName("");
      setUndo(retract ? undefined : result);
      setMessage(retract ? "Achievement removed." : "Achievement saved privately.");
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t update achievements. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={s.tracker} aria-label="Game achievements">
      <div className={s.heading}>
        <h3><Trophy size={24} weight="duotone" aria-hidden />Achievements</h3>
        <b>{keys.length} earned</b>
      </div>
      {keys.length > 0 && (
        <details>
          <summary>View earned achievements</summary>
          <ul>
            {keys.map(key => {
              const achievement = readAchievement(key);
              return (
                <li key={key}>
                  <strong>{achievement.name}</strong>
                  <small>{achievement.manual ? "Manual" : "Provider ID"}{achievement.mode && ` · ${achievement.mode}`}</small>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <form onSubmit={e => { e.preventDefault(); void save(); }}>
        <label>Achievement name
          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="What did you unlock?" required maxLength={120} />
        </label>
        <label>Mode
          <select value={hardcore ? "hardcore" : "casual"} onChange={e => setHardcore(e.target.value === "hardcore")}>
            <option value="casual">Casual</option>
            <option value="hardcore">Hardcore</option>
          </select>
        </label>
        <button className="button" disabled={busy || !name.trim()}>Add achievement</button>
      </form>
      <small>Manual entries are private. Story completion is tracked separately.</small>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {undo && <button type="button" className={s.undo} disabled={busy}
        onClick={() => void save(true)}>Undo achievement</button>}
    </section>
  );
}
