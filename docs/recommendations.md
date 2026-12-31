# Learn to train a recommender with Ludex

## What Ludex does today

The web and Android library screens both call [recommendBacklog](../packages/domain/src/recommendations.ts) whenever the library or catalog changes. The function joins the account's library to catalog entries by title ID, skips archived entries and entries with missing metadata, and fits a ridge regression in memory. Each training title contributes one signal. An explicit 0.5–10 rating takes priority, followed by a like (+1) and a completion (+0.25). Ratings from 1 to 10 map linearly to −1 through +1, and 0.5 also maps to −1.

The input features are genres with a normalized combined weight, media type with weight 0.5, and release decade with weight 0.25. The optimizer takes 64 gradient steps with a ridge penalty of 1. It ranks planned, unrated, unliked titles and surfaces up to three. History updates affect the next ranking. With no examples, it preserves library order. The score is relative and the explanation names the strongest positive feature contribution.

The underlying [catalog](../apps/backend/internal/core/catalog.go) gets films and series from TMDB and games from IGDB, with a PostgreSQL cache. Search and Browse query providers for catalog results. The catalog cache covers titles Ludex has fetched. The library screens also fetch metadata for missing library IDs. Neither Browse nor the library uses a shared model trained across accounts. Luna uses separate lexical and optional Azure embedding retrieval for chat context. The current ranker uses no chat or note text. Run `pnpm test:domain` to see how the tests check that a genre preference changes a ranking.

## Exercise 1 — Train from timestamped ratings

This exercise fits a pooled model that predicts a rating out of 10. Ranking candidate titles by that prediction is a first step toward recommendations. It uses the same sorts of inputs Ludex already has. Train locally in Python. The app keeps using the existing ranker.

From the repository root, install the dependencies in a virtual environment.

```sh
python3 -m venv /tmp/ludex-rec-venv
. /tmp/ludex-rec-venv/bin/activate
python -m pip install numpy pandas scikit-learn joblib
mkdir -p /tmp/ludex-rec-data
```

The trainer takes two CSVs.

```csv
user_id,title_id,rated_at,rating
u01,tmdb:movie:550,2026-01-04T19:00:00Z,8.5
u01,igdb:game:1942,2026-02-08T18:00:00Z,9
u02,tmdb:movie:550,2026-02-19T21:30:00Z,6.5
```

```csv
title_id,media,genres
tmdb:movie:550,movie,Drama|Thriller
igdb:game:1942,game,Role-playing|Adventure
```

Save these as `ratings.csv` and `titles.csv`. The rows illustrate the schema. Use more ratings over several dates to populate every split. Use a stable pseudonym per participant, the canonical catalog ID, and the time the rating was recorded. Keep ratings in the app's ten-point scale and leave missing ratings out of the file. The exercise uses first ratings and drops reratings for the same pair. For the learning exercise you can manually transcribe a few real ratings from your own journal. A useful shared evaluation needs multiple participants and enough varied ratings per test window.

### Reproduce the example with MovieLens

[MovieLens 100K](https://grouplens.org/datasets/movielens/100k/) is a research dataset of timestamped film ratings. Acknowledge GroupLens, follow the bundled usage license and obtain permission for commercial use. The exercise uses rating and genre files, without demographics. Keep this dataset and its artifacts outside the repository.

```sh
curl -fL https://files.grouplens.org/datasets/movielens/ml-100k.zip \
  -o /tmp/ludex-rec-data/ml-100k.zip
unzip -oq /tmp/ludex-rec-data/ml-100k.zip -d /tmp/ludex-rec-data
python - <<'PY'
from pathlib import Path
import pandas as pd

dest = Path("/tmp/ludex-rec-data")
source = dest / "ml-100k"
ratings = pd.read_csv(source / "u.data", sep="\t", header=None,
                      names=["user_id", "title_id", "rating", "rated_at"])
ratings["rating"] *= 2  # Five stars maps to ten Ludex points.
ratings["rated_at"] = pd.to_datetime(ratings["rated_at"], unit="s", utc=True)
ratings.to_csv(dest / "ratings.csv", index=False)
genres = pd.read_csv(source / "u.genre", sep="|", header=None)[0].tolist()
items = pd.read_csv(source / "u.item", sep="|", encoding="latin1", header=None)
title_genres = ["|".join(name for name, flag in zip(genres, flags) if flag)
                for flags in items.iloc[:, 5:].to_numpy()]
pd.DataFrame({"title_id": items[0], "media": "movie", "genres": title_genres}).to_csv(
    dest / "titles.csv", index=False
)
PY

python scripts/recommendations/train.py /tmp/ludex-rec-data \
  --artifact /tmp/ludex-rec-data/model.joblib
```

### Read the results

1. Start in [train.py](../scripts/recommendations/train.py) at `features()`. It calculates a title's historical mean rating, a user's historic mean rating, the user's genre preference, and the two history counts. The means shrink toward the prior when few ratings are available. The design lets a new title get a genre score and a new user get a title score.
2. The script holds out the latest 10% of ratings by time for testing and the preceding 10% for validation. Each feature window builds statistics using rows strictly earlier than its start. Tied timestamps stay together. The earliest window builds the initial history. Ridge learns how much to weight each feature by minimizing squared rating errors with a penalty on large weights. The script tests three penalties, picks by validation mean absolute error, and refits on training and validation.
3. On test, **MAE** measures average point error on the 0.5–10 scale. **NDCG@5** rewards placing ratings of 8 or higher near the top of the list. It uses only titles people rated during that window, for users with at least six such titles and both high and low ratings. The output includes the eligible count. Once you have real recommendation candidates, evaluate a ranking model on those lists and select hyperparameters by validation NDCG.
4. Try removing `genre_affinity` from `FEATURES` and rerun on the same inputs. Compare validation and learned weights. This tests whether the way we represent genre adds signal after accounting for the user and title priors.

On MovieLens 100K, this exercise produced test MAE **1.6777** and NDCG@5 **0.8173** with 122 eligible users. The historical title average scored **1.6899** and **0.8149**. This is a small measured difference on rated films selected by users. The benchmark gives no estimate of lifting actual Ludex recommendations, game discovery, or catalog-wide retrieval.

### Score your own candidate titles

Train on your clean CSVs, then add titles from your Ludex watchlist to `titles.csv`. Use their IDs when you build candidate rows. For example, replace the IDs below with entries from your dataset.

```sh
PYTHONPATH=scripts/recommendations python - <<'PY'
from pathlib import Path
import joblib
import pandas as pd
from train import features, load_csv

data = Path("/tmp/ludex-rec-data")
history, titles = load_csv(data)
artifact = joblib.load(data / "model.joblib")  # Load your own trusted artifact.
candidates = pd.DataFrame({
    "user_id": ["u01", "u01"],
    "title_id": ["tmdb:movie:550", "igdb:game:1942"],
})
scoring = features(history, candidates, titles)
scoring["predicted_rating"] = artifact["model"].predict(scoring[artifact["features"]]).clip(0.5, 10)
print(scoring[["title_id", "predicted_rating"]].sort_values("predicted_rating", ascending=False))
PY
```

Use unrated candidates to try ranking. For a historical evaluation, rebuild features from rows available at the scoring timestamp. The saved artifact holds the fitted scaler and coefficients. To score predictions in an app, you also need the same feature computation and its history inputs.

## Exercise 2 — Learn what makes a good Ludex recommendation

Start with one task. **Rank the user's existing backlog to help them pick their next title.** Discovery of new titles needs a broader set of candidates and separate evaluation.

| Source | What it tells you |
| --- | --- |
| `titles` | Canonical ID, medium and metadata in `body`. Store the version used at scoring time if features change. |
| `library_entries` | Current shelf, score, like and archive status. Use for the current profile and eligibility. The snapshot cannot recover old watchlists. |
| `library_edit_events` | Time and sequence of shelf changes and rating edits. Read only fields needed for the model. |
| `progress_events` and `progress_corrections` | Accepted progress, ratings entered with progress, and later corrections. The app can overwrite the original event on correction, so the current row may contain future information. |
| Settings → Export my journal | The owner's JSON includes journal records and raw fields. Extract the minimal columns locally. Keep the export private. |

1. **Measure choices before training on them.** With opt-in, record a pseudonymous user ID, request ID, timestamp, surface, model version, the eligible candidate set and the titles actually shown with positions. Link clicks, hides, starts, completions and ratings back to the request when possible. For the first model, use “started within seven days” as the label and keep later ratings as a separate enjoyment metric. An unshown title comes with unknown exposure and preference. Record imported history separately. A film watched months ago and imported today was learned today.
2. **Build features as of the recommendation.** Start with genre affinity, medium, recent likes, date added, and availability or runtime when available. Use only activities the system had already observed. Current library ratings and current provider popularity can leak information into past sessions. Historical backfills from mutable progress events require an audit of corrections. For dependable measurement, start capturing clean append-only impressions and feedback now.
3. **Compare on the same candidate set.** Replay each eligible backlog using a global chronological cutoff and leave the newest period untouched until model selection. Leave space for the full seven-day outcome window at the split boundaries. Compare against oldest saved, most recent saved, popularity, and Ludex's current ridge ranker using the same point-in-time metadata. Report Hit@3, NDCG@3 if there are multiple relevant titles, coverage, and counts by film, TV, game, and history size. Use uncertainty intervals resampled by user. Among the titles users actually saw, position and the existing ranking affect what gets clicked. Confirm changes with an opt-in experiment.
4. **Learn directly from ranking examples.** When enough requests have both useful outcomes and eligible alternatives, build one row per request and candidate and group rows by request. Train a small LightGBM ranker with a LambdaRank objective and validate by NDCG@3. Keep a versioned feature schema, data cutoff, model and evaluation report. Swap in that model only when the evidence justifies it. For full-catalog discovery, first retrieve a manageable candidate set using content similarity and popularity by medium or region. Add collaborative retrieval such as implicit ALS only after finding enough overlap in what users watch and play. Compare the ranking stage separately from candidate coverage.
5. **Serve it through the existing product.** Python can train on a schedule and write versioned picks to PostgreSQL. The Go API can verify the authenticated owner and current eligibility before returning picks to web and Android. Keep the local ranker for offline use, new accounts and rollback. Store minimal data, honor account deletion and consent withdrawal in datasets and refreshed models, and update the privacy copy before collecting cross-account training data. Catalog-description embeddings can be an optional similarity feature. Use separate permission for any use of private activity and keep chat, reviews, notes and credentials out of this dataset.
