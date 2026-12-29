"use client";
import { useContext, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import Image from "next/image";
import {
  ArrowUpRight,
  BookmarkSimple,
  ChatsCircle,
  Check,
  Play,
  Plus,
  Star,
  X,
} from "@phosphor-icons/react";
import type { CatalogHit, LudexClient, LibraryItem } from "@ludex/client";
import { Artwork, ArtworkEnabled } from "./Primitives";
import s from "./TitleDetails.module.css";

export type Credit = {
  role: "actor" | "director" | "creator";
  name: string;
  media: "movie" | "show";
};
type Props = {
  summary: CatalogHit;
  client: LudexClient;
  region: string;
  item?: LibraryItem;
  onClose: () => void;
  onResume: () => void;
  onCredit: (person: Credit) => void;
  onLog: (t: CatalogHit) => void;
  onReview: (t: CatalogHit) => void;
  onTalk: (t: CatalogHit) => void;
  onSave: (t: CatalogHit) => void;
};

function External({
  url,
  children,
}: {
  url?: string;
  children: React.ReactNode;
}) {
  if (
    !url ||
    !/^https:\/\/(?:[a-z0-9-]+\.)*(?:themoviedb\.org|imdb\.com|igdb\.com|youtube\.com|youtu\.be)\//i.test(
      url,
    )
  )
    return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children} <ArrowUpRight aria-hidden />
    </a>
  );
}

function Trailer({
  trailers,
}: {
  trailers: NonNullable<CatalogHit["trailers"]>;
}) {
  const [playing, play] = useState(0);
  const trailer = trailers[playing];
  const key = trailer.url.match(
    /^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&]|$)/,
  )?.[1];
  return (
    <section className={s.player}>
      {key && (
        <iframe
          title={trailer.name}
          src={`https://www.youtube-nocookie.com/embed/${key}?autoplay=1`}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
      <div>
        {trailers.length > 1 && (
          <select
            aria-label="Select trailer"
            value={playing}
            onChange={(e) => play(Number(e.target.value))}
          >
            {trailers.map((t, i) => (
              <option key={i} value={i}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <External url={trailer.url}>Watch on YouTube</External>
      </div>
    </section>
  );
}

function Availability({
  title,
  region,
}: {
  title: CatalogHit;
  region: string;
}) {
  const [country, choose] = useState(region.toUpperCase());
  const offer = title.watchProviders?.[country];
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const regions = [
    ...new Set([
      region.toUpperCase(),
      ...Object.keys(title.watchProviders ?? {}),
    ]),
  ]
    .filter((code) => /^[A-Z]{2}$/.test(code))
    .sort((a, b) => names.of(a)!.localeCompare(names.of(b)!));
  const kinds = {
    stream: "Subscription",
    free: "Free or with ads",
    rent: "Rent",
    buy: "Buy",
  };
  return (
    <section className={s.availability}>
      <div className={s.toolbar}>
        <h3>Where to watch</h3>
        <select
          aria-label="Streaming region"
          value={country}
          onChange={(e) => choose(e.target.value)}
        >
          {regions.map((code) => (
            <option key={code} value={code}>
              {names.of(code)}
            </option>
          ))}
        </select>
      </div>
      {offer ? (
        <div key={country} className={s.offers}>
          {(Object.keys(kinds) as (keyof typeof kinds)[]).map((kind) =>
            offer[kind]?.length ? (
              <div key={kind}>
                <b>{kinds[kind]}</b>
                <span>{offer[kind].join(" · ")}</span>
              </div>
            ) : null,
          )}
          <External url={offer.url}>See all providers</External>
        </div>
      ) : (
        <p>No listings available for this region.</p>
      )}
      <small>
        Availability from {title.watchAttribution || "JustWatch via TMDB"}
      </small>
    </section>
  );
}

function formatDate(t: CatalogHit) {
  if (!t.releaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(t.releaseDate))
    return t.year;
  return new Date(t.releaseDate).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
}

export function TitleDetails({
  summary,
  client,
  region,
  item,
  onClose,
  onTalk,
  onLog,
  onReview,
  onSave,
  onResume,
  onCredit,
}: Props) {
  const art = useContext(ArtworkEnabled);
  // Direct title links and hydrated library items already include the detail payload.
  const hydrated = !!(
    summary.watchProviders ||
    summary.ratings ||
    summary.trailers ||
    summary.cast
  );
  const [result, setResult] = useState<CatalogHit | null | undefined>(
    hydrated ? summary : undefined,
  );
  const [attempt, retry] = useState(0);
  const [playing, toggle] = useState(false);
  useEffect(() => {
    if (hydrated) return;
    let active = true;
    client.getTitle(summary.id).then(
      (t) => {
        if (active) setResult(t);
      },
      () => {
        if (active) setResult(null);
      },
    );
    return () => {
      active = false;
    };
  }, [client, summary.id, attempt, hydrated]);
  const t = result ? { ...summary, ...result } : summary;
  const media = t.media;
  const kind =
    media === "show" ? "series" : media === "movie" ? "film" : "game";
  const ratings = t.ratings?.length
    ? t.ratings
    : t.rating != null
      ? [
          {
            source: t.providerIds.tmdb
              ? "TMDB"
              : t.providerIds.igdb
                ? "IGDB"
                : "Rating",
            rating: t.rating,
            count: undefined,
          },
        ]
      : [];
  const facts = [
    formatDate(t),
    t.status,
    t.runtimeMinutes && `${t.runtimeMinutes} min`,
    t.seasonCount && `${t.seasonCount} season${t.seasonCount === 1 ? "" : "s"}`,
    t.episodeCount &&
      `${t.episodeCount} episode${t.episodeCount === 1 ? "" : "s"}`,
    t.originalLanguage &&
      /^[a-z]{2}$/i.test(t.originalLanguage) &&
      new Intl.DisplayNames(["en"], { type: "language" }).of(
        t.originalLanguage,
      ),
  ];
  const credit = (name: string, role: Credit["role"]) => {
    if (media !== "game") onCredit({ name, role, media });
  };
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className={s.sheet}>
          <Dialog.Close aria-label="Close" className={s.close}>
            <X size={22} />
          </Dialog.Close>
          <div className={s.hero}>
            <div aria-hidden className={s.scene}>
              <Artwork title={t} backdrop />
            </div>
            <div className={s.intro}>
              <div className={s.cover}>
                <Artwork title={t} />
              </div>
              <div>
                <span className={s.kind}>{kind}</span>
                <Dialog.Title>{t.title}</Dialog.Title>
                <Dialog.Description>
                  {facts.filter(Boolean).join(" · ") || kind}
                </Dialog.Description>
                <div className={s.tags}>
                  {t.genres?.map((g) => (
                    <span key={g}>{g}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className={s.body}>
            <div className={s.actions}>
              <button className="button" onClick={() => onLog(t)}>
                <Plus size={17} />
                Log{" "}
                {media === "show"
                  ? "episode"
                  : media === "game"
                    ? "session"
                    : "film"}
              </button>
              <button
                className="button secondary"
                onClick={() => onSave(t)}
                disabled={!!item}
              >
                {item ? <Check /> : <BookmarkSimple />}
                {item ? "In library" : "Save for later"}
              </button>
              <button className="button secondary" onClick={() => onReview(t)}>
                Write a review
              </button>
              {!!t.trailers?.length && (
                <button
                  className={s.play}
                  aria-expanded={playing}
                  onClick={() => toggle(!playing)}
                >
                  {playing ? <X /> : <Play weight="fill" />}
                  {playing ? "Close trailer" : "Play trailer"}
                </button>
              )}
            </div>
            {playing && t.trailers?.length ? (
              <Trailer trailers={t.trailers} />
            ) : null}
            {result === undefined && (
              <p role="status">Loading credits and availability…</p>
            )}
            {result === null && (
              <p role="alert">
                Couldn’t load all details.{" "}
                <button
                  className="text-button"
                  onClick={() => {
                    setResult(undefined);
                    retry((n) => n + 1);
                  }}
                >
                  Try again
                </button>
              </p>
            )}
            <div className={s.ratings}>
              {ratings.map((r) => (
                <span key={r.source}>
                  {r.source} <Star weight="fill" />{" "}
                  <strong>{r.rating.toFixed(1)}</strong>/10{" "}
                  {r.count ? (
                    <small>({r.count.toLocaleString("en")})</small>
                  ) : null}
                </span>
              ))}
              {/^tt\d+$/.test(t.providerIds.imdb ?? "") && (
                <External
                  url={`https://www.imdb.com/title/${t.providerIds.imdb}/`}
                >
                  IMDb
                </External>
              )}
              <External url={t.igdbUrl}>IGDB</External>
            </div>
            {t.synopsis && <p className={s.synopsis}>{t.synopsis}</p>}
            <dl className={s.credits}>
              {(
                [
                  ["Directed by", t.directors, "director"],
                  ["Created by", t.creators, "creator"],
                  ["Developer", t.developers],
                  ["Publisher", t.publishers],
                ] as const
              ).map(([label, names, role]) =>
                names?.length ? (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {role &&
                      media !== "game" &&
                      (role === "creator") === (media === "show")
                        ? names.map((n) => (
                            <button key={n} onClick={() => credit(n, role)}>
                              {n} <ArrowUpRight />
                            </button>
                          ))
                        : names.join(", ")}
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
            <div className={s.shortcuts}>
              <button className="talk-about" onClick={() => onTalk(t)}>
                <ChatsCircle size={22} /> Chat about this {kind}{" "}
                <ArrowUpRight size={17} />
              </button>
              {(item?.state === "active" || item?.state === "paused") && (
                <button className="journal-question" onClick={onResume}>
                  Where did I leave off?
                </button>
              )}
            </div>
            {media === "game" ? (
              <section>
                <h3>Play on</h3>
                <div className={s.tags}>
                  {(t.platforms?.length
                    ? t.platforms
                    : [t.platform || "Platforms not listed"]
                  ).map((p) => (
                    <span key={p}>{p}</span>
                  ))}
                </div>
              </section>
            ) : (
              result && <Availability title={t} region={region} />
            )}
            {!!t.cast?.length && media !== "game" && (
              <section>
                <h3>Cast</h3>
                <div className={s.cast}>
                  {t.cast.map((person, i) => (
                    <button
                      key={i}
                      onClick={() => credit(person.name, "actor")}
                      aria-label={`Browse ${person.name} titles`}
                    >
                      <span>
                        {person.name.slice(0, 1)}
                        {art && person.photo && (
                          <Image
                            src={person.photo}
                            alt=""
                            fill
                            unoptimized
                            onError={(e) => {
                              e.currentTarget.style.visibility = "hidden";
                            }}
                          />
                        )}
                      </span>
                      <b>{person.name}</b>
                      <small>{person.character}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {!!t.reviews?.length && (
              <section>
                <h3>Reviews on TMDB</h3>
                <small>Open a review to read it. Spoilers may follow.</small>
                {t.reviews.map((r, i) => (
                  <details key={i} className={s.review}>
                    <summary>
                      {r.author} {r.rating != null && ` · ${r.rating}/10`}
                    </summary>
                    <p>{r.text}</p>
                    <External url={r.url}>Full review</External>
                  </details>
                ))}
              </section>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
