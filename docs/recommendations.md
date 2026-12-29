# Personal backlog ranking

`recommendBacklog(library, catalog)` in `@ludex/domain` fits a small content-based model each time it runs. Pass the current account's library, one item per title, and the corresponding catalog records. It returns the number of training titles and a ranked list of picks. Each pick includes the catalog title, a signed score for sorting and a short reason.

## Getting useful picks

Save at least one planned title and rate, like or complete another title. A rating is the strongest way to steer the result. For example, rate a mystery highly and a comedy poorly to help distinguish two planned films. A few varied ratings, including things you disliked, give the model more information than a list of completions. There is no verified minimum history for reliable predictions.

Only unarchived planned items without ratings or likes become candidates. Archived entries and items missing from the supplied catalog are skipped entirely. When no examples exist, scores are zero and the original backlog order is preserved. Ties also keep that order. A positive score highlights the largest positive feature contribution. Other entries have the generic backlog label, including when all options scored poorly.

## Training and privacy

Each title produces at most one target, chosen in this order.

1. A 1–10 integer rating maps linearly to −1 through +1.
2. A like maps to +1. An unset like or an unchecked box carries no negative signal.
3. A completion maps to +0.25. Finishing something is weak evidence of enjoyment.

The features are distinct case-insensitive genres with unit combined Euclidean norm, medium scaled by 0.5 and release decade scaled by 0.25. Shared genres let the model transfer preferences between films, shows and games. Missing genres or years simply contribute no features for those fields.

The model fits a linear score with ridge regression, minimizing squared prediction error plus the squared norm of the weights. It starts from zero and takes 64 full-batch gradient steps. The feature scales, target mapping, penalty and iteration budget are design choices. Weights are learned from the supplied history. Scores are relative and have no probability interpretation.

Training runs in memory. The ranker makes no network requests, stores no model and reads no notes, messages, social activity or other accounts. Existing library and catalog sync still apply. Recompute on library, catalog or account changes. A removed training record then has no influence.

## Evaluation and limits

Run `pnpm test:domain` from the repository root. The synthetic held-out comparison uses two profiles with opposite genre tastes. Each has two rated training titles and the same pair of unseen titles in fixed order. The model ranks the expected title first for both profiles, versus one of two for library order. This checks whether training changes ranking in the intended direction. It provides no estimate of accuracy for real users.

Metadata gaps, inconsistent genre names and sparse history limit personalization. The model cannot infer mood, availability or time budget. It only ranks the existing backlog. For a real evaluation, use consenting users' timestamped library histories and reconstruct each backlog before a later start. Train only on earlier events, compare top-three hits against library order and report eligible users and missing catalog coverage. Starts measure choice. Later ratings would help assess enjoyment separately.
