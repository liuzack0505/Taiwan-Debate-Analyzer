# Proposal

## Why

The analyses live only on one computer, in the local app. People who want to read a result must run the app and have the data folder. The reviewed design already has two public pages, a list of analyses and a result page that plays the video next to the sentences. The public site should be plain static files that any static host can serve, with no server, no API keys and nothing that can change the data.

## What Changes

- Add a **publish control** to the sentence classification page of the local app. For a finished analysis, it copies a small **bundle** to an `examples/` folder in the project and adds the analysis to `examples/index.json`. The user can publish again after a change, or take the analysis away. The control shows whether the published copy is current.
- The bundle holds only what the public pages show: title, video, candidate names, the sentences with their categories (manual corrections already applied), the links from replies to attacks, and the policy summary when it exists. It holds no reference transcript, source address, video description, confidence numbers or model names.
- Add a **public website** with two pages, as in the design:
  - the home page (`/`): a title and a list of the published analyses as cards (thumbnail, length, title, candidates, publish date);
  - the analysis page (`/a/<id>`): header with the candidates, policy summary, composition of each candidate's speech, the attack table with its detail panel, and the sentence classification with the video at full width and the sentences scrolling like a teleprompter in step with the video. Each sentence has the color of its category, and a floating card with the details appears when the pointer is on it.
- The public site is **built** into a folder of static files together with a copy of `examples/`. The pages **fetch** their data from those files and call nothing else.
- Update the tests and the docs.

Not in this change: the settings page, and any choice of where to host the built folder.

## Capabilities

### New Capabilities
- `analysis-publishing`: publishing a finished analysis from the local app to the `examples/` folder as a bundle, the index, publishing again, taking it away, and the state of the control.
- `public-site`: the static public website: the build, the home page, the analysis page with the synced teleprompter, and what visitors can and cannot do.

### Modified Capabilities
- `app-shell`: the sentence classification page gets the publish control as one more part of the design.

## Impact

- New: `src/lib/shared/publish.ts` (the bundle), `src/lib/server/publish.ts` and `src/routes/api/runs/[id]/publish/+server.ts`; `PublishControl.svelte` in the local app.
- New public site: `src/public/` (its own routes and components), `vite.public.config.ts` and the script `npm run build:public`. It reuses the style tokens, `Stats`, `AttackDetails`, `Player` and the shared sentence and attack code.
- New dev dependency: `@sveltejs/adapter-static`.
- New folder `examples/` in the repository (committed on purpose: it is the public data); the environment variable `EXAMPLES_DIR` changes its place.
- No change to the saved run files, the analysis or the other server routes.
- The public pages load video thumbnails and the player from YouTube, as the local app does.
