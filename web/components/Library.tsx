"use client";
import { posterMotion } from "../posterMotion";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Plus, Star, Rows, GridFour, Sparkle } from "@phosphor-icons/react";
import type { CatalogHit, LibraryItem, LudexClient } from "@ludex/client";
import { recommendBacklog } from "@ludex/domain";
import { StreamingReminders } from "./StreamingReminders";
import { Diary } from "./Diary";
import { Artwork, Empty } from "./Primitives";
import { tonightPicks } from "../tonight";

const formats = { All: "", Films: "movie", Series: "show", Games: "game" };
const viewKey = "ludex-library-view";
function readView() {
  try {
    return localStorage.getItem(viewKey) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

function progressLabel(media: CatalogHit["media"], item: LibraryItem) {
  if (media === "game") {
    const total = item.runs.reduce((n, run) => n + run.minutes, 0);
    return total ? [Math.floor(total / 60) && `${Math.floor(total / 60)}h`, total % 60 && `${total % 60}m`, "played"].filter(Boolean).join(" ") : "";
  }
  if (media === "movie") {
    const count = item.runs.filter(run => run.movieViewed).length;
    return count > 1 ? `Watched ${count} times` : "";
  }
  const count = item.runs[0]?.watchedEpisodeIds.length;
  return count ? `${count} ${count === 1 ? "episode" : "episodes"} watched` : "";
}

export function Library({
  client,
  owner,
  onAsk,
  catalog,
  items,
  onTitle,
  onLog,
  onAdd,
  onEdit,
  isPreview,
}: {
  catalog: CatalogHit[];
  client: LudexClient;
  owner?: string;
  items: LibraryItem[];
  onAsk: (prompt: string) => void;
  onTitle: (t: CatalogHit) => void;
  onLog: (t: CatalogHit) => void;
  onAdd: () => void;
  onEdit: (t: CatalogHit, patch: Record<string, unknown>) => void;
  isPreview: boolean;
}) {
  const [media, setMedia] = useState("");
  const [shelf, setShelf] = useState("");
  const [query, setQuery] = useState("");
  const [decade, setDecade] = useState("");
  const [sort, setSort] = useState("recent");
  const [tonightLimit, setTonightLimit] = useState(60);
  const savedView = useSyncExternalStore(subscribe, readView, () => "grid");
  const [view, setView] = useState<string>();
  const density = view ?? savedView;
  function changeView(value: string) {
    setView(value);
    try {
      localStorage.setItem(viewKey, value);
    } catch {
      /* session only */
    }
  }
  const { picks, trainingCount } = useMemo(
    () => recommendBacklog(items, catalog),
    [items, catalog],
  );
  const byId = new Map(
    items.filter((i) => !i.archived).map((i) => [i.titleId, i]),
  );
  const actual = isPreview
    ? catalog.slice(0, 8)
    : catalog.filter((t) => byId.has(t.id));
  const decadeOf = (t: CatalogHit) => t.year ? String(Math.floor(t.year / 10) * 10) : "";
  const decades = [...new Set(actual.map(decadeOf).filter(Boolean))].sort().reverse();
  const matches = (t: CatalogHit) => (!media || t.media === media) && (!decade || decadeOf(t) === decade);
  const visible = actual.filter((t) => {
    const item = byId.get(t.id);
    return (
      matches(t) &&
      t.title.toLowerCase().includes(query.trim().toLowerCase()) &&
      (!shelf ||
        (shelf === "unrated"
          ? item?.state === "completed" && !item.rating
          : item?.state === shelf))
    );
  });
  if (sort === "title") visible.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === "rating")
    visible.sort(
      (a, b) => (byId.get(b.id)?.rating ?? 0) - (byId.get(a.id)?.rating ?? 0),
    );
  else if (!isPreview)
    visible.sort(
      (a, b) =>
        (Date.parse(byId.get(b.id)?.updatedAt ?? "") || 0) -
        (Date.parse(byId.get(a.id)?.updatedAt ?? "") || 0),
    );
  const suggestions = picks
    .filter((p) => matches(p.title))
    .slice(0, 3);
  const continuing = actual
    .filter((t) => {
      const state = byId.get(t.id)?.state;
      return state === "active" || state === "paused";
    })
    .sort((a, b) => (Date.parse(byId.get(b.id)?.updatedAt ?? "") || 0) - (Date.parse(byId.get(a.id)?.updatedAt ?? "") || 0))
    .slice(0, 3);
  const tonight = tonightPicks(actual, items, tonightLimit).slice(0, 3);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            Your library<span>.</span>
          </h1>
          <p>
            {isPreview
              ? "Browse the catalog before starting your own journal."
              : "Your watchlist, backlog and finished titles."}
          </p>
        </div>
        <button className="button" onClick={onAdd}>
          <Plus size={17} />
          Log something
        </button>
      </div>
      {!isPreview && (continuing.length > 0 || tonight.length > 0) && (
        <section className="next-picks" aria-label="Continue and tonight picks">
          {continuing.length > 0 && <div>
            <h2>Continue</h2>
            <p>Pick up a title already in progress.</p>
            {continuing.map((title) => <button key={title.id} onClick={() => onTitle(title)}>
              <strong>{title.title}</strong><span>{byId.get(title.id)?.state === "paused" ? "Paused" : "In progress"}</span>
            </button>)}
          </div>}
          <div>
            <h2>Tonight</h2>
            <label>Available time
              <select aria-label="Tonight available time" value={tonightLimit} onChange={(event) => setTonightLimit(Number(event.target.value))}>
                <option value={30}>30 minutes</option><option value={60}>1 hour</option><option value={120}>2 hours</option><option value={0}>Any time</option>
              </select>
            </label>
            {tonight.length ? tonight.map(({ title, minutes }) => <button key={title.id} onClick={() => onTitle(title)}>
              <strong>{title.title}</strong><span>{minutes} min · Your saved runtime</span>
            </button>) : <p>No planned film or series episode has a listed runtime within that limit.</p>}
          </div>
        </section>
      )}
      {owner && <StreamingReminders key={owner} owner={owner} client={client} onTitle={onTitle} />}
      {!isPreview && <Diary client={client} onTitle={onTitle} />}
      <div className="content-toolbar">
        <div className="segmented" role="group" aria-label="Format">
          {Object.entries(formats).map(([label, value]) => (
            <button
              key={label}
              aria-pressed={media === value}
              className={media === value ? "selected" : ""}
              onClick={() => setMedia(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="density">
          {(["grid", "list"] as const).map((mode) => (
            <button
              key={mode}
              className="icon-button"
              aria-label={mode === "grid" ? "Grid view" : "List view"}
              aria-pressed={density === mode}
              onClick={() => changeView(mode)}
            >
              {mode === "grid" ? <GridFour size={19} /> : <Rows size={19} />}
            </button>
          ))}
        </div>
      </div>
      {!isPreview && actual.length > 0 && (
        <div className="library-tools">
          <input
            type="search"
            aria-label="Search your library"
            placeholder="Search your library"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Progress"
            value={shelf}
            onChange={(e) => setShelf(e.target.value)}
          >
            <option value="">All progress</option>
            <option value="planned">Planned</option>
            <option value="active">In progress</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
            <option value="unrated">Completed, unrated</option>
            <option value="dropped">Dropped</option>
          </select>
          {(decades.length > 1 || decade) && (
            <select aria-label="Release decade" value={decade} onChange={e => setDecade(e.target.value)}>
              <option value="">All decades</option>
              {decades.map(d => <option key={d} value={d}>{d}s</option>)}
            </select>
          )}
          <select
            aria-label="Sort library"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="recent">Recently updated</option>
            <option value="title">Title A–Z</option>
            <option value="rating">Highest rated</option>
          </select>
        </div>
      )}
      {!isPreview &&
        suggestions.length > 0 &&
        !query &&
        (!shelf || shelf === "planned") && (
          <section className="next-picks" aria-labelledby="picks-title">
            <h2 id="picks-title">
              <Sparkle weight="fill" aria-hidden="true" />{" "}
              {trainingCount ? "Next up for you" : "From your backlog"}
            </h2>
            <p>
              {trainingCount
                ? `Ranked on this device using ${trainingCount} ${trainingCount === 1 ? "title" : "titles"} you rated, liked or finished.`
                : "Rate or finish a title to personalize your picks."}
            </p>
            {suggestions.map(({ title, reason }) => (
              <button key={title.id} onClick={() => onTitle(title)}>
                <strong>{title.title}</strong>
                <span>{reason}</span>
              </button>
            ))}
            <button className="journal-question" onClick={() => onAsk("What should I pick up next?")}>
              Help me choose from my backlog
            </button>
          </section>
        )}
      <p className="library-count" role="status">
        {visible.length} {visible.length === 1 ? "title" : "titles"}
      </p>
      {!visible.length ? (
        <Empty
          title={
            actual.length ? "No matching titles" : "Make room for a story."
          }
          description={
            actual.length
              ? "Try another format or clear your filters."
              : "Save a film, start a series, or log a game."
          }
          action={
            actual.length ? (
              <button
                className="button"
                onClick={() => {
                  setMedia("");
                  setDecade("");
                  setQuery("");
                  setShelf("");
                }}
              >
                Clear filters
              </button>
            ) : (
              <button className="button" onClick={onAdd}>
                Add your first title
              </button>
            )
          }
        />
      ) : (
        <div className={`library-works ${density}`}>
          {visible.map((t) => {
            const i = byId.get(t.id);
            return (
              <article key={t.id} className="library-work">
                <button
                  className="library-cover"
                  {...posterMotion}
                  aria-label={`Open ${t.title}`}
                  onClick={() => onTitle(t)}
                >
                  <Artwork title={t} />
                </button>
                <div className="library-caption">
                  <button onClick={() => onTitle(t)}>{t.title}</button>
                  <p>
                    {[
                      t.year,
                      t.media === "game"
                        ? "Game"
                        : t.media === "show"
                          ? "Series"
                          : "Film",
                      i?.state,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {i?.rating && (
                      <span>
                        <Star weight="fill" size={12} />
                        {i.rating}
                      </span>
                    )}
                  </p>
                  {i && progressLabel(t.media, i) && <p>{progressLabel(t.media, i)}</p>}
                  {i?.state === "planned" && <label className="prewatch-note">Private pre-watch note
                    <textarea aria-label={`Private pre-watch note for ${t.title}`} rows={2} maxLength={4000} defaultValue={i.note ?? ""} placeholder="What are you looking forward to?" onBlur={(event) => {
                      const note = event.currentTarget.value.trim();
                      if (note !== (i.note ?? "")) onEdit(t, { note });
                    }} />
                  </label>}
                  {i && (
                    <select
                      aria-label={`Rate ${t.title}`}
                      className="quick-rating"
                      value={i.rating ?? ""}
                      onChange={(event) =>
                        onEdit(t, {
                          rating: Number(event.target.value) || null,
                        })
                      }
                    >
                      <option value="">No rating</option>
                      {Array.from({ length: 20 }, (_, index) => (
                        <option key={index} value={(index + 1) / 2}>
                          {(index + 1) / 2} / 10
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="library-item-actions">
                    <button className="tiny-button" onClick={() => onLog(t)}>
                      Log progress
                    </button>
                    <button
                      className="tiny-button"
                      aria-pressed={!!i?.owned}
                      onClick={() => onEdit(t, { owned: !i?.owned })}
                    >
                      {i?.owned ? "Owned" : "Mark owned"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
