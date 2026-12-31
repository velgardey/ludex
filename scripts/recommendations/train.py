"""Train an offline ratings model on timestamped feedback and Ludex-style metadata."""
import argparse
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["title_prior", "user_prior", "genre_affinity", "title_count", "user_count"]


def load_csv(directory):
    ratings = pd.read_csv(directory / "ratings.csv", dtype={"user_id": str, "title_id": str})
    titles = pd.read_csv(directory / "titles.csv", dtype={"title_id": str})
    ratings = ratings[["user_id", "title_id", "rated_at", "rating"]].copy()
    titles = titles[["title_id", "media", "genres"]].copy()
    ratings["rated_at"] = pd.to_datetime(ratings["rated_at"], utc=True, errors="raise")
    ratings["rating"] = pd.to_numeric(ratings["rating"], errors="raise")
    if ratings.isna().any().any() or not ratings["rating"].between(0.5, 10).all():
        raise ValueError("Ratings need IDs, UTC timestamps, and scores between 0.5 and 10.")
    if titles["title_id"].isna().any() or titles["title_id"].duplicated().any():
        raise ValueError("Each title needs one unique ID.")
    if not titles["media"].isin(["movie", "show", "game"]).all():
        raise ValueError("Media must be movie, show, or game.")
    if not ratings["title_id"].isin(titles["title_id"]).all():
        raise ValueError("Every rating must have a matching title.")
    ratings = ratings.sort_values("rated_at", kind="stable").drop_duplicates(["user_id", "title_id"])
    titles["genre"] = titles["genres"].fillna("").map(
        lambda genres: sorted({g.strip().lower() for g in genres.split("|") if g.strip()})
    )
    return ratings.reset_index(drop=True), titles


def features(history, targets, titles):
    prior = history["rating"].mean()
    X = targets.copy()
    for column, prefix in [("title_id", "title"), ("user_id", "user")]:
        stats = history.groupby(column)["rating"].agg(["sum", "count"])
        count = X[column].map(stats["count"]).fillna(0)
        X[prefix + "_prior"] = (X[column].map(stats["sum"]).fillna(0) + 10 * prior) / (count + 10)
        X[prefix + "_count"] = np.log1p(count)

    genres = titles[["title_id", "genre"]]
    centered = history.assign(residual=history["rating"] - history.groupby("user_id")["rating"].transform("mean"))
    preferences = centered.merge(genres, on="title_id").explode("genre").dropna(subset=["genre"])
    summaries = preferences.groupby(["user_id", "genre"])["residual"].agg(["sum", "count"])
    summaries["affinity"] = summaries["sum"] / (summaries["count"] + 5)
    target_genres = X[["user_id", "title_id"]].assign(row=X.index)
    target_genres = target_genres.merge(genres, on="title_id").explode("genre")
    target_genres = target_genres.join(summaries["affinity"], on=["user_id", "genre"])
    X["genre_affinity"] = target_genres.groupby("row")["affinity"].mean().reindex(X.index).fillna(0)
    return X


def measure(rows, scores):
    ranked = rows.assign(score=scores)
    errors = mean_absolute_error(rows["rating"], scores)
    ndcg = []
    for _, group in ranked.groupby("user_id"):
        relevance = group["rating"].ge(8)
        if len(group) < 6 or not relevance.any() or relevance.all():
            continue
        top = group.sort_values(["score", "title_id"], ascending=[False, True]).head(5)
        weights = 1 / np.log2(np.arange(2, 7))
        ideal = weights[:min(int(relevance.sum()), 5)].sum()
        ndcg.append(float(weights @ top["rating"].ge(8).to_numpy() / ideal))
    ranking = f"{np.mean(ndcg):.4f}" if ndcg else "n/a"
    print(f"MAE {errors:.4f} | NDCG@5 {ranking} ({len(ndcg)} eligible users)")


def train(directory, artifact):
    ratings, titles = load_csv(directory)
    if len(ratings) < 10:
        raise ValueError("Provide at least ten distinct user–title ratings to run the exercise.")
    # Select global time boundaries and keep all equal timestamps on one side.
    cuts = [ratings["rated_at"].quantile(f, interpolation="higher")
            for f in (0.20, 0.40, 0.60, 0.80, 0.90)]
    if len(set(cuts)) != len(cuts) or ratings["rated_at"].min() == cuts[0]:
        raise ValueError("Provide more ratings spread across time.")
    folds = []
    for index, start in enumerate(cuts):
        end = cuts[index + 1] if index + 1 < len(cuts) else None
        before = ratings["rated_at"] < start
        inside = ~before if end is None else (~before & (ratings["rated_at"] < end))
        folds.append(features(ratings[before], ratings[inside], titles))
    training = pd.concat(folds[:-2])
    valid, test = folds[-2:]
    print(f"Training rows {len(training)} | validation {len(valid)} | test {len(test)}")
    print("Validation models")
    best_alpha = None
    best_error = float("inf")
    for alpha in (1., 10., 100.):
        model = make_pipeline(StandardScaler(), Ridge(alpha=alpha))
        model.fit(training[FEATURES], training["rating"])
        predicted = model.predict(valid[FEATURES]).clip(0.5, 10)
        print(f"Ridge alpha {alpha:g}", end=" | ")
        measure(valid, predicted)
        error = mean_absolute_error(valid["rating"], predicted)
        if error < best_error:
            best_error, best_alpha = error, alpha
    fitting_rows = pd.concat([training, valid])
    model = make_pipeline(StandardScaler(), Ridge(alpha=best_alpha))
    model.fit(fitting_rows[FEATURES], fitting_rows["rating"])
    print(f"Test since {cuts[-1]} (selected alpha {best_alpha:g} by validation MAE)")
    print("Title prior", end=" | ")
    measure(test, test["title_prior"])
    print("Genre baseline", end=" | ")
    measure(test, (test["user_prior"] + test["genre_affinity"]).clip(0.5, 10))
    print("Trained ridge", end=" | ")
    measure(test, model.predict(test[FEATURES]).clip(0.5, 10))
    print("Learned weights per standard deviation")
    for name, weight in zip(FEATURES, model[-1].coef_, strict=True):
        print(f"  {name}: {weight:+.3f}")
    if artifact:
        artifact.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump({
            "model": model,
            "features": FEATURES,
            "test_start_utc": str(cuts[-1]),
            "task": "offline_explicit_rating_benchmark_v1",
        }, artifact)
        print(f"Saved {artifact}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory with ratings.csv and titles.csv")
    parser.add_argument("--artifact", type=Path, help="Optional model output. Keep it outside the repository.")
    args = parser.parse_args()
    train(args.directory, args.artifact)
