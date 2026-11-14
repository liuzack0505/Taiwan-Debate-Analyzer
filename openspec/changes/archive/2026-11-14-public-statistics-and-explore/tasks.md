# Tasks

## 1. Bundle

- [x] 1.1 Add `hostQuestions` to the bundle in `shared/publish.ts` (ids of the moderator and media units whose act is question, only with reply links) and pass the host acts from `server/publish.ts`; verify with new cases in `test/publish.test.ts` and `test/publish-server.test.ts`

## 2. One explore page for both sites

- [x] 2.1 Define `ExploreSource` in `shared/explore.ts` and change `unitCard` so that confidence and the model's value are optional; verify with `test/explore.test.ts`
- [x] 2.2 Make `explore/ExplorePage.svelte` read only its props `{ source, title, backHref, backLabel }` (no import of `app`); edit handlers go to `ChainMode` only when `source.edit` exists; the hover card shows a percentage and the model line only when the source gives them; verify with `grep -n "app.svelte" src/lib/components/explore/` (no match) and `test/components/explore.test.ts`, `test/components/explore-chain-review.test.ts` run with a source object
- [x] 2.3 Add the `exploreSource` getter to `client/app.svelte.ts` and pass it in `src/routes/runs/[id]/explore/+page.svelte`; verify that `e2e/explore.spec.ts` passes unchanged
- [x] 2.4 Build the read-only source in `src/public/lib/adapt.ts` (`exchangeView` with the bundle's `hostQuestions`, no `edit`); remove `chainOf` from the view; verify with a new `test/public-adapt.test.ts` (link kinds equal to the app's for the same data)

## 3. Public pages

- [x] 3.1 Make the time a `<span class="ts">` in `Stats.svelte`, `AttackDetails.svelte` and `PolicySummary.svelte` when no `onSeek` is given (the app passes it as before); verify with cases in `test/components/attack-details.test.ts` and `test/components/policy-summary.test.ts`
- [x] 3.2 Rewrite `PublicAnalysis.svelte` as the statistics page (header with 「探索」, `PolicySummary` read-only, `Stats`, `Exchanges`); delete `SentenceStage.svelte`, `PublicSummary.svelte`, their styles in `app.css` and `test/components/public-stage.test.ts`, `public-chain.test.ts`; rewrite `test/components/public-analysis.test.ts` and `read-only.test.ts` for the new parts (order, no button time, no edit control)
- [x] 3.3 Add `src/public/routes/a/[id]/explore/+page.ts` and `+page.svelte` (the explore page or the not-found message) and the prerender entries in `vite.public.config.ts`; verify with `test/public-build.test.ts` (an explore page for each id in the output)
- [x] 3.4 Update `e2e/public.spec.ts`: card → statistics page → 「探索」 → explore page → back; no request other than `/examples/` and YouTube on both pages; no sideways scroll at 375 px; no 「這不是回應」 after a click on a chain row

## 4. Documents and integration

- [x] 4.1 Update `AGENT.md` (publishing and public site section, file map, the bundle shape), `README.md` and `README.en.md`; change the Purpose of `openspec/specs/public-site/spec.md` (it names the teleprompter); verify that every file they name exists
- [x] 4.2 Run `npm run check`, `npm test` and `npm run test:e2e`; all pass
- [x] 4.3 Build the public site from a bundle of the TVBS run in a scratch folder (the run is not published, so nothing is written to `examples/`), serve it, and check with Playwright in Chrome at desktop and phone width: home → statistics → explore → each panel tab → back; no console errors from the pages; the app's explore page still saves a removed link (`e2e/explore.spec.ts`)

## Workflow follow-up

- The owner reviews the result before the commit (commit message rule in `AGENT.md`).
- Archive the change after the review.
- Revise the change `group-units-by-discussion-point` after this one (its `public-site` delta, and the owner's new rules: a unit in several points, the arrows of the explore panel).
