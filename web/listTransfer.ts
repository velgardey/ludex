import type { CatalogHit } from "@ludex/domain";

export type ListRow = {
  title: string;
  year?: number;
  media?: string;
  imdb?: string;
  tmdb?: string;
  igdb?: string;
  rank?: number;
};

const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
const normalized = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

function csvRows(source: string) {
  const records: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i <= source.length; i++) {
    const c = source[i] ?? "\n";
    if (quoted && c === '"' && source[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field)) {
      quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n" || c === "\r")) {
      row.push(field.trim());
      field = "";
      if (c !== ",") {
        if (row.some(Boolean)) records.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw new Error("The CSV ends inside a quoted field.");
  return records;
}

function media(value: string) {
  switch (key(value)) {
    case "":
      return undefined;
    case "movie":
    case "film":
    case "tvmovie":
    case "short":
      return "movie";
    case "tv":
    case "show":
    case "series":
    case "tvseries":
    case "tvminiseries":
      return "show";
    case "game":
    case "videogame":
      return "game";
    default:
      return value;
  }
}

function readCsv(source: string) {
  const records = csvRows(source);
  // Letterboxd custom lists include a separate metadata table above Position.
  const letterboxd = records[0]?.[0].startsWith("Letterboxd list export");
  const offset = letterboxd
    ? records.findIndex((row) => key(row[0]) === "position")
    : 0;
  const columns = records[offset]?.map(key) ?? [];
  if (!columns.includes("title") && !columns.includes("name"))
    throw new Error("Choose a list CSV with a Title or Name column.");
  const metadata = records[1]?.map(key) ?? [];
  const title = letterboxd ? records[2]?.[metadata.indexOf("name")] : undefined;
  const description = letterboxd
    ? records[2]?.[metadata.indexOf("description")]
    : undefined;
  const rows = records.slice(offset + 1).map((row) => {
    const get = (...keys: string[]) =>
      keys.map((k) => row[columns.indexOf(k)]).find(Boolean);
    return {
      title: get("title", "name") ?? "",
      year: Number(get("year", "releaseyear")) || undefined,
      media: media(
        get("titletype", "type", "media") ??
          (letterboxd || columns.includes("letterboxduri") ? "movie" : ""),
      ),
      imdb: get("const", "imdbid", "imdb"),
      tmdb: get("tmdbid", "tmdb"),
      igdb: get("igdbid", "igdb"),
      rank: Number(get("position", "rank")),
    };
  });
  return { title, description, rows };
}

function readJson(source: string) {
  const data = JSON.parse(source);
  const items: unknown = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(items))
    throw new Error("Choose a Trakt list or an array of titles.");
  const rows: ListRow[] = items.map((entry) => {
    const work = entry?.movie ?? entry?.show ?? entry;
    const title = work?.title ?? work?.name;
    return {
      title: typeof title === "string" ? title.trim() : "",
      year: Number(work?.year) || undefined,
      media: media(
        String(
          entry?.type ?? (entry?.movie ? "movie" : entry?.show ? "show" : ""),
        ),
      ),
      imdb: work?.ids?.imdb,
      tmdb: work?.ids?.tmdb?.toString(),
      igdb: work?.ids?.igdb?.toString(),
      rank: Number(entry?.rank ?? entry?.position),
    };
  });
  return {
    title: typeof data.name === "string" ? data.name : undefined,
    description:
      typeof data.description === "string" ? data.description : undefined,
    rows,
  };
}

export function parseList(source: string, fileName = "") {
  const text = source.trim();
  const list = /^[{[]/.test(text) ? readJson(text) : readCsv(text);
  if (!list.rows.some((row) => row.title))
    throw new Error(
      "No titles found. Choose a list containing films, shows or games.",
    );
  if (list.rows.every((row) => Number.isInteger(row.rank)))
    list.rows.sort((a, b) => a.rank! - b.rank!);
  return {
    title:
      list.title ||
      fileName.replace(/\.(csv|json)$/i, "").replace(/[_-]/g, " "),
    description: list.description ?? "",
    rows: list.rows,
  };
}

/** Provider responses and older exports use different keys for the same ID. */
export function listProviderIds(hit: CatalogHit) {
  const ids = hit.providerIds ?? {};
  return {
    imdb: ids.imdb ?? ids["imdb:title"],
    tmdb: hit.media === "game" ? undefined :
      ids.tmdb ?? ids[hit.media === "show" ? "tmdb:tv" : "tmdb:movie"],
    igdb: hit.media === "game" ? ids.igdb ?? ids["igdb:game"] : undefined,
  };
}

export function matchListRow(row: ListRow, catalog: CatalogHit[]) {
  const candidates = catalog.filter(
    (hit) => !row.media || hit.media === row.media,
  );
  const compatible = candidates.filter((hit) => {
    const ids = listProviderIds(hit);
    return (
      (!row.imdb || !ids.imdb || ids.imdb === row.imdb) &&
      (!row.tmdb || (hit.media !== "game" && (!ids.tmdb || ids.tmdb === row.tmdb))) &&
      (!row.igdb || (hit.media === "game" && (!ids.igdb || ids.igdb === row.igdb)))
    );
  });
  const exact = compatible.filter((hit) => {
    const ids = listProviderIds(hit);
    return (row.imdb && row.imdb === ids.imdb) ||
      (row.tmdb && row.media && row.tmdb === ids.tmdb) ||
      (row.igdb && row.igdb === ids.igdb);
  });
  const matches = exact.length
    ? exact
    : compatible.filter(
        (hit) =>
          normalized(hit.title) === normalized(row.title) &&
          (!row.year || row.year === hit.year),
      );
  return matches.length === 1 ? matches[0].id : "";
}
