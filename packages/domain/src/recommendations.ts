import type { CatalogHit, LibraryItem } from "./types.ts";

type Feature = { key: string; label: string; value: number };
type Example = { features: Feature[]; target: number };
type Weights = Map<string, number>;

const mediaLabels = { movie: "Film", show: "TV", game: "Game" };

function describe(title: CatalogHit): Feature[] {
  const genres = new Map<string, string>();
  for (const raw of title.genres ?? []) {
    const genre = raw.trim();
    if (genre) genres.set(genre.toLowerCase(), genre);
  }
  // Keep the total squared genre weight constant for multi-genre titles.
  const features = Array.from(genres, ([genre, label]) => ({
    key: `genre:${genre}`,
    label,
    value: 1 / Math.sqrt(genres.size),
  }));
  features.push({
    key: `media:${title.media}`,
    label: mediaLabels[title.media],
    value: 0.5,
  });
  if (title.year && Number.isInteger(title.year)) {
    const decade = Math.floor(title.year / 10) * 10;
    features.push({ key: `year:${decade}`, label: `${decade}s`, value: 0.25 });
  }
  return features;
}

function preference(item: LibraryItem) {
  const rating = item.rating;
  if (rating !== undefined && Number.isInteger(rating * 2) && rating >= 0.5 && rating <= 10)
    return Math.max(-1, (rating - 5.5) / 4.5);
  if (item.liked) return 1;
  if (item.state === "completed") return 0.25;
}

function contribution(weights: Weights, feature: Feature) {
  return (weights.get(feature.key) ?? 0) * feature.value;
}

// Ridge regression via full-batch gradient descent. The trace of XᵀX
// bounds its largest eigenvalue, giving a safe step even for small samples.
function fit(examples: Example[]): Weights {
  const weights: Weights = new Map();
  if (!examples.length) return weights;
  const penalty = 1;
  let trace = 0;
  for (const { features } of examples)
    for (const { value } of features) trace += value * value;

  const step = 1 / (trace + penalty);
  for (let iteration = 0; iteration < 64; iteration++) {
    const gradient: Weights = new Map();
    for (const { features, target } of examples) {
      const error = features.reduce(
        (sum, feature) => sum + contribution(weights, feature),
        -target,
      );
      for (const { key, value } of features)
        gradient.set(key, (gradient.get(key) ?? 0) + error * value);
    }
    for (const [key, derivative] of gradient) {
      const weight = weights.get(key) ?? 0;
      weights.set(key, weight - step * (derivative + penalty * weight));
    }
  }
  return weights;
}

export function recommendBacklog(
  library: readonly LibraryItem[],
  catalog: readonly CatalogHit[],
  discovery?: readonly CatalogHit[],
) {
  const byId = new Map(catalog.map((title) => [title.id, title]));
  const examples: Example[] = [];
  const candidates: CatalogHit[] = [];
  for (const item of library) {
    const title = byId.get(item.titleId);
    if (!title || item.archived) continue;
    const target = preference(item);
    if (target !== undefined) examples.push({ features: describe(title), target });
    if (!discovery && item.state === "planned") candidates.push(title);
  }

  if (discovery) {
    const seen = new Set(library.map(item => item.titleId));
    for (const title of discovery) {
      if (seen.has(title.id)) continue;
      candidates.push(title);
      seen.add(title.id);
    }
  }
  const fallback = discovery ? "Explore something new" : "In your backlog";
  const weights = fit(examples);
  const picks = candidates.map((title) => {
    let score = 0;
    let strongest = 0;
    let reason = fallback;
    for (const feature of describe(title)) {
      const effect = contribution(weights, feature);
      score += effect;
      if (effect > strongest) {
        strongest = effect;
        reason = `${feature.label} · Based on your history`;
      }
    }
    return { title, score, reason: score > 0 ? reason : fallback };
  });
  picks.sort((a, b) => b.score - a.score);
  return { trainingCount: examples.length, picks };
}
