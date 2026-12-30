import type { MediaType } from "./types.ts";

// TMDB movie and TV discovery use distinct genre IDs. Games use IGDB IDs.
const common = {
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Mystery: 9648,
  Western: 37,
};
export const genres: Record<MediaType, Record<string, number>> = {
  movie: {
    ...common,
    Action: 28,
    Adventure: 12,
    Fantasy: 14,
    History: 36,
    Horror: 27,
    Music: 10402,
    Romance: 10749,
    "Science fiction": 878,
    "TV movie": 10770,
    Thriller: 53,
    War: 10752,
  },
  show: {
    ...common,
    "Action & Adventure": 10759,
    Kids: 10762,
    News: 10763,
    Reality: 10764,
    "Sci-Fi & Fantasy": 10765,
    Soap: 10766,
    Talk: 10767,
    "War & Politics": 10768,
  },
  game: {
    "Point-and-click": 2,
    Adventure: 31,
    Arcade: 33,
    "Card & Board Game": 35,
    Fighting: 4,
    "Hack and slash": 25,
    Indie: 32,
    MOBA: 36,
    Music: 7,
    Pinball: 30,
    Platform: 8,
    Puzzle: 9,
    Quiz: 26,
    Racing: 10,
    "Real Time Strategy": 11,
    "Role-playing": 12,
    Shooter: 5,
    Simulator: 13,
    Sport: 14,
    Strategy: 15,
    Tactical: 24,
    "Turn-based strategy": 16,
    "Visual Novel": 34,
  },
};
// IGDB includes aliases in some genre labels.
export function genreId(media: MediaType, label: string) {
  const normalized = label
    .split("/")[0]
    .replace(/\s*\([^)]+\)$/, "")
    .trim()
    .toLowerCase();
  return Object.entries(genres[media]).find(
    ([name]) => name.toLowerCase() === normalized,
  )?.[1];
}

export function ratingLabel(source: string, rating: number) {
  if (source === "Rotten Tomatoes") return Math.round(rating * 10) + "%";
  if (source === "Metacritic") return Math.round(rating * 10) + "/100";
  return rating.toFixed(1) + "/10";
}
