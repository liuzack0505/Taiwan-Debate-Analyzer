# Tasks

## 1. The bundle

- [x] 1.1 Add `src/lib/shared/publish.ts` with `buildBundle(...)` (title, video id, duration from the last sentence end, candidates, sentences built with the same `buildSentences` call and units version as the app, effective categories with overrides applied, only the allowed label fields, reply links, summary, `version: 1`) and `test/publish.test.ts` that builds a bundle from a fixture run and checks the categories, a manual correction, the links, the no-summary case and the exact list of allowed keys (no reference transcript, address, description, confidence, model); `npm test` passes

## 2. Publishing on the server

- [x] 2.1 Add `src/lib/server/publish.ts` (examples folder from `EXAMPLES_DIR` or `examples/`, atomic writes, `index.json` newest first with id, title, video id, candidate names, duration, publish date and a content hash, publish again keeps the first date, unpublish) and `test/publish-server.test.ts` for publish, order, publish again, unpublish, a failed write that leaves the old file, the custom folder and a missing index
- [x] 2.2 Add `src/routes/api/runs/[id]/publish/+server.ts` (`GET` state `none|current|changed`, `POST`, `DELETE`; 400 bad id, 404 unknown run, 409 analysis not done) and tests in `test/publish-server.test.ts` over HTTP for each status code and for the `changed` state after a category correction; do not list `examples/` in `.gitignore` and verify with `git check-ignore`

## 3. The publish control in the local app

- [x] 3.1 Add `publish` state and actions to `AppState` and `PublishControl.svelte` in the header of the sentence classification page (not shown unless the analysis is done; three states; confirmation before the first publish; refresh of the state after a category change, a restart of the analysis and a new summary); component tests cover each state and the confirmation
- [x] 3.2 Add `e2e/publish.spec.ts` (publish with confirmation, cancel does nothing, the files appear in a temporary examples folder, change a category and see "out of date", publish again, unpublish) using `EXAMPLES_DIR` in `startSite`; the spec passes, and the app-shell spec change is covered by it

## 4. The public site build

- [x] 4.1 Add the dev dependency `@sveltejs/adapter-static`, `vite.public.config.ts` (routes in `src/public/routes`, output `build-public/`, copy of `examples/`), the script `npm run build:public`, a layout that imports `app.css`, and `/` and `/a/[id]` routes that only show a heading; `build-public/` is listed in `.gitignore`; verify the build output has `index.html`, a page for each id in the index and `examples/index.json`
- [x] 4.2 Prerender one page for each id in `examples/index.json` (`entries()`), load the bundle with `fetch('/examples/<id>.json')` in the browser as well, and make a missing file render the not-found state; add `test/public-build.test.ts` that builds with a fixture examples folder and checks the output, that nothing in it contains `/api/`, and that it has no import of the local app state

## 5. The home page

- [x] 5.1 Build the public header, the hero (title and subtitle "一場發表會，一份簡潔報告"), the section "所有分析" with the count and the cards (`PublicCard`: thumbnail with duration, title, candidates, publish date, link to `/a/<id>`), the closing note, the empty state and the index-unreadable state as in the design; component tests cover the cards, the order, the empty state and the error state; compare with the design in a browser at 1440 px and 375 px

## 6. The analysis page

- [x] 6.1 Build the header (back link, publish date, title, candidate chips), `PublicSummary` (cards with directions and one time for each idea) and the composition and attack table by reusing `Stats` and `AttackDetails` (give `Stats` an optional intro line and a flag for its headings; the local app keeps its look); component tests cover the parts, their order, the absence of confidence, downloads, notice and controls, and the summary-less case
- [x] 6.2 Build `SentenceStage`: the full-width video (`Player`), the category bar and legend, the teleprompter (current sentence from the player time by binary search, enlarged and centered, fading by distance, colors by category, manual scroll stops the follow with a button to return, click on a sentence or time seeks) and the floating card (category, time range, speaker, topic, target, evidence, defense type, play from here; mouse and keyboard focus; opens beside the sentence); component tests cover the current sentence, the fading, seeking, the card for an attack and for a defense sentence, keyboard focus and the no-video case
- [x] 6.3 Make the times in the summary and the attack panel scroll to the video and play from that sentence, and paging or choosing a cell not move it; component test for both

## 7. Quality, docs and end to end

- [x] 7.1 Add `e2e/public.spec.ts` that builds the public site from a fixture examples folder, serves `build-public/` with a plain static server, and checks: the home cards, opening a card, the parts of the analysis page, the teleprompter following a stubbed player time, seek on click, the floating card on hover, the time in the summary, the not-found page, narrow screen without sideways scroll, and that no request goes anywhere except the example files and the stubbed YouTube; add the public colors to `test/style-contrast.test.ts` if they use new tokens
- [x] 7.2 Update `AGENT.md`, `README.md` and `README.en.md` (the publish control, the `examples/` folder and `EXAMPLES_DIR`, `npm run build:public`, how to deploy the output folder, what the bundle holds and does not hold); verify every command and path they name exists
- [x] 7.3 Run `npm run check`, `npm test` and `npm run test:e2e`; all pass, and `openspec validate build-public-website --strict` passes

## Workflow follow-up

- Archive the change after review with `/opsx:archive`.
- Choosing a host and deploying the built folder is outside this change.
