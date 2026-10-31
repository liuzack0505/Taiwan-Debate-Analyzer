# Design

## Context

See proposal.md for the reason and the scope. The mockup is the reviewed design (boards Main, Source, Speakers, Results).

Today `+layout.svelte` renders the masthead, the page's children and a `Workspace` component. `Workspace` stacks `RunList`, `SourceForm`, `SpeakersStep`, `AnalysisPanel` and `Results` on one page. One `AppState` object (`app.svelte.ts`) holds everything and lives outside the routes, so the video player and the polling survive a change of address. The routes only choose which run is open: `/` closes the run, `/runs/[id]` opens it. A run is created on the server only when transcription starts (`POST /api/transcript`), after the user has found and confirmed the candidates.

The server records four steps (`transcript`, `speakers`, `analysis`, `summary`). The mockup first had five steps, with results as a view of the analysis; the banner now has the four recorded steps, and the results sit on the sentence classification page.

## Goals / Non-Goals

**Goals:**
- One place for each job: home (start, reopen), step banner (where am I, what is done), one view per step.
- Keep one `AppState` and the layout-level player, so a step change does not reload the video or lose polling.
- Keep the existing control ids and `data-*` attributes where a control keeps its meaning, so the end-to-end tests change as little as possible.
- Put the attack pairing in a pure function that the page and a later read-only site can share, like `policyInputs`.

**Non-Goals:**
- No change to the server API, the saved files or the analysis.
- No settings page and no public site (separate changes). The header therefore has no settings link yet.
- No dark mode, no animation work, no new languages.

## Decisions

**Routes.** `/` home, `/new` new analysis (URL in `?url=`), `/runs/[id]` an existing run. The open step is a query value `?step=source|speakers|analysis|summary` (the older value `results` is read as `analysis`). Separate routes per step were rejected: every step would need its own load function and would remount the shared view. An unknown `step` value falls back to the default step. The default is the first step that is not done, or `summary` (the last step) when all are done. When the analysis ends and no step is chosen, the view therefore moves on to `summary`; the results stay one click away on `analysis`. A run with no transcript yet opens on `source`.

**Step model.** A pure function in `src/lib/client/util.ts`, `stepStates(runSummary)`, returns the four banner steps with a state `done | open | todo` plus an overlay `running | failed`. Each banner step is the recorded step of the same name (source = `transcript`); there is no derived step. The open step comes from the page, not from the run. The home tiles use the same function, so the tiles and the banner never disagree. The label map `STAGE_LABEL` gets the new names (speaker segmentation, sentence classification).

**Step views.** `Workspace` becomes a switch on the open step. `source` shows the new-analysis content for `/new` (video card, candidates, reference transcript, start button) and a read-only source summary with the transcription progress and cancel for a run. `speakers` shows `SpeakersStep`. `analysis` shows `AnalysisPanel` (start, progress, cancel, continue, restart from batch 1) and, below it, `Results` (download buttons, low-confidence notice, composition, attack matrix, sentence list) whenever `app.labels` has entries, also partial ones; with no labels only the controls show and there is no gate message. `Results` loses its own page title because the page title is the step's. `summary` shows `SummaryStep`, which is the policy summary alone. The run bar and its "next step" text are removed; the default step already puts the next action in front of the user.

**New analysis page.** `/new?url=` calls `findCandidates()` once when it opens (guarded against the double effect run in development), and the editable list appears when it ends. There is no button to start the search; a "find again" button stays for a second try. The page uses the existing `pre`, `url`, `reference` fields. Starting transcription still ends in `goto('/runs/<id>')`. Without a valid `url` the page redirects to `/`.

**Banner.** A `StepBanner` component with four buttons. It receives the states and the redo handlers and does not call the server itself. Each redo uses the existing action (`startAnalysis('restart')`, `runSplit()`, `startSummary('restart')`, `transcribe({ runId })`), behind one confirmation helper: the confirmation shows when a later step is done, and always for the video source because it sends the audio again and for speaker segmentation because redoing it drops the user's candidates and turn points. The existing "speaker edits reset the analysis" confirmation stays as it is.

**Tiles.** `RunTile` shows `https://i.ytimg.com/vi/<videoId>/hqdefault.jpg` with an `onerror` fallback to a neutral gradient; the sample and pasted runs have no `videoId` and use the same gradient. The page already loads the YouTube player, so this adds no new kind of outside call. The four progress marks come from `stepStates`.

**Attack pairing.** `attackPairs({ sentences, labels, eff, links, attacker, target })` in `src/lib/shared/attacks.ts` returns the attacks of one pair in time order, each with its linked defense sentences (the `links` map is defense id to attack id, the same data `Stats` already uses for "replies"). `Stats` keeps the matrix counts, selected cell and attack index as local state and renders a new `AttackDetails` component. The index resets when the cell changes. The existing candidate profile ("attacks received and replies") stays unchanged.

**Times in the results.** The results view has no video (the design has none). `app.seek` defaults to `app.openAt(t)`, which stores `pendingSeek` and switches to the speaker segmentation view; that view, which has the player, seeks the video once it is ready and scrolls the sentence into view. While the speaker view is shown it registers its own `seek` and restores the default when it goes away.

**Style.** Colors and radii become CSS variables in `app.css`: paper `#f2f2f4`, surface `#f9f9fa`, ink `#3b3e45`, muted `#62666f`, line `#dedee2`, accent `#4f719c`, and the categories acclaim `#5f9a94`, attack `#c0777b`, defense `#cba865`, other `#aeb1b8`. Category colors are never used for text; text sits on a pale tint with the category name. The serif web font is removed; the stack is the system font with Noto Sans TC as the fallback. The sentence list, transcript and speaker view keep their structure and only take the new variables.

**Header and status.** The masthead, the mode text and the footer text move: the header is slim, and the footer note about the classification theory stays at the bottom of the results view. `app.modeText` and `modeClass` are removed from the page. `init()` keeps loading `/api/config` because other views use `app.config`.

## Risks / Trade-offs

- [Large CSS rewrite breaks a view that is rarely opened] → Check each view at 1440 px and 375 px with screenshots, and run the full end-to-end suite.
- [The Jev status text was the only sign of a missing key] → Failed steps already show their error text in the step view; keep that text visible and cover it in a test.
- [Banner states and tile marks drift apart] → One `stepStates` function with a unit test, used by both.
- [Thumbnails come from an outside host] → Fall back to a neutral picture and show everything else.
- [The new analysis page calls the model on every open, including a reload] → Accept it: the call is small and it is the same call as today's "find candidates" button. "Find again" stays for a second try.
- [Many e2e selectors change] → Keep ids and `data-*` on controls that keep their meaning; list the changed ones in the tasks.

## Migration Plan

No data migration. The saved runs open as before. The change ships in one release; rolling back means reverting the commit.
