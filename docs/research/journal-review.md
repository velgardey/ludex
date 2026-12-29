# Ludex product and code review

## What people requested

This qualitative sample combines two public issue trackers, a voting board and a published product guide. Reddit blocked access and the Letterboxd feedback board required sign-in. Votes reflect one community and change over time.

| Evidence | Decision for Ludex |
| --- | --- |
| [Backloggd roadmap](https://www.backloggd.com/roadmap/) showed about 18K votes for recommendations and 6.6K for advanced filters including decades. Steam imports ranked higher at 20K. | Explain picks from saved titles on web and Android. Add a release decade filter to mixed-year web libraries. A Steam import still needs verification through worker completion. |
| [Letterboxd FAQ](https://letterboxd.com/about/faq/) shows viewing dates and a repeat viewing control. | Keep separate web viewing records when logging a film again. Let people backdate a journal entry without guessing a time. Show watch counts, episode counts and cumulative playtime on web. |
| [Yamtrack 1865](https://github.com/FuzzyGrim/Yamtrack/issues/1865) describes losing track of finished films that still need a rating. | Filter for completed, unrated titles in the web library. Rate inline without a second progress event. The next model fit uses the new signal. |
| [Yamtrack 1839](https://github.com/FuzzyGrim/Yamtrack/issues/1839) asks to remember a grid/list choice. [Ryot 1754](https://github.com/ignisda/ryot/issues/1754) asks for sorting defaults. | Remember the library layout on this browser. Offer recently updated, alphabetical and highest rated sorting. Cross-device preferences and persistent sort remain open. |
| [Ryot 1845](https://github.com/ignisda/ryot/issues/1845) describes repeat metadata requests on self-hosted installations. | Search cached titles when providers are unconfigured. Keep remote images out of the shared artwork component until account preferences resolve. This does not provide offline sync. |
| [Yamtrack 1846](https://github.com/FuzzyGrim/Yamtrack/issues/1846) asks for filtering by streaming subscriptions. | Next research priority. Confirm provider data rights, coverage by region, attribution, and refresh cadence before offering availability. A saved title alone says nothing about where it streams. |

Before prioritizing further work, test with people who already track at least two media types. Ask them to import a history, find a finished but unrated title, pick something from their backlog and share it with a friend. Record completion, errors, time and whether they understand why each recommendation appeared. Obtain consent before collecting any events.

## What changed and what to verify next

- The product server is Go with PostgreSQL. The historical TypeScript API still supports legacy tests. The deployment scaffold in infra targets the older Functions/Cosmos architecture. Review the [Go deployment guide](../operations/go-beta.md) before spending money or publishing. A successful legacy CI job cannot certify a Go deployment.
- The library reader now uses two queries across titles and runs. Large accounts still need load tests. The web refresh in web/hooks/useLudex.ts can fan out to one detail lookup per missing library title. The Go discovery response now carries viewer status, avoiding a separate HTTP request per person. Plan a paginated batch endpoint and measure tail latency before onboarding large imports.
- The new [ranker](../recommendations.md) reranks planned titles locally on web and mobile. Confirm accuracy on consenting histories before extending it to discovery. Avoid treating an unseen title as a dislike.
- The web shell still combines navigation, account state and many dialogs in web/LudexApp.tsx. Extract one feature at a time behind its browser tests. Keep identity invalidation and late response handling together. Existing CSS has overlapping global and premiere rules. Consolidate them with visual snapshots at phone, tablet and desktop dimensions.
- The Go preview endpoint explicitly returns 503. Guest views now show a catalog program and a showcase invitation. Real provider credentials or [local browser fixtures](../operations/browser-tests.md) are needed for a populated catalog.
- Validate Android and iOS on physical devices with large type, TalkBack or VoiceOver, reduced motion and slow connections. Check Google callbacks, live catalog attribution and the import worker independently. A queued job does not verify completion.

## Design checks

The jelly effect comes from short press feedback, curved silhouettes, rim highlights and a custom illustration. Keep text on stable high-contrast backgrounds. Use script only for brief display accents. Icon-only navigation must keep accessible names and selected states. Test with keyboard, browser zoom, forced colors, a screen reader and touch. Automated checks cover only part of accessibility.

Design references from the W3C working source cover [focus visibility](https://github.com/w3c/wcag/blob/main/understanding/20/focus-visible.html), [target size](https://github.com/w3c/wcag/blob/main/understanding/22/target-size-minimum.html), [motion preferences](https://github.com/w3c/wcag/blob/main/understanding/21/animation-from-interactions.html) and [contrast](https://github.com/w3c/wcag/blob/main/understanding/20/contrast-minimum.html).
