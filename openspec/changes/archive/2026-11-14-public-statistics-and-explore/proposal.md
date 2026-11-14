# Proposal

## Why

The public analysis page has its own parts (a teleprompter with a video, its own summary cards, its own chain card) that the local app does not have, so the two sites show the same analysis in different ways and each change must be made twice. The owner wants the public site to have only a statistics page and the explore page, made from the same components as the app, with no control that starts an analysis or changes data.

## What Changes

- A click on a card of the public home page opens the statistics page `/a/<id>`: the header, a 「探索」 button, the policy summary, the composition, the attack table with its panel, and the exchange table. It uses the components of the app (`PolicySummary`, `Stats`, `Exchanges`), read-only.
- **BREAKING**: the statistics page has no video and no teleprompter. The times on it are text, not controls.
- New page `/a/<id>/explore`: the explore page of the app (canvas, panel with its modes and the video tab, mini-map), read-only, with a link back to the statistics page.
- **BREAKING**: the parts that only the public site had are removed: the teleprompter (`SentenceStage`), its floating unit card and chain card, and the public summary cards (`PublicSummary`).
- The explore page takes its data from the page that shows it, not from the app state, so the app and the public site use one component. In the app nothing changes for the user.
- The published bundle also says which moderator and media units are questions (the explore page needs it for the role tags and the link kinds).

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `public-site`: the analysis page is a statistics page with an explore button; a read-only explore page is added; the teleprompter, the floating unit card and the chain card are removed.
- `analysis-publishing`: the bundle holds which moderator and media units are questions.

## Impact

- Public site: `src/public/components/PublicAnalysis.svelte`, new route `src/public/routes/a/[id]/explore/`, `src/public/lib/adapt.ts`, `vite.public.config.ts` (prerender entries); `SentenceStage.svelte` and `PublicSummary.svelte` are deleted.
- Shared components: `explore/ExplorePage.svelte` (data from a prop), `Stats.svelte`, `AttackDetails.svelte`, `PolicySummary.svelte` (a time is text when no seek handler is given); app route `src/routes/runs/[id]/explore/+page.svelte` and `client/app.svelte.ts` (the data for the explore page).
- `src/lib/shared/publish.ts` (bundle), `src/lib/server/publish.ts`.
- Tests: `test/components/public-*.test.ts`, `read-only.test.ts`, `explore*.test.ts`, `test/publish.test.ts`, `e2e/public.spec.ts`, `e2e/explore.spec.ts`.
- Published analyses must be published again to get the question flags.
- The open change `group-units-by-discussion-point` has a `public-site` delta for the chain card that this change removes; that change is revised after this one.
