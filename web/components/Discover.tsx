"use client";

import { useEffect, useRef, useState } from "react";
import { Check, MagnifyingGlass, Plus, X } from "@phosphor-icons/react";
import type { CatalogHit, DiscoveredUser, LudexClient } from "@ludex/client";
import { posterMotion } from "../posterMotion";
import { PremiereStage } from "./PremiereStage";
import { Artwork, Avatar } from "./Primitives";

const media = { All: undefined, Films: "movie", Series: "show", Games: "game", People: undefined } as const;
type Filter = keyof typeof media;
const labels = { movie: "Film", show: "Series", game: "Game" };

export function Discover({ client, catalog, people, signedIn, peopleOnly, artEnabled, onTitle, onProfile, follows, onFollow }: {
  client: LudexClient;
  catalog: CatalogHit[];
  people: DiscoveredUser[];
  signedIn: boolean;
  peopleOnly: boolean;
  artEnabled: boolean;
  onTitle: (title: CatalogHit) => void;
  onProfile: (user: DiscoveredUser) => void;
  follows: (user: DiscoveredUser) => boolean;
  onFollow: (user: DiscoveredUser) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>(peopleOnly && signedIn ? "People" : "All");
  const [titles, setTitles] = useState<CatalogHit[]>();
  const [members, setMembers] = useState<DiscoveredUser[]>();
  const [error, setError] = useState("");
  const [peopleError, setPeopleError] = useState(false);
  const [retry, setRetry] = useState(0);
  const query = text.trim();
  const showPeople = signedIn && (filter === "All" || filter === "People");
  const searchPeople = showPeople && !!query;

  useEffect(() => {
    if (filter === "People") return;
    let active = true;
    const timer = setTimeout(() => {
      client.searchCatalog({ text: query, media: media[filter] }).then(
        hits => { if (active) setTitles(hits); },
        () => { if (active) setError("Couldn’t load the catalog."); },
      );
    }, 280);
    return () => { active = false; clearTimeout(timer); };
  }, [client, query, filter, retry]);

  useEffect(() => {
    if (!searchPeople) return;
    let active = true;
    const timer = setTimeout(() => {
      client.discoverUsers(query).then(
        users => { if (active) setMembers(users); },
        () => { if (active) setPeopleError(true); },
      );
    }, 280);
    return () => { active = false; clearTimeout(timer); };
  }, [client, searchPeople, query, people, retry, filter]);

  function update(value: string, next: Filter) {
    setText(value);
    if (query === value.trim() && next === filter) return;
    setFilter(next);
    setTitles(undefined);
    setMembers(undefined);
    setPeopleError(false);
    setError("");
  }

  const hits = titles ?? catalog.filter(t =>
    (!media[filter] || media[filter] === t.media) && t.title.toLowerCase().includes(query.toLowerCase()));
  const profiles = searchPeople ? members : people;
  const retryButton = <button className="tiny-button" onClick={() => {
    setError(""); setPeopleError(false); setRetry(n => n + 1);
  }}>Try again</button>;

  return (
    <>
      {!signedIn && <PremiereStage mode="discover" artEnabled={artEnabled} catalog={catalog}
        onTitle={onTitle} onAction={() => input.current?.focus()} />}
      {signedIn && <header className="journal-heading">
        <h1>Explore <span>Ludex</span></h1>
      </header>}
      <div className="search-field">
        <MagnifyingGlass size={21} />
        <input ref={input} id="catalog-query" value={text} enterKeyHint="search"
          onChange={e => update(e.target.value, filter)}
          onKeyDown={e => {
            if (e.key === "Escape") update("", filter);
            if (e.key === "Enter") input.current?.blur();
          }}
          placeholder={filter === "People" ? "Search by display name" : signedIn ? "Find a title or a person" : "Find a film, series or game"}
          aria-label="Search catalog" />
        {text && <button aria-label="Clear search" onClick={() => { update("", filter); input.current?.focus(); }}><X size={18} /></button>}
      </div>
      <div className="content-toolbar">
        <div className="segmented search-tabs" role="group" aria-label="Search in">
          {(Object.keys(media) as Filter[]).filter(f => signedIn || f !== "People").map(f =>
            <button key={f} aria-pressed={filter === f} className={filter === f ? "selected" : ""}
              onClick={() => update(text, f)}>{f}</button>)}
        </div>
      </div>
      {filter !== "People" && <>
        {error ? <p role="alert">{error} {retryButton}</p> : !titles ? <p role="status">Searching the catalog…</p> :
          !hits.length && <p role="status" className="no-results">No matching titles. Try another name or format.</p>}
        <div className="discover-grid">
          {hits.map(t => (
            <button className="discover-title" {...posterMotion} onClick={() => onTitle(t)} key={t.id}>
              <Artwork title={t} />
              <strong>{t.title}</strong>
              <span>{[t.year, labels[t.media]].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
      </>}
      {showPeople && <section className="people-section">
        <div className="section-heading"><h2>Members</h2></div>
        {peopleError ? <p role="alert">Couldn’t load members. {retryButton}</p> :
          !profiles ? <p role="status">Finding members…</p> :
          !profiles.length && <p role="status">No members found. Try a different name.</p>}
        {profiles?.map(u => (
          <div className="person-row" key={u.id}>
            <button onClick={() => onProfile(u)}>
              <Avatar name={u.displayName} />
              <span><strong>{u.displayName}</strong><small>{u.bio || "Ludex member"}</small></span>
            </button>
            <button className="tiny-button" onClick={() => onFollow(u)}>
              {follows(u) ? <><Check size={13} /> Following</> : <><Plus size={13} /> Follow</>}
            </button>
          </div>
        ))}
      </section>}
    </>
  );
}
