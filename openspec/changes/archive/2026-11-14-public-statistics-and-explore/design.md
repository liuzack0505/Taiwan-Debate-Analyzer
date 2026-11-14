# Design

## Context

- The public site is a separate static SvelteKit build (`vite.public.config.ts`, routes in `src/public/routes`). It must not import `AppState` or call `/api/`. It reads `examples/<id>.json` (the bundle) and turns it into a `View` in `src/public/lib/adapt.ts`.
- `PublicAnalysis.svelte` already uses `Stats` and `Exchanges` of the app. `PublicSummary` and `SentenceStage` exist only in the public site.
- `explore/ExplorePage.svelte` reads the singleton `app` in about 60 places: units, sections, labels, names, parents, judgments, follow-ups, link kinds, summary, video id, and the edit calls (`setEdit`, `setJudgment`, `flushOverrides`). Its child components (`ChainMode`, `AttackMode`, `ConclusionMode`, `ExploreArticle`, `Composition`) already take props and call nothing.
- `ChainMode` shows the edit controls only when it gets `onUnlink`, `onRestore`, `onVerdict`.
- The bundle has no confidences, no model values and no host acts. `exchangeView` needs to know which host units are questions to give the link kinds.
- Owner decisions: the statistics page keeps the policy summary; times on the statistics page are not clickable.

## Goals / Non-Goals

**Goals:**
- One explore page component and one set of statistics components for both sites.
- The public site has two kinds of page for an analysis: statistics and explore.
- No request from the public pages other than the example files and YouTube.

**Non-Goals:**
- No change to what the app's explore page does for the user.
- No change to the home page of the public site.
- No discussion points (that is the change `group-units-by-discussion-point`).

## Decisions

### `ExplorePage` takes an `ExploreSource` prop
A plain interface in `src/lib/client/explore-source.ts` (it needs the `Who` type of `client/util.ts`, so it is not in `shared/`):

- data: `sentences`, `sections`, `cands`, `who`, `L`, `eff`, `labels` (effective), `parentOf`, `judgmentKeys`, `judgmentOf`, `followUpOf`, `linkKind`, `isQuestion`, `hasExchanges`, `summary`, `videoId`;
- `card(id)`: the fields of the hover card (category and topic; confidence and the model's value only when the source has them);
- `edit?`: `{ unlink, restore, setVerdict, modelVerdict, verdictEdited, linkEdited, modelParent, flush }`. Without it the page gives no edit handler to `ChainMode`, so no edit control is drawn.

`ExplorePage` gets `{ source, title, backHref, backLabel }`. The app route passes `app.exploreSource` (a getter on `AppState` that returns its reactive values and the edit calls) and `/runs/<id>?step=summary`. The public route passes `toView(bundle).explore` and `/a/<id>`.

Alternative: a second, simpler explore page for the public site. Rejected: it is the duplication this change removes. Alternative: fill an `AppState` from the bundle. Rejected: `AppState` holds the API calls, and the public build must not have them.

### The public `View` computes the link kinds with `exchangeView`
`adapt.ts` calls `exchangeView` with the bundle's sections, speech acts, categories, parents and the new question flags, as the app does. The bundle gets `hostQuestions: string[]` (the ids of the moderator and media units whose act is question), only when the analysis has reply links. The bundle's `sections` are changed from cue numbers to positions in the bundle's units: the bundle has no cues and the public view uses the unit position as the cue, so with cue numbers the section of a unit was wrong on the public pages (found during this change). Alternative: save the link kind of each unit in the bundle. Rejected: the kinds are rules, and one rule in one place is the project's choice.

### A time is text when no seek handler is given
`Stats`, `AttackDetails` and `PolicySummary` get `onSeek?: (t) => void` with no default. Without it they draw the time as `<span class="ts">`, not a button. The app passes `onSeek` as before. The public statistics page passes none.

### The statistics page
`PublicAnalysis.svelte`: back link, header (publish date, title, candidate chips), the 「探索」 button (`/a/<id>/explore`, primary style, in the header), `PolicySummary` with `editable={false}` (no start, cancel or redo control), `Stats`, `Exchanges`. `PublicSummary.svelte` and `SentenceStage.svelte` and their styles are deleted.

### The explore route of the public site
`src/public/routes/a/[id]/explore/+page.ts` loads the bundle as `/a/[id]` does; `+page.svelte` shows `ExplorePage`, or the not-found message. `vite.public.config.ts` adds `/a/<id>/explore/` to the prerender entries; ids published after the build are served by `404.html` as now.

## Risks / Trade-offs

- [`ExplorePage` is 635 lines with many reads of `app`; the change can break the app's page] → the existing component tests and `e2e/explore.spec.ts` run against the app route unchanged; add the public route to the e2e.
- [The explore page is heavier than the old public page on a phone] → it already has the phone layout (bottom sheet); check `/a/<id>/explore` at 375 px in the e2e.
- [Visitors lose the teleprompter] → the explore page has the transcript, the video tab and "follow the video".
- [Old bundles have no `hostQuestions`] → publish again (no code for old bundles).

## Migration Plan

Publish each analysis again, then `npm run build:public`.
