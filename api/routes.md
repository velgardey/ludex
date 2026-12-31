# Go beta runtime route inventory

All routes use `/api`; `/api/v1` is a compatibility alias. Private routes accept app-owned bearer sessions (Android/extension) or HttpOnly cookies (web). Cookie mutations require an allowed Origin. Error bodies include `code` and `message`; progress commands return accepted/conflict/rejected receipts. This inventory and `openapi.yaml` are documentation, not generated SDK proof.

| Area | Routes |
| --- | --- |
| Readiness/catalog | GET `/health`, `/auth/config`, `/catalog/search?text=&media=&region=`, `/catalog/title?id=` |
| Browse | GET `/catalog/browse?media=movie` (movie, show, game). Optional `page` (1–500), `sort` (popular, rating, newest, oldest, title), `yearFrom`, `yearTo`, `minRating` (0–10), `genre` (provider IDs), `language` (movie/show), `region` (movie), `platform` (game), `status` (ongoing/finished for shows, released/upcoming otherwise), `actor`, `director` (movie), `creator` and `network` (show), `runtimeMin` and `runtimeMax` (movie/show, minutes). |
| Title details | GET `/catalog/title?id=` includes available credits, release, runtime, cast, trailers, ratings, reviews, regional watch options and game platforms. Missing data is optional. |
| Identity | POST `/auth/google/start` form, GET `/auth/google/callback`, POST `/auth/google/native/start`, `/auth/google/native/exchange`, GET `/auth/me`, POST `/auth/logout`; development-only signup/login |
| Journal | GET `/library`, POST `/library/edit`, `/progress`, `/progress/correct` |
| Social | GET `/feed`, `/activity`, `/social/users`, `/social/status`; POST `/social/follow`, `/social/friendship`, `/social/block`, `/social/react`, `/social/report` |
| Friend ratings | Signed-in GET `/social/friend-ratings?titleId=` returns each accepted friend’s latest visible published rating and public profile. Feed audience, block, retraction and spoiler rules apply. |
| Reviews/discussion | review draft/publish/edit routes; `/social/reply`, `/social/replies`, `/social/reply/edit` |
| Curation | GET/POST `/showcase`, `/collection`; GET `/collections` |
| Preferences/data | GET/POST `/account/settings`, POST `/account/export`, GET `/account/download?id=`, POST `/account/delete` |
| Companion | GET `/assistant/state`, POST `/assistant/messages` `{text,requestId}`, POST `/assistant/actions/{id}/confirm` or `/reject`, POST `/assistant/reset` |
| Imports | POST `/imports/preview` `{source,csv}`, GET `/imports`, POST `/imports/{id}/rows/{rowId}/match`, POST `/imports/{id}/commit`; returned `pollUrl` identifies owner-scoped job status |
| Capture/Steam pilot | GET `/connections`, GET `/connections/observations`, POST `/connections/capture`, `/connections/observations/{id}/confirm`, `/connections/steam/preview` |
| Plans | GET/POST `/plans`; GET `/plans/{id}`; POST `/{id}/shortlist`, `/{id}/vote` (one titleId per member, empty clears), `/{id}/rsvp`; GET/POST `/{id}/discussion` |
| Private journal | GET `/journal?year=2026` or `year=unknown`. Active events for the authenticated account only. Dates retain the original precision. |
| Inbox | GET `/notifications` returns private persisted invitations |

Progress writes require stable command IDs, base version, title/change, audience, spoiler and observed date/time. Import and capture writes are private and confirmed. An imported show without episode identity must not invent per-episode history. Background import commit is durable and executed with `ludex work`; the Render Blueprint enables an embedded consumer while the web process is awake.

Cloud AI requires operator configuration and per-user context consent. Conversation reset deletes messages/proposals/embedding cache but preserves spending ledgers. Source citations are restricted to retrieved permitted records. Do not infer actual Azure runtime verification from fixtures.

Journal and review ratings are optional numbers from 0.5 through 10, in steps of 0.5. Omit the rating for an unrated log. Use null to clear a library rating.
