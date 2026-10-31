# Proposal

## Why

The page is one long stack: the source form, the run list, the speaker step, the analysis step and every result sit on one page, so a user must scroll past finished work to find the next step. Adding the policy summary made this worse. A reviewed design mockup now gives each part its own place: a home page for starting and reopening analyses, one banner that shows every step, and a calm low-contrast look that is easier to read.

## What Changes

- Add a **home page** at `/`: a video URL form at the top and a grid of tiles, one per recorded analysis. A tile shows the video thumbnail, title, candidates, step progress and time, and opens that analysis.
- Add a **new analysis page** at `/new?url=…`. The home form sends the user there. It is step 1: the search for the candidates starts by itself when the page opens, and the reference transcript and the start button are on the same page. A run is created only when transcription starts, as now.
- Add a **step banner** to every analysis page. It lists the four steps of the pipeline (video source, speaker segmentation, sentence classification, policy summary). A circle in front of each step shows its state: a check for done, a filled number for the open step, a grey number for steps not done. There is no state text. Done steps have a redo action. Each step shows its own view, one at a time.
- Rename the step "who is speaking" to **speaker segmentation** in the UI.
- Replace the large masthead with a **slim header** that shows the brand "Debate Analyzer" and a link to the home page. The Jev connection status text is removed.
- Apply a **low-contrast, Apple-style look**: greyed white and black, desaturated category colors, round cards, one system font stack. Text keeps a contrast ratio of at least 4.5:1.
- **Sentence classification and the results are one step and one page**, so the banner matches the four recorded steps. The page keeps the name 逐句分類. It shows the start, progress, cancel and continue controls, and below them the results (composition, attack matrix, sentence list) as soon as there are any labels, also partial ones. There is no separate results step and no "results" gate message.
- On that page, a click on a cell of the "who attacks whom" matrix shows a **detail panel** beside the matrix: the attack sentences and the defense replies linked to each. The panel shows one attack with its replies at a time and has previous and next buttons. Times open the speaker segmentation step at that sentence and move the video there.
- Update the end-to-end and component tests and the docs for the new structure.

Not in this change: the settings page and the public read-only website. Each gets its own change.

## Capabilities

### New Capabilities
- `app-shell`: home page and tiles, new analysis page, header, the four-step banner and step views (sentence classification with its results on one page), and the visual style rules.
- `attack-details`: the detail panel for a cell of the attack matrix, with paging between attack and reply pairs.

### Modified Capabilities
- `analysis-runs`: the run list becomes the tiles on the home page; reopening and resuming use the step banner instead of the run bar.
- `transcript-source`: the URL is entered on the home page and the candidates are confirmed on the new analysis page, instead of one source form.

## Impact

- Routes: new `src/routes/new/+page.svelte`; `src/routes/+page.svelte` and `src/routes/runs/[id]/+page.svelte` change; `src/routes/+layout.svelte` loses the masthead and the footer moves.
- Components: new `HomePage`, `RunTile`, `StepBanner`, `AttackDetails`; `Workspace`, `RunList`, `SourceForm`, `SpeakersStep`, `AnalysisPanel`, `Results` and `Stats` change; `src/lib/styles/app.css` is rewritten.
- Client state: `app.svelte.ts` gets the open step and step states; the step labels in `util.ts` change.
- Tests: most Playwright specs in `e2e/` and the component tests change because the page structure and the element ids change.
- No change to the server API, the saved run files or the analysis.
- The video thumbnails are loaded from YouTube image addresses; the page already loads the YouTube player.
