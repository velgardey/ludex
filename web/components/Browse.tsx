"use client";
import { posterMotion } from "../posterMotion";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, BookmarkSimple, CaretDown, Check, FilmSlate, GameController, MagnifyingGlass, SlidersHorizontal, Star, Television, X } from "@phosphor-icons/react";
import type { BrowseQuery, CatalogHit, LibraryItem, LudexClient } from "@ludex/client";
import { genreId, recommendBacklog } from "@ludex/domain";
import { genres, languages, mergeTitles, networks, platforms, quickGenres, regions, sortChoices, statuses, toggleId } from "../browse";
import { Artwork } from "./Primitives";
import styles from "./Browse.module.css";

type Props = {
  owner?: string;
  initialQuery?: BrowseQuery;
  client: LudexClient;
  catalog: CatalogHit[];
  library: LibraryItem[];
  onSave?: (title: CatalogHit) => void;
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
  const [search, setSearch] = useState("");
  const term = search.trim();
  const searchInput = useRef<HTMLInputElement>(null);
  const [allGenres, setAllGenres] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [exclude, setExclude] = useState<number[]>([]);
  const [personal, setPersonal] = useState(false);
  const [storageMessage,setStorageMessage] = useState("");
  const storageKey = "ludex:browse:"+props.owner+":"+query.media;
  function remember() {
    try {
      localStorage.setItem(storageKey,JSON.stringify({query,exclude,personal,hideSaved}));
      setStorageMessage("Filters saved on this device.");
    } catch {setStorageMessage("Could not save filters on this device.")}
  }
  function restore() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (!data || data.query?.media !== query.media || !Array.isArray(data.exclude)) throw new Error();
      setQuery(data.query);setExclude(data.exclude);setPersonal(!!data.personal);setHideSaved(!!data.hideSaved);
      setStorageMessage("Saved filters applied.");
    } catch {setStorageMessage("No saved filters for this format.")}
  }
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
  const moreCount = active.length + Number(hideSaved) + exclude.length + Number(personal);
  const update = (changes: Partial<BrowseQuery>) => setQuery({ ...query, ...changes });
  const toggleGenre = (id: number) => {
    setExclude(prev=>prev.filter(g=>g!==id));
    update({ genre: toggleId(genre, id) });
  };
  const reset = () => {
    setQuery({ media });
    setHideSaved(false);setPersonal(false);setExclude([]);setStorageMessage("");
  };
  return (
    <section aria-labelledby="browse-heading" className={styles.browse}>
      <div className={styles.heading}>
        <h1 id="browse-heading">Browse <span>the catalog</span></h1>
        <div className={styles.formats} role="group" aria-label="Format">
          {formats.map(([id, label, Icon]) => (
            <button key={id} aria-pressed={media === id}
              onClick={() => {
                if (media !== id) { setQuery({ media: id, yearFrom, yearTo, minRating, sort }); setExclude([]);setStorageMessage(""); }
              }}>
              <Icon size={19} weight={media === id ? "fill" : "regular"} />{label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.controls}>
        <div className={styles.fields}>
          <div className={styles.search}>
            <MagnifyingGlass size={18} aria-hidden />
            <input ref={searchInput} aria-label="Find a title" placeholder={`Search ${formats.find(([id]) => id === media)?.[1].toLowerCase()}`}
              maxLength={120} value={search} onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === "Escape" && search) { e.stopPropagation(); setSearch(""); } }} />
            {search && <button aria-label="Clear search" onClick={() => { setSearch(""); searchInput.current?.focus(); }}><X size={18} /></button>}
          </div>
          {!term && <>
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
          </>}
        </div>
        <div hidden={!!term}>
        <div className={styles.genres} data-expanded={allGenres} role="group" aria-label="Quick genres">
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
          <Field label="Exclude genre" value="" onChange={v=>{
            const id=Number(v);setExclude([...exclude,id]);update({genre:genre.filter(g=>g!==id)});
          }}>
            <option value="" disabled>Choose a genre</option>
            {Object.entries(genres[media]).map(([name,id])=><option value={id} key={id} disabled={exclude.includes(id)}>{name}</option>)}
          </Field>
          {props.owner && <label className={styles.hide}><input type="checkbox" checked={personal} onChange={e=>setPersonal(e.target.checked)}/>For you · new titles</label>}
          {props.owner && <label className={styles.hide}>
            <input type="checkbox" checked={hideSaved} onChange={e => setHideSaved(e.target.checked)} />
            Hide my library
          </label>}
          </div>
          {props.owner && <div className={styles.tags}>
            <button onClick={remember}>Save these filters</button>
            <button onClick={restore}>Use saved filters</button>
            <button onClick={()=>{try{localStorage.removeItem(storageKey);setStorageMessage("Saved filters deleted.")}catch{setStorageMessage("Storage unavailable.")}}}>Forget saved filters</button>
            <span role="status">{storageMessage}</span>
          </div>}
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
            {exclude.map(id=><button key={"excluded-"+id} onClick={()=>setExclude(exclude.filter(g=>g!==id))}>Exclude {choiceName(genres[media],id)} <X size={14}/></button>)}
            {personal && <button onClick={()=>setPersonal(false)}>For you · new titles <X size={14}/></button>}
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
      </div>
      <div hidden={!!term}>
        <Results key={JSON.stringify(query)} {...props} query={query} hideSaved={hideSaved} exclude={exclude} personal={personal} />
      </div>
      {term && <Results key={media + ":" + term} {...props} query={query} term={term} hideSaved={false} exclude={[]} personal={false} />}
    </section>
  );
}

function Results({ client, query, library, catalog, onTitle, onSave, owner, hideSaved, exclude, personal, term }: Props & { term?: string; exclude: number[]; personal:boolean; query: BrowseQuery; hideSaved: boolean }) {
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [request, setRequest] = useState({ page: 1 });
  useEffect(() => {
    let current = true;
    if (term) {
      const timer = setTimeout(() => {
        client.searchCatalog({ text: term, media: query.media }).then(results => {
          if (!current) return;
          setHits(results);
          setState("ready");
        }).catch(() => { if (current) setState("error"); });
      }, 250);
      return () => { current = false; clearTimeout(timer); };
    }
    client.browseCatalog({ ...query, page: request.page }).then(result => {
      if (!current) return;
      setHits(prev => mergeTitles(request.page === 1 ? [] : prev, result.hits));
      setHasMore(result.hasMore);
      setState("ready");
    }).catch(() => {
      if (current) setState("error");
    });
    return () => { current = false; };
  }, [client, query, request, term]);

  const saved = new Set(library.filter(t => !t.archived).map(t => t.titleId));
  const known = new Set(library.map(t => t.titleId));
  const preview = !term && state === "error" && request.page === 1 && !Object.keys(query).some(key => key !== "media" && query[key as keyof BrowseQuery] !== undefined);
  const source = preview ? catalog.filter(t => t.media === query.media) : hits;
  const [skipped, setSkipped] = useState<string[]>([]);
  const ranked = useMemo(()=>personal ? recommendBacklog(library,catalog,source) : null,[personal,library,catalog,source]);
  const reasons = new Map(ranked?.picks.map(p=>[p.title.id,p.reason]));
  const visible = (ranked ? ranked.picks.map(p=>p.title) : source).filter(t =>
    !(personal && skipped.includes(t.id)) && !(hideSaved && saved.has(t.id)) && !t.genres?.some(name=>exclude.includes(genreId(t.media,name)??-1)));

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
          term ? "No matches. Try a different spelling or format." :
          hits.length ? "No matches in the loaded titles. Change a filter or load more." :
          hasMore ? "No matches on these pages. Load more to keep looking." :
          "No matches. Try removing a filter or widening the year range."}
      </div>
      {ranked && <div className={styles.summary}>
        <span>{ranked.trainingCount ? "Ranked from your history" : "Rate or finish a title to personalize these picks"}</span>
        {skipped.length > 0 && <button onClick={() => setSkipped([])}>Restore skipped titles ({skipped.length})</button>}
      </div>}
      <ul className={styles.grid}>
        {state === "loading" && request.page === 1 && Array.from({length: 6}, (_, i) =>
          <li key={i} className={styles.skeleton} aria-hidden />)}
        {visible.map(t => (
          <li key={t.id}>
            <button className={styles.title} {...posterMotion} onClick={() => onTitle(t)}>
              <div className={styles.poster} data-browse-cover>
                <div aria-hidden="true"><Artwork title={t} /></div>
                {saved.has(t.id) && <span className={styles.saved}><BookmarkSimple size={16} weight="fill" aria-label="In library" /></span>}
              </div>
              <strong>{t.title}</strong>
              {ranked && <span className={styles.meta}>{reasons.get(t.id)}</span>}
              <span className={styles.meta}>
                {[t.year, t.genres?.[0] ?? t.platform].filter(Boolean).join(" · ")}
                {t.rating != null && <span><Star size={13} weight="fill" aria-label="Rating" />{t.rating.toFixed(1)}</span>}
              </span>
            </button>
            {owner && onSave && !known.has(t.id) &&
              <button className={styles.bookmark} onClick={() => onSave(t)} aria-label={`Save for later · ${t.title}`} title="Save for later">
                <BookmarkSimple size={20} weight="bold" />
              </button>}
            {ranked && <button className={styles.skip} aria-label={"Skip " + t.title + " for now"}
              onClick={() => setSkipped(ids => [...ids, t.id])}>Skip for now</button>}
          </li>
        ))}
      </ul>
      {hasMore && state !== "error" && <button className={`button ${styles.more}`} disabled={state === "loading"} onClick={() => load(request.page + 1)}>
        <ArrowDown size={17} />Load more
      </button>}
    </>
  );
}
