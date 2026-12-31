# Ludex release checks

Use [the audit](ludex-audit.md) as the baseline before this change. Use a test database and two test accounts for the checks below.

## Before release

1. Back up Postgres. Apply all migrations through `007_plan_votes.sql`. The [Render Blueprint](../../render.yaml) runs migrations on startup.
2. For the embedded import worker, set `LUDEX_EMBEDDED_WORKER=true`. A sleeping web service cannot process the queue until it wakes. See [Render operations](../operations/render.md) for the separate worker option.
3. Check the provider keys in the Render dashboard. Keep the companion disabled until you configure its Azure deployments. The Blueprint defaults to `LUDEX_AI_ENABLED=false`.
4. Rotate any credential shared in a screenshot. Use the confidential Twitch app for the server.
5. Run the checks in [CI](../../.github/workflows/ci.yml). Use an Android device to check the signed build, sign-in return path and invitation links.

## Acceptance checks

| Area | Check | Expected result |
| --- | --- | --- |
| Diary | Log a private film twice on different dates. Select a month and a day. | Each view has its own date. The entry count and unique title count differ for the year. The second account sees no private activity. |
| Series | Use two active runs. Select a run before logging an episode. | Only the selected run changes. An incomplete season response shows a warning. |
| Companion | Ask to log a show through a specific season and episode. Review the proposal before saving. | Earlier episodes are included. Existing skips stay intact. |
| Discovery | Save filters, exclude a genre, and switch accounts. | Filters stay with the original account on that device. Web suggestions use loaded titles and personal history. Skip is temporary. |
| Availability | Track a region on a TMDB title. Check the same web library after a day. | New subscription and free listings appear in Streaming updates. Rentals do not trigger updates. Checks require the library to open on that device. |
| Plans | Invite the second account. Open the plan link, vote, change the vote and clear it. | The total counts one vote per person. Nonmembers cannot vote. |
| Imports | Preview a small export with a known title and an ambiguous title. Commit it twice. | Check the job result. The ambiguous match needs review. A replay of the same job must not add a second viewing. |
| Steam | Match ownership to a game with existing progress. | Game ownership is separate from logged play sessions and achievements. |

## Boundaries

The personal ranker trains on the user's library. It does not pool other members' histories. No training pipeline consumes chat, private notes or journal text. See [training exercises](../recommendations.md).

Web streaming reminders store the title, region, service names and last check in local storage. Use Remove to clear a reminder on the device. Clearing site data clears these reminders. They are separate from server notifications. Provider coverage can vary by country.
