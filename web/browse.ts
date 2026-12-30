import type { CatalogHit, MediaType } from "@ludex/client";

export { genres } from "@ludex/domain";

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
