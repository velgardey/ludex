"use client";
import { useContext, useEffect, useState } from "react";
import {
  Eye, EyeSlash, ArrowRight, GoogleLogo,
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  Trash,
  LockSimple, Users, GlobeHemisphereWest, Star, CalendarBlank, CaretLeft, CaretRight,
} from "@phosphor-icons/react";
import type { LudexClient, CatalogHit, LibraryItem, Showcase } from "@ludex/client";
import { nextUnwatched } from "../commands";
import { Modal, ArtworkEnabled, Artwork } from "./Primitives";
import log from "./LogForm.module.css";
import { describeRun } from "@ludex/domain";

export function AuthForm({
  initialMode = "signup",
  open,
  onClose,
  onSubmit,
  busy,
}: {
  initialMode?: "signup" | "login";
  open: boolean;
  onClose: () => void;
  onSubmit: (
    mode: "signup" | "login",
    fields: {
      email: string;
      password: string;
      displayName: string;
      inviteCode: string;
    },
  ) => Promise<void>;
  busy: boolean;
}) {
  const [mode, setMode] = useState(initialMode);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [config, setConfig] = useState<{googleEnabled: boolean; localEnabled: boolean} | null>();
  const [retry, setRetry] = useState(0);
  const art = useContext(ArtworkEnabled);
  const [invite, setInvite] = useState<string>();
  const inviteCode = invite ?? (config?.localEnabled ? "LUDEX-LOCAL-BETA" : "");
  const signup = mode === "signup";
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(api + "/auth/config", { credentials: "include", signal:controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(value => { if (!controller.signal.aborted) setConfig(value); })
      .catch(() => { if (!controller.signal.aborted) setConfig(null); });
    return () => controller.abort();
  }, [open, retry, api]);
  return (
    <Modal open={open} onClose={onClose}
      title={signup ? "Join Ludex" : "Welcome back"}
      description={signup ? "Create your film, TV and game journal." : "Sign in to pick up where you left off."}>
      <div className="entry-pass">
        {art && <div key={mode} className="ticket-art" aria-hidden />}
        <div role="group" aria-label="Account access" className="pass-tabs">
          {(["login","signup"] as const).map(tab =>
            <button key={tab} type="button" aria-pressed={mode === tab} disabled={busy}
              onClick={() => { if (tab !== mode) { setVisible(false); setError(""); setMode(tab); } }}>
              {tab === "login" ? "Sign in" : "Sign up"}
            </button>)}
        </div>
        {config === undefined ? <p role="status">Loading sign-in options…</p>
          : !config?.localEnabled && !config?.googleEnabled ?
            <p role="alert">Couldn’t load sign-in options. <button className="text-button" onClick={() => {setConfig(undefined);setRetry(n=>n+1);}}>Retry</button></p>
          : <>
          {config.googleEnabled && (
            <form className="form-stack" method="post" action={api + "/auth/google/start"}>
              {signup && <label>Invite code
                <input name="inviteCode" required placeholder="Beta invitation" autoComplete="off"
                  value={inviteCode} onChange={e => setInvite(e.target.value)} />
              </label>}
              <button type="submit" disabled={busy || (signup && !inviteCode.trim())} className="button full">
                <GoogleLogo size={21} weight="bold" aria-hidden />
                {signup ? "Sign up with Google" : "Sign in with Google"}
              </button>
            </form>
          )}
          {config.googleEnabled && config.localEnabled && <p className="pass-divider">or use email</p>}
          {config.localEnabled && <form className="form-stack" method="post"
            onSubmit={async e => {
              e.preventDefault();
              if (busy || !config.localEnabled) return;
              setError("");
              const f = new FormData(e.currentTarget);
              try {
                await onSubmit(mode, {
                  email: String(f.get("email")).trim(), password: String(f.get("password")),
                  displayName: String(f.get("displayName") ?? "").trim(),
                  inviteCode: signup ? inviteCode.trim() : "",
                });
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Sign-in failed. Try again.");
              }
            }}>
            {signup && <>
              <label>Your name<input name="displayName" required placeholder="Display name" autoComplete="nickname" /></label>
              {!config.googleEnabled && <label>Invite code
                <input name="inviteCode" required placeholder="Beta invitation" autoComplete="off"
                  value={inviteCode} onChange={e => setInvite(e.target.value)} />
              </label>}
            </>}
              <label>Email<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
              <div className="pass-password">
                <label>Password<input key={mode} name="password" required type={visible ? "text" : "password"}
                  minLength={signup ? 12 : 1} placeholder={signup ? "At least 12 characters" : "Your password"}
                  autoComplete={signup ? "new-password" : "current-password"} /></label>
                <button type="button" className="icon-button" aria-label={visible ? "Hide password" : "Show password"} onClick={()=>setVisible(!visible)}>
                  {visible ? <EyeSlash size={20}/> : <Eye size={20}/>}
                </button>
              </div>
              {error && <p role="alert" className="form-error">{error}</p>}
              <button className={config.googleEnabled ? "button secondary full" : "button full"} disabled={busy || (signup && !inviteCode.trim())}>
                {busy ? "Opening your journal…" : signup ? "Create my journal" : "Sign in to Ludex"}<ArrowRight size={18}/>
              </button>
          </form>}
          </>}
      </div>
    </Modal>
  );
}

function localDay(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function JournalDate() {
  const [day, setDay] = useState("");
  const [month, setMonth] = useState<Date>();
  const now = new Date();
  const today = localDay(now);
  const yesterday = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const current = month ?? now;
  const year = current.getFullYear();
  const index = current.getMonth();
  const firstDay = new Date(year, index, 1).getDay();
  const count = new Date(year, index + 1, 0).getDate();
  const choose = (value: string) => {
    setDay(value);
    setMonth(undefined);
  };
  return (
    <div className={log.date} onKeyDown={e => {
      if (month && e.key === "Escape") {
        e.stopPropagation();
        setMonth(undefined);
      }
    }}>
      <div className={log.caption}>
        <label htmlFor="log-day">Journal date</label>
        <span>{day ? "Backdate entry" : "Current time"}</span>
      </div>
      <div className={log.dateBar}>
        <div className={log.quick} role="group" aria-label="Quick date">
          <button type="button" aria-pressed={!day} onClick={() => choose("")}>Now</button>
          <button type="button" aria-pressed={day === yesterday} onClick={() => choose(yesterday)}>Yesterday</button>
        </div>
        <div className={log.dateInput}>
          <input id="log-day" name="day" type="date" max={today} value={day}
            onChange={e => choose(e.target.value)} />
          <button type="button" aria-label="Choose date" aria-expanded={!!month}
            onClick={() => setMonth(month ? undefined : day ? new Date(day + "T12:00:00") : now)}>
            <CalendarBlank size={21} weight="duotone" />
          </button>
        </div>
      </div>
      {month && <div className={log.calendar} role="group" aria-label="Journal calendar">
        <div className={log.month}>
          <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(year, index - 1, 1))}><CaretLeft /></button>
          <strong aria-live="polite">{month.toLocaleDateString("en", { month: "long", year: "numeric" })}</strong>
          <button type="button" aria-label="Next month" disabled={new Date(year, index + 1, 1) > now}
            onClick={() => setMonth(new Date(year, index + 1, 1))}><CaretRight /></button>
        </div>
        <div className={log.days}>
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(label => <span key={label}>{label}</span>)}
          {Array.from({ length: count }, (_, i) => {
            const value = localDay(new Date(year, index, i + 1));
            return <button type="button" key={value}
              style={i === 0 ? { gridColumnStart: firstDay + 1 } : undefined}
              disabled={value > today} aria-label={value} aria-current={value === today ? "date" : undefined}
              aria-pressed={day === value} onClick={() => choose(value)}>{i + 1}</button>;
          })}
        </div>
      </div>}
    </div>
  );
}

const audiences = [
  ["private", "Only me", LockSimple, "Only you can see this."],
  ["friends", "Friends", Users, "Visible to your friends."],
  ["public", "Public", GlobeHemisphereWest, "Anyone can see this."],
] as const;

export function LogForm({
  title: summary,
  client,
  item,
  onClose,
  onSubmit,
}: {
  client: LudexClient;
  title: CatalogHit;
  item?: LibraryItem;
  onClose: () => void;
  onSubmit: (input: {
    note?: string;
    rating?: number;
    minutes?: number;
    audience: "private" | "public" | "friends";
    episodeId?: string;
    complete?: boolean;
    day?: string;
    runId?: string;
  }) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [rating, setRating] = useState(0);
  const [audience, setAudience] = useState(0);
  const [retry, setRetry] = useState(0);
  const [details, setDetails] = useState<CatalogHit | null>();
  const [runId, setRunId] = useState(() =>
    (summary.media === "show" || summary.media === "game") && item?.runs.length === 1
      ? item.runs[0].id
      : "",
  );
  const needsEpisodes = summary.media === "show" && !summary.episodes?.length;
  useEffect(() => {
    if (!needsEpisodes) return;
    let active = true;
    client.getTitle(summary.id).then(
      value => { if (active) setDetails(value); },
      () => { if (active) setDetails(null); },
    );
    return () => { active = false; };
  }, [needsEpisodes, client, summary.id, retry]);
  if (needsEpisodes && !details?.episodes?.length) {
    return (
      <Modal open onClose={onClose} title="Log an episode" description={summary.title}>
        <p role="status">
          {details === undefined ? "Loading episodes…" : details === null
            ? "Could not load episodes."
            : "There are no episodes to log for this series yet."}
        </p>
        {details === null && (
          <button className="button" onClick={() => { setDetails(undefined); setRetry(n => n + 1); }}>
            Try again
          </button>
        )}
      </Modal>
    );
  }
  const title = details ?? summary;
  const rewatch = title.media === "movie" && item?.runs.some(run => run.movieViewed);
  const hasRuns = (title.media === "show" || title.media === "game") && (item?.runs.length ?? 0) > 0;
  const chosenRun = item?.runs.find(run => run.id === runId);
  const invalidRunSelection = !!runId && runId !== "new" && !chosenRun;
  return (
    <Modal
      open
      onClose={onClose}
      title={
        title.media === "show"
          ? "Log an episode"
          : title.media === "game"
            ? "Log a game session"
            : "Log a film"
      }
      description={title.title}
    >
      <div className={log.log}>
        <div className={log.feature}>
          <div className={log.poster} aria-hidden="true">
            <Artwork title={title} />
          </div>
          <div>
            <p className={log.meta}>{[
              title.media === "game" ? "Game" : title.media === "show" ? "Series" : "Film",
              title.year,
              title.runtimeMinutes ? `${title.runtimeMinutes} min` : undefined,
            ].filter(Boolean).join(" · ")}</p>
            <h3>{title.title}</h3>
            {rewatch && <p className={log.rewatch}>This rewatch gets its own journal entry.</p>}
          </div>
        </div>
        <form
          className={log.form}
          aria-busy={busy}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            if (hasRuns && (!runId || invalidRunSelection)) return;
            setBusy(true);
            setError("");
            const f = new FormData(e.currentTarget);
            try {
              await onSubmit({
                note: String(f.get("note") ?? ""),
                rating: rating || undefined,
                day: String(f.get("day") ?? "") || undefined,
                minutes: Number(f.get("minutes")),
                audience: f.get("audience") as "private" | "public" | "friends",
                episodeId: String(f.get("episodeId") ?? "") || undefined,
                complete: f.get("complete") === "on",
              runId: chosenRun ? chosenRun.id : undefined,
              });
              onClose();
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Could not save your log. Try again.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {(title.media === "show" || title.media === "game") && (item?.runs.length ?? 0) > 0 && (
            <label className={log.field}>
              Continue a run
              <select value={runId} onChange={event => setRunId(event.target.value)}>
                <option value="">Choose a run</option>
                <option value="new">Start a new run</option>
                {item?.runs.map((run, index) => (
                  <option value={run.id} key={run.id}>{describeRun(run, index)}</option>
                ))}
              </select>
              {hasRuns && (!runId || invalidRunSelection) && <small>{invalidRunSelection ? "That run is no longer available. Choose another run." : "Select a saved run or start a new one."}</small>}
            </label>
          )}
          {title.media === "show" && (
            <label className={log.field}>
              Episode
              <select
                name="episodeId"
                required
                defaultValue={nextUnwatched(
                  title,
                  chosenRun?.watchedEpisodeIds ?? [],
                  chosenRun?.skippedEpisodeIds ?? [],
                )}
              >
                {title.episodes?.map((e) => (
                  <option
                    value={e.id}
                    key={e.id}
                    disabled={
                      !e.releasedAt || e.releasedAt > new Date().toISOString()
                    }
                  >
                    S{e.season ?? 1} · E{e.number ?? e.order} ·{" "}
                    {e.title ?? "Episode"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {title.media === "game" && (
            <div className={log.row}>
              <label className={log.field}>
                Session length
                <input
                  name="minutes"
                  type="number"
                  min={0}
                  required
                  max={1440}
                  defaultValue={60}
                />
                <small>Minutes · 0 if already logged</small>
              </label>
              <label className={log.complete}>
                <input name="complete" type="checkbox" /> Story completed
              </label>
            </div>
          )}
          <JournalDate />
          <div className={log.score}>
            <div className={log.caption}>
              <label htmlFor="log-score">Rating</label>
              <span className={log.readout}>
                {rating > 0 && <button type="button" onClick={() => setRating(0)}>Clear rating</button>}
                <Star weight="fill" size={18} aria-hidden />
                <strong key={rating}>{rating || "Unrated"}</strong>
                {rating > 0 && " / 10"}
              </span>
            </div>
            <div className={log.slider}>
              <div className={log.track} aria-hidden="true">
                <div className={log.fill} style={{ width: `${rating * 10}%` }} />
                <div className={log.thumb} style={{ left: `${rating * 10}%` }} />
              </div>
              <input id="log-score" name="rating" type="range" min={0} max={10} step={0.5}
                aria-valuetext={rating ? `${rating} out of 10` : "Unrated"}
                value={rating} onChange={e => setRating(e.target.valueAsNumber)} />
            </div>
            <div className={log.ticks} aria-hidden="true">
              {[0, 2, 4, 6, 8, 10].map(n => <span key={n}>{n}</span>)}
            </div>
          </div>
          <fieldset className={log.sharing}>
            <legend>Audience</legend>
            <div className={log.switch}>
              <div aria-hidden="true" className={log.indicator} style={{ translate: `${audience * 100}% 0` }} />
              {audiences.map(([value, label, Icon], index) =>
                <label key={value}>
                  <input type="radio" name="audience" value={value}
                    checked={audience === index} onChange={() => setAudience(index)} />
                  <span><Icon size={17} weight={audience === index ? "fill" : "regular"} aria-hidden />{label}</span>
                </label>
              )}
            </div>
            <small role="status">{audiences[audience][3]}</small>
          </fieldset>
          <label className={log.field}>
            <span>Your note <small>optional</small></span>
            <textarea name="note" placeholder="What stayed with you?" rows={3} maxLength={4000} />
          </label>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <button disabled={busy || (hasRuns && (!runId || invalidRunSelection))} className="button full">
            <Check size={17} />
            {busy ? "Saving…" : "Save to journal"}
          </button>
        </form>
      </div>
    </Modal>
  );
}
export function ShowcaseEditor({
  showcase,
  catalog,
  onClose,
  onSave,
}: {
  showcase: Showcase;
  catalog: CatalogHit[];
  onClose: () => void;
  onSave: (s: Showcase) => Promise<void>;
}) {
  const [draft, setDraft] = useState(showcase),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const editShelf = (id: string, patch: object) =>
    setDraft((d) => ({
      ...d,
      shelves: d.shelves.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  return (
    <Modal
      open
      onClose={onClose}
      title="Set the scene."
      description="Curate your featured work and shelves. Public shelves disclose the titles you select."
      wide
    >
      <div className="form-stack">
        <label>
          Your atmosphere
          <div className="theme-options">
            {(["lounge", "matinee", "midnight"] as const).map((t) => (
              <button
                className={draft.theme === t ? "active" : ""}
                key={t}
                onClick={() => setDraft((d) => ({ ...d, theme: t }))}
              >
                <span className={`theme-swatch ${t}`} />
                {t}
                <span>{draft.theme === t && <Check size={14} />}</span>
              </button>
            ))}
          </div>
        </label>
        <label>
          Featured work
          <select
            value={draft.featuredTitleId ?? ""}
            onChange={(e) =>
              setDraft((d) => ({ ...d, featuredTitleId: e.target.value }))
            }
          >
            <option value="">No featured work</option>
            {catalog.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        {draft.shelves.map((s, index) => (
          <div className="shelf-edit" key={s.id}>
            <div className="shelf-edit-heading">
              <input
                aria-label="Shelf title"
                value={s.title}
                onChange={(e) => editShelf(s.id, { title: e.target.value })}
              />
              <button
                className="icon-button"
                disabled={index === 0}
                aria-label="Move shelf up"
                onClick={() =>
                  setDraft((d) => {
                    const ss = [...d.shelves];
                    [ss[index], ss[index - 1]] = [ss[index - 1], ss[index]];
                    return { ...d, shelves: ss };
                  })
                }
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="icon-button"
                disabled={index === draft.shelves.length - 1}
                aria-label="Move shelf down"
                onClick={() =>
                  setDraft((d) => {
                    const ss = [...d.shelves];
                    [ss[index], ss[index + 1]] = [ss[index + 1], ss[index]];
                    return { ...d, shelves: ss };
                  })
                }
              >
                <ArrowDown size={16} />
              </button>
              <button
                className="icon-button"
                aria-label="Remove shelf"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    shelves: d.shelves.filter((x) => x.id !== s.id),
                  }))
                }
              >
                <Trash size={16} />
              </button>
            </div>
            <div className="form-row">
              <label>
                Layout
                <select
                  value={s.layout}
                  onChange={(e) => editShelf(s.id, { layout: e.target.value })}
                >
                  <option value="covers">Cover shelf</option>
                  <option value="spread">Cinematic spread</option>
                  <option value="milestones">Milestones</option>
                </select>
              </label>
              <label>
                Audience
                <select
                  value={s.audience.kind}
                  onChange={(e) =>
                    editShelf(s.id, { audience: { kind: e.target.value } })
                  }
                >
                  <option value="public">Public</option>
                  <option value="private">Only me</option>
                  <option value="friends">Friends</option>
                </select>
              </label>
            </div>
            <div className="shelf-title-picker">
              {catalog.map((t) => (
                <button
                  aria-label={t.title}
                  className={s.itemIds.includes(t.id) ? "chosen" : ""}
                  key={t.id}
                  onClick={() =>
                    editShelf(s.id, {
                      itemIds: s.itemIds.includes(t.id)
                        ? s.itemIds.filter((id) => id !== t.id)
                        : [...s.itemIds, t.id],
                    })
                  }
                >
                  <Artwork title={t} />
                  <span>{t.title}</span>
                  {s.itemIds.includes(t.id) && <Check size={16} />}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button
          className="button secondary"
          disabled={draft.shelves.length >= 8}
          onClick={() =>
            setDraft((d) => ({
              ...d,
              shelves: [
                ...d.shelves,
                {
                  id: crypto.randomUUID(),
                  title: "New shelf",
                  layout: "covers",
                  itemIds: [],
                  audience: { kind: "public" },
                },
              ],
            }))
          }
        >
          <Plus size={17} /> Add a shelf
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave(draft);
                onClose();
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Could not save. Try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Save showcase"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
