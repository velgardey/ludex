# What people ask trackers to do

Reviewed on 30 December 2026. Dates below are publication dates. Counts are the values displayed when retrieved. These boards attract self-selected users. They measure interest within a product. Voting rules and the age of each request differ. A request can remain online after a fix. No ranking across products is valid.

**First test whether people trust their history.** A returning viewer can have three different intentions when they say “I finished season two.” They might want to fill gaps, record a second viewing, or leave some episodes skipped. An app that treats those actions as identical can corrupt their diary. The same issue applies to game imports and replay time.

## Requests with visible voting

| Original request | Signal | Ludex acceptance test |
| --- | --- | --- |
| [Simkl, rewatches](https://support.simkl.org/forums/264009-top-ideas-from-the-community/suggestions/35023525-rewatched-series-movies-anime), 3 Aug 2018 | 698 votes | Start another viewing. Show separate dates and counts. Undo affects only that viewing. |
| [Simkl, season and episode ratings](https://support.simkl.org/forums/264009-top-ideas-from-the-community/suggestions/17387965-being-able-to-rate-seasons-and-episodes-individual), 9 Dec 2016 | 514 votes | Rate an episode, season and series independently. Retain the series rating on edits. |
| [Simkl, linked credits](https://support.simkl.org/forums/264009-top-ideas-from-the-community/suggestions/31884235-link-to-directors-and-actors-when-we-click-on-thei), 14 Oct 2017 | 510 votes | Open the right person's filmography even if two people share a name. Filter by role and unseen titles. |
| [Simkl, mixed lists](https://support.simkl.org/forums/264009-top-ideas-from-the-community/suggestions/51016288-global-mixed-lists), 18 Feb 2026 | 109 votes | Build one ordered list for a film, a series and its game adaptation. Keep the order when shared. |
| [Simkl, finish with skips](https://support.simkl.org/forums/264009-top-ideas-from-the-community/suggestions/51468619-allow-marking-a-show-as-completed-without-markin), 4 Jul 2026 | 62 votes | Finish a show with one skipped recap. Exclude the recap from time watched and spoiler clearance. |

On [Backloggd's roadmap](https://backloggd.com/roadmap/), the displayed totals included **20K** for Steam imports, **18K** for recommendations, **8.4K** for game details, **7.8K** for export and **6.6K** for advanced filtering. The board allocates a limited supply of hearts. These rounded totals do not count unique people. Test import, correction and export together before asking players to transfer their full library.

## Individual reports and requests

These posts describe concrete problems. A single report does not establish how often a problem occurs. The right column proposes tests for Ludex.

| Source and date | Need | What to test |
| --- | --- | --- |
| [Ryot](https://github.com/ignisda/ryot/issues/1744), 13 Apr 2026 and [Trakt](https://roadmap.trakt.tv/p/show-play-counts-in-watch-history-again), 18 Dec 2026 | Rewatch an entire season and spot duplicate auto-logs | Select a run and preview affected episodes. Show counts and source in history. Retry the same command without duplication. |
| [Trakt](https://roadmap.trakt.tv/p/season-level-list-entries-and-ratings), 6 Apr 2026 | Make a best-of-year list with one season of a long series | List a specific season under its own release year. Link the entry to that season. |
| [Trakt](https://roadmap.trakt.tv/p/no-notes-in-watchlist), 8 May 2026 | Remember who recommended a title | Save a private reason with a watchlist item. Publish a review and verify the reason stays private. |
| [Trakt](https://roadmap.trakt.tv/p/filter-show-only-one-service), 14 Apr 2026 | Filter a saved list by one exact provider | Select a country and subscription. Separate included streams from rentals. Trakt staff point to advanced web filters, which also shows the cost of hiding a useful control. |
| [Ryot](https://github.com/ignisda/ryot/issues/1715), 24 Feb 2026 and [Ryot](https://github.com/ignisda/ryot/issues/1724), 11 Mar 2026 | Subscribe to release dates without filling the calendar with every saved show | Follow one active series, mute another, change time zones and revoke the subscription. |
| [Trakt](https://roadmap.trakt.tv/p/feature-request-bringing-tv-times-best-social-features-to-trakt), 4 Jul 2026 and [Trakt](https://roadmap.trakt.tv/p/option-to-hide-social-feed-section), 8 Oct 2026 | Some people want post-episode polls. Others want no social cards at all. | Offer an optional reaction after a log. Let a solo user hide the feed and badges. Never reveal episode content to a friend who is behind. |
| [Ryot](https://github.com/ignisda/ryot/issues/1796), 11 Jul 2026 | Share a single collection without exporting an entire account | Export one list, check the file for unrelated history, then import into a second account. |
| [Ryot](https://github.com/ignisda/ryot/issues/1811), 16 Aug 2026 | Series IDs and episode IDs can conflict during automatic tracking | Send an episode and its parent show with distinct provider IDs. Match the episode to its series and leave ambiguous records pending. |
| [Playnite](https://github.com/JosefNemec/Playnite/issues/4353), 19 Jul 2026 | Retain historic emulator playtime | Import cumulative hours as a baseline. Keep later sessions separate. Do not invent dated sessions. |
| [Playnite](https://github.com/JosefNemec/Playnite/issues/4369), 15 Aug 2026 | Bulk edits can damage personal notes | Change a tag on two games with distinct notes and verify both notes after sync and undo. |
| [Playnite](https://github.com/JosefNemec/Playnite/issues/4426), 14 Nov 2026 and [Trakt](https://roadmap.trakt.tv/p/option-to-disable-snow-background-effect), 23 Dec 2026 | Long labels can hide controls. Decorative motion can consume resources. | Test a narrow phone at 200% text size. Check that reduced motion stops background effects and all actions remain reachable. |

## How other products approach these tasks

These are product descriptions. No account or paid device test was performed.

- [Sequel](https://www.getsequel.app/) combines a mixed wishlist, automatic episode queue, release reminders, streaming links, game length and filmographies. Test one Ludex decision across formats, such as “What can I start on my devices in 40 minutes?” Distinguish the length of a game session from total completion time.
- [Sofa tracking](https://www.sofahq.com/track) ranges from a tap to a journal. [Its logbook](https://www.sofahq.com/remember) keeps edits in sync with the list. Test a one-tap private log that can later gain notes, a date and a rating without creating a second entry.
- [Serializd](https://www.serializd.com/) presents separate rankings for series, seasons and episodes alongside a TV diary and discussion. Give a viewer a direct route from an episode log to spoiler-safe friend reactions.
- [Likewise](https://likewise.com/) redirected to [Pix Media](https://pix-media.com/). The retrieved page promotes weekly picks and a question form. It does not verify the current behavior of any older Likewise client.

The [Letterboxd feedback board](https://feedback.letterboxd.com/) required sign-in in the retrieved page. [Reddit](https://www.reddit.com/r/Letterboxd/) did not return readable posts. No demand counts or quotes were inferred from either source.

## Validate before expanding the backlog

Recruit a returning viewer, a collector transferring hundreds of records, a game player with multiple platforms, two friends at different episodes and a solo user. Observe each task without coaching. Record time to first successful log, incorrect matches, duplicate entries, correction success and unintended disclosures. Require zero unintended disclosures and zero lost records in the test data. Ask each participant which tool they would still need and why.
