import type { CatalogHit, MediaType } from "@ludex/client";

// TMDB movie and TV discovery use distinct genre IDs. Games use IGDB IDs.
const common = {
  Animation: 16, Comedy: 35, Crime: 80, Documentary: 99,
  Drama: 18, Family: 10751, Mystery: 9648, Western: 37,
};
export const genres: Record<MediaType, Record<string, number>> = {
  movie: {
    ...common, Action: 28, Adventure: 12, Fantasy: 14, History: 36,
    Horror: 27, Music: 10402, Romance: 10749, "Science fiction": 878,
    "TV movie": 10770, Thriller: 53, War: 10752,
  },
  show: {
    ...common, "Action & Adventure": 10759, Kids: 10762, News: 10763,
    Reality: 10764, "Sci-Fi & Fantasy": 10765, Soap: 10766, Talk: 10767,
    "War & Politics": 10768,
  },
  game: {
    Adventure: 31, Arcade: 33, "Card & Board Game": 35, Fighting: 4,
    "Hack and slash": 25, Indie: 32, MOBA: 36, Music: 7, Pinball: 30,
    Platform: 8, Puzzle: 9, Quiz: 26, Racing: 10, "Real Time Strategy": 11,
    "Role-playing": 12, Shooter: 5, Simulator: 13, Sport: 14,
    Strategy: 15, Tactical: 24, "Turn-based strategy": 16, "Visual Novel": 34,
  },
};
export const platforms = {
  PC: 6, "PlayStation 5": 167, "PlayStation 4": 48, "Xbox Series X|S": 169,
  "Xbox One": 49, "Nintendo Switch": 130, "Nintendo Switch 2": 508,
  "Nintendo 64": 4, Mac: 14, Linux: 3, iOS: 39, Android: 34,
};
export const languages = {
  Arabic: "ar", Chinese: "zh", English: "en", French: "fr", German: "de",
  Hindi: "hi", Italian: "it", Japanese: "ja", Korean: "ko", Portuguese: "pt",
  Russian: "ru", Spanish: "es", Swedish: "sv", Tamil: "ta", Turkish: "tr",
};
export const sortChoices = {
  popular: "Most popular", rating: "Highest rated", newest: "Newest first",
  oldest: "Oldest first", title: "Title A–Z",
};
export function mergeTitles(previous: CatalogHit[], next: CatalogHit[]) {
  return [...new Map([...previous, ...next].map(t => [t.id, t])).values()];
}
export const regions = {
  Australia: "AU", Brazil: "BR", Canada: "CA", China: "CN", France: "FR",
  Germany: "DE", India: "IN", Italy: "IT", Japan: "JP", Mexico: "MX",
  "South Korea": "KR", Spain: "ES", "United Kingdom": "GB", "United States": "US",
};

// TMDB network IDs, distinct from streaming availability provider IDs.
export const networks = {
  ABC: 2, AMC: 174, "Apple TV": 2552, "BBC One": 4, "BBC Two": 332,
  CBS: 16, "Disney+": 2739, FX: 88, HBO: 49, Hulu: 453, NBC: 6,
  Netflix: 213, "Prime Video": 1024,
};

export const quickGenres: Record<MediaType, string[]> = {
  movie: ["Action", "Comedy", "Drama", "Horror", "Romance", "Science fiction"],
  show: ["Drama", "Comedy", "Mystery", "Animation", "Crime", "Sci-Fi & Fantasy"],
  game: ["Adventure", "Role-playing", "Indie", "Strategy", "Puzzle", "Shooter"],
};

export const statuses = {
  ongoing: "Ongoing", finished: "Finished",
  upcoming: "Upcoming", released: "Released",
};

export function toggleId(values: number[], id: number) {
  if (!values.includes(id)) return [...values, id];
  return values.length === 1 ? undefined : values.filter(value => value !== id);
}
