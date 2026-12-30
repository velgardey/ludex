"use client";
import { useEffect, useState } from "react";
import { ArrowDown, BookmarkSimple, CaretDown, Check, FilmSlate, GameController, SlidersHorizontal, Star, Television, X } from "@phosphor-icons/react";
import type { BrowseQuery, CatalogHit, LibraryItem, LudexClient } from "@ludex/client";
import { genres, languages, mergeTitles, networks, platforms, quickGenres, regions, sortChoices, statuses, toggleId } from "../browse";
import { Artwork } from "./Primitives";
import styles from "./Browse.module.css";

type Props = {
  initialQuery?: BrowseQuery;
  client: LudexClient;
  catalog: CatalogHit[];
  library: LibraryItem[];
  onTitle: (title: CatalogHit) => void;
};
const formats = [
  ["movie", "Films", FilmSlate],
  ["show", "Series", Television],
  ["game", "Games", GameController],
] as const;
const lastYear = new Date().getFullYear() + 5;
const years = Array.from({ length: lastYear - 1879 }, (_, i) => lastYear - i);

function Field({ label, value, onChange, children }: {
  label: string;
  value?: string | number;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.field}>
      {label}
      <select value={value ?? ""} onChange={e => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

function options(choices: Record<string, string | number>) {
  return Object.entries(choices).map(([name, id]) => <option key={id} value={id}>{name}</option>);
}

function CreditsAndRuntime({ query, update }: {
  query: BrowseQuery;
  update: (values: Partial<BrowseQuery>) => void;
}) {
  const series = query.media === "show";
  const role = series ? "creator" : "director";
  const [minimum, setMinimum] = useState(String(query.runtimeMin ?? ""));
  const [maximum, setMaximum] = useState(String(query.runtimeMax ?? ""));
  return (
    <form className={styles.credits} aria-label="People and runtime" onSubmit={e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      update({
        actor: String(fields.get("actor")).trim() || undefined,
        [role]: String(fields.get(role)).trim() || undefined,
        runtimeMin: Number(minimum) || undefined,
        runtimeMax: Number(maximum) || undefined,
      });
    }}>
      <label className={styles.field}>Actor
        <input name="actor" defaultValue={query.actor} placeholder="Actor name" maxLength={120} />
      </label>
      <label className={styles.field}>{series ? "Creator" : "Director"}
        <input name={role} defaultValue={query[role]} placeholder={series ? "Creator name" : "Director name"} maxLength={120} />
      </label>
      <fieldset className={styles.runtime}>
        <legend>{series ? "Episode length" : "Runtime"} (min)</legend>
        <input aria-label="Minimum minutes" type="number" min={1} max={maximum || 1440}
          value={minimum} onChange={e => setMinimum(e.target.value)} placeholder="Min" />
        <span>–</span>
        <input aria-label="Maximum minutes" type="number" min={minimum || 1} max={1440}
          value={maximum} onChange={e => setMaximum(e.target.value)} placeholder="Max" />
      </fieldset>
      <button type="submit" className="button">Apply</button>
    </form>
  );
}

function choiceName(options: Record<string, number | string>, id?: number | string) {
  return Object.keys(options).find(name => options[name] === id);
}

export function Browse({ initialQuery, ...props }: Props) {
  const [query, setQuery] = useState<BrowseQuery>(initialQuery ?? { media: "movie" });
  const [allGenres, setAllGenres] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hideSaved, setHideSaved] = useState(false);
  const { media, sort, genre = [], yearFrom, yearTo, minRating, platform, region, language } = query;
  const { status, actor, director, creator, runtimeMin, runtimeMax, network } = query;
  const chips: Partial<Record<keyof BrowseQuery, string | undefined>> = {
    actor: actor && `Actor · ${actor}`,
    director: director && `Director · ${director}`,
    creator: creator && `Creator · ${creator}`,
    status: status && statuses[status],
    network: choiceName(networks, network),
    runtimeMin: runtimeMin ? `At least ${runtimeMin} min` : undefined,
    runtimeMax: runtimeMax ? `Up to ${runtimeMax} min` : undefined,
    yearFrom: yearFrom ? `From ${yearFrom}` : undefined,
    yearTo: yearTo ? `Through ${yearTo}` : undefined,
    platform: choiceName(platforms, platform?.[0]),
    language: choiceName(languages, language),
    region: choiceName(regions, region),
    minRating: minRating ? `${minRating}+ / 10` : undefined,
  };
  const extraGenres = Object.keys(genres[media]).filter(name => !quickGenres[media].includes(name)).sort();
  const visibleGenres = allGenres ? [...quickGenres[media], ...extraGenres] : quickGenres[media];
  const active = Object.entries(chips).filter(([, value]) => value);
  const moreCount = active.length + Number(hideSaved);
  const update = (changes: Partial<BrowseQuery>) => setQuery({ ...query, ...changes });
  const toggleGenre = (id: number) => update({ genre: toggleId(genre, id) });
  const reset = () => {
    setQuery({ media });
    setHideSaved(false);
  };
  return (
    <section aria-labelledby="browse-heading" className={styles.browse}>
      <div className={styles.heading}>
        <h1 id="browse-heading">Browse <span>the catalog</span></h1>
        <div className={styles.formats} role="group" aria-label="Format">
          {formats.map(([id, label, Icon]) => (
            <button key={id} aria-pressed={media === id}
              onClick={() => {
                if (media !== id) setQuery({ media: id, yearFrom, yearTo, minRating, sort });
              }}>
              <Icon size={19} weight={media === id ? "fill" : "regular"} />{label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.controls}>
        <div className={styles.fields}>
          <Field label="Genre" value="" onChange={id => toggleGenre(Number(id))}>
            <option value="" disabled>{genre.length ? `Any of ${genre.length} selected` : "All genres"}</option>
            {Object.entries(genres[media]).sort(([a], [b]) => a.localeCompare(b)).map(([name, id]) =>
              <option key={id} value={id} disabled={genre.includes(id)}>{name}</option>)}
          </Field>
          <Field label="Sort by" value={sort ?? "popular"} onChange={v => update({ sort: v as BrowseQuery["sort"] })}>
            {Object.entries(sortChoices).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Field>
          <button className={styles.toggle} aria-expanded={expanded} aria-controls="browse-filters" onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={19} /> Filters{moreCount ? ` (${moreCount})` : ""}
          </button>
        </div>
        <div className={styles.genres} role="group" aria-label="Quick genres">
          {visibleGenres.map(name => {
            const id = genres[media][name];
            const selected = genre.includes(id);
            return <button key={name} aria-pressed={selected} onClick={() => toggleGenre(id)}>
              {selected && <Check size={14} weight="bold" />}{name}
            </button>;
          })}
          <button className={styles.moreGenres} aria-expanded={allGenres} onClick={() => setAllGenres(!allGenres)}>
            {allGenres ? "Fewer genres" : `All ${visibleGenres.length + extraGenres.length} genres`}
            <CaretDown size={14} />
          </button>
        </div>
        <div id="browse-filters" hidden={!expanded}>
          <div className={styles.advanced}>
          <Field label="Status" value={status} onChange={v => update({ status: (v || undefined) as BrowseQuery["status"] })}>
            <option value="">Any status</option>
            {(media === "show" ? ["ongoing", "finished"] as const : ["released", "upcoming"] as const)
              .map(id => <option key={id} value={id}>{statuses[id]}</option>)}
          </Field>
          <Field label="From year" value={yearFrom} onChange={v => update({ yearFrom: Number(v) || undefined })}>
            <option value="">Any year</option>
            {years.filter(y => !yearTo || y <= yearTo).map(y => <option key={y}>{y}</option>)}
          </Field>
          <Field label="To year" value={yearTo} onChange={v => update({ yearTo: Number(v) || undefined })}>
            <option value="">Any year</option>
            {years.filter(y => !yearFrom || y >= yearFrom).map(y => <option key={y}>{y}</option>)}
          </Field>
          <Field label="Minimum rating" value={minRating} onChange={v => update({ minRating: Number(v) || undefined })}>
            <option value="">Any rating</option>
            {[9,8,7,6,5,4,3,2,1].map(r => <option key={r} value={r}>{r}+ / 10</option>)}
          </Field>
          {media === "game" ?
            <Field label="Platform" value={platform?.[0]} onChange={v => update({ platform: v ? [Number(v)] : undefined })}>
              <option value="">All platforms</option>{options(platforms)}
            </Field> :
            <Field label="Original language" value={language} onChange={v => update({ language: v || undefined })}>
              <option value="">All languages</option>{options(languages)}
            </Field>}
          {media === "movie" &&
            <Field label="Release region" value={region} onChange={v => update({ region: v || undefined })}>
              <option value="">All regions</option>{options(regions)}
            </Field>}
          {media === "show" &&
            <Field label="Network" value={network} onChange={v => update({ network: Number(v) || undefined })}>
              <option value="">All networks</option>{options(networks)}
            </Field>}
          <label className={styles.hide}>
            <input type="checkbox" checked={hideSaved} onChange={e => setHideSaved(e.target.checked)} />
            Hide my library
          </label>
          </div>
          {media !== "game" && (
            <CreditsAndRuntime
              key={JSON.stringify([media, actor, director, creator, runtimeMin, runtimeMax])}
              query={query}
              update={update}
            />
          )}
        </div>
        {(genre.length > 0 || moreCount > 0 || (sort && sort !== "popular")) &&
          <div className={styles.tags}>
            {active.map(([key, label]) => (
              <button key={key} aria-label={`Remove ${label}`} onClick={() => update({ [key]: undefined })}>
                <span>{label}</span><X size={14} />
              </button>
            ))}
            {hideSaved && <button aria-label="Remove Hide my library" onClick={() => setHideSaved(false)}>
              Hide my library<X size={14} />
            </button>}
            {genre.filter(id => !visibleGenres.some(name => genres[media][name] === id)).map(id => {
              const name = Object.keys(genres[media]).find(k => genres[media][k] === id);
              return <button key={id} aria-label={`Remove ${name}`} onClick={() => toggleGenre(id)}>
                {name}<X size={14} />
              </button>;
            })}
            <button onClick={reset}>Reset filters</button>
          </div>}
      </div>
      <Results key={JSON.stringify(query)} {...props} query={query} hideSaved={hideSaved} />
    </section>
  );
}

function Results({ client, query, library, catalog, onTitle, hideSaved }: Props & { query: BrowseQuery; hideSaved: boolean }) {
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [request, setRequest] = useState({ page: 1 });
  useEffect(() => {
    let current = true;
    client.browseCatalog({ ...query, page: request.page }).then(result => {
      if (!current) return;
      setHits(prev => mergeTitles(request.page === 1 ? [] : prev, result.hits));
      setHasMore(result.hasMore);
      setState("ready");
    }).catch(() => {
      if (current) setState("error");
    });
    return () => { current = false; };
  }, [client, query, request]);

  const saved = new Set(library.filter(t => !t.archived).map(t => t.titleId));
  const preview = state === "error" && request.page === 1 && !Object.keys(query).some(key => key !== "media" && query[key as keyof BrowseQuery] !== undefined);
  const source = preview ? catalog.filter(t => t.media === query.media) : hits;
  const visible = hideSaved ? source.filter(t => !saved.has(t.id)) : source;
  function load(page: number) {
    setState("loading");
    setRequest({ page });
  }
  return (
    <>
      <div className={styles.summary} role="status">
        {state === "loading" ? "Loading titles…" : state === "error" ?
          <><span>Couldn’t load {request.page > 1 ? "more titles" : "the catalog"}.{preview && visible.length > 0 ? " Showing cached titles." : ""}</span>
          <button onClick={() => load(request.page)}>Try again</button></> :
          visible.length ? `${visible.length} ${visible.length === 1 ? "title" : "titles"} shown` :
          hits.length ? "All titles loaded so far are in your library." :
          hasMore ? "No matches on these pages. Load more to keep looking." :
          "No matches. Try removing a filter or widening the year range."}
      </div>
      <ul className={styles.grid}>
        {visible.map(t => (
          <li key={t.id}>
            <button className={styles.title} onClick={() => onTitle(t)}>
              <div className={styles.poster}>
                <div aria-hidden="true"><Artwork title={t} /></div>
                {saved.has(t.id) && <span className={styles.saved}><BookmarkSimple size={16} weight="fill" aria-label="In library" /></span>}
              </div>
              <strong>{t.title}</strong>
              <span className={styles.meta}>
                {[t.year, t.genres?.[0] ?? t.platform].filter(Boolean).join(" · ")}
                {t.rating != null && <span><Star size={13} weight="fill" aria-label="Rating" />{t.rating.toFixed(1)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hasMore && state !== "error" && <button className={`button ${styles.more}`} disabled={state === "loading"} onClick={() => load(request.page + 1)}>
        <ArrowDown size={17} />Load more
      </button>}
    </>
  );
}
