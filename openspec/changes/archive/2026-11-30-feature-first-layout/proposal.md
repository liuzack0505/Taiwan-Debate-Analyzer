## Why

The owner tried a layer-first layout (`server/`, `shared/`, `client/`, `components/` with feature folders inside) and decided the frontend is easier to work in when it is grouped the way a person sees it: page, then feature, then layer. The backend stays independent. `shared/` mixes two things that change for different reasons: the data shapes that the backend and the frontend exchange, and the rules both sides must compute the same way.

## What Changes

- **Reset `refactor` to 444e286** (before the layer-first grouping, including its `#lib` commit) and build this layout instead; one force push at the end.
- **`src/lib` has four areas:** `server/` (backend), `definition/` (data shapes), `rule/` (rules both sides compute), `web/` (frontend). Imports between areas use `#lib/<area>/...`; imports inside one area are relative.
- **`server/`:** step folders `transcript/`, `youtube/`, `speakers/`, `analysis/`; core at the root; `speakers.ts` → `speaker-marks.ts`, `analysis.ts` → `analysis-job.ts`; remove `server/youtube.ts`.
- **`definition/`:** `types.ts` split by subject into `type/cue.ts`, `type/speaker.ts`, `type/unit.ts`, `type/run.ts`, `type/summary.ts`; `stages.ts`; `labels.ts` → `label.ts`.
- **`rule/`:** the other shared files.
- **`web/`:** pages `main/`, `workspace/` (frame and the five steps), `explore/`, `setting/`, and `shared/` for files of two or more pages. Code every page uses sits at the `web/` root. A page has feature folders only when it has more than one feature; a feature has layer folders (`components/`, `states/`, `utils/`) only when it holds more than one layer.
- **Tests mirror the areas** down to the feature; jsdom for `test/web/**` and `test/public/**`.

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

Every file under `src/lib` except the server core; most imports; all tests outside `test/server` and `test/public`; `vite.config.ts`, `vite.public.config.ts` (if it names paths), `scripts/`, `AGENT.md`. No user-visible change.
