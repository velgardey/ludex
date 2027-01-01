import { genreId, type BrowseQuery, type CatalogHit } from "@ludex/domain";

export type Filters = {
  media: BrowseQuery["media"] | "all";
  query: string;
  sort: NonNullable<BrowseQuery["sort"]>;
  genre: number[];
  excludeGenre: number[];
  yearFrom: string;
  yearTo: string;
  minRating: string;
  status?: BrowseQuery["status"];
  watchedExcluded: boolean;
  ownedExcluded: boolean;
  roleQuery: { actor: string; director: string; creator: string };
};

export const initial: Filters = {
  media: "all",
  query: "",
  sort: "popular",
  genre: [],
  excludeGenre: [],
  yearFrom: "",
  yearTo: "",
  minRating: "",
  watchedExcluded: false,
  ownedExcluded: false,
  roleQuery: { actor: "", director: "", creator: "" },
};

export function validate(filters: Filters) {
  const { yearFrom, yearTo, minRating } = filters;
  if (
    [yearFrom, yearTo].some(
      (year) => year && (!/^\d{4}$/.test(year) || +year < 1800 || +year > 3000),
    )
  )
    return "Enter four-digit years between 1800 and 3000.";
  if (yearTo && yearFrom > yearTo)
    return "End year must be after the start year.";
  if (!(+minRating >= 0 && +minRating <= 10))
    return "Use a rating between 0 and 10.";
}

export function browseRequest(
  f: Filters,
  region: string,
  page: number,
): BrowseQuery {
  const media = f.media === "all" ? "movie" : f.media;
  return {
    media,
    page,
    sort: f.sort,
    genre: f.genre,
    status: f.status,
    yearFrom: +f.yearFrom || undefined,
    yearTo: +f.yearTo || undefined,
    minRating: +f.minRating || undefined,
    region: media === "movie" ? region : undefined,
    actor: media !== "game" ? f.roleQuery.actor.trim() : undefined,
    director: media === "movie" ? f.roleQuery.director.trim() : undefined,
    creator: media === "show" ? f.roleQuery.creator.trim() : undefined,
  };
}

// Text search and mixed-media results do not support server-side sorting.
export function visibleTitles(
  hits: CatalogHit[],
  f: Filters,
  saved: Set<string>,
  watched: Set<string>,
) {
  const local = f.media === "all" || !!f.query.trim();
  const result = hits.filter((t) => {
    if (
      (f.watchedExcluded && watched.has(t.id)) ||
      (f.ownedExcluded && saved.has(t.id))
    )
      return false;
    const matches = (ids: number[]) =>
      t.genres?.some((name) => ids.includes(genreId(t.media, name) ?? -1));
    if (f.excludeGenre.length && matches(f.excludeGenre)) return false;
    if (!local) return true;
    return (
      (!f.genre.length || matches(f.genre)) &&
      (!f.yearFrom || (t.year ?? 0) >= +f.yearFrom) &&
      (!f.yearTo || (t.year ?? Infinity) <= +f.yearTo) &&
      (!+f.minRating || (t.rating ?? 0) >= +f.minRating)
    );
  });
  if (local) {
    if (f.sort === "rating")
      result.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    if (f.sort === "title")
      result.sort((a, b) => a.title.localeCompare(b.title));
    if (f.sort === "oldest")
      result.sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity));
    if (f.sort === "newest")
      result.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  }
  return result;
}
