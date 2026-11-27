## Why

Eight steps call a language model through OpenRouter: candidate discovery, the turn model, unit splitting, the exchange pass, the recheck, the discussion points, and the policy summary. The OpenRouter client is now in its own module, `model-call.ts`, but each step still does these parts its own way:

- **Asking again.** Four steps ask the model again after a bad answer but do not show the model that answer, so it cannot see what to fix. The other three steps do show it.
- **Cost.** The cost of discovery, the turn model, unit splitting and the summary is never recorded.
- **When OpenRouter is off.** All OpenRouter steps turn off when the *Jev* key is missing, but the summary has no check at all.
- **Test fakes.** Tests replace six separate `deps.chatFn` objects.

## What Changes

- **One ask-and-check helper.** Every model request goes through one helper. When an answer fails its check, the helper asks again and sends the model its bad answer with the reasons. This is a small behaviour change for discovery, the turn model, unit splitting and the summary.
- **Cost for every step.** The steps that make model requests save the summed OpenRouter cost in their result files:
  - unit splitting (`units.json`);
  - discovery, the turn model and suggestions (`speakers.json`);
  - the policy summary (`summary.json`);
  - the analysis, as today.
- **Which key turns which step on.** The OpenRouter steps depend only on the OpenRouter key. `MOCK=1` turns off every paid request: Jev, OpenRouter and transcription. Without a Jev key, only the classification uses the keyword classifier. The OpenRouter steps still run when the OpenRouter key is set.
  - **BREAKING:** with an OpenRouter key and no Jev key, the app now sends unit-split, turn-model, exchange, recheck and point requests, which cost money.
- **The summary without a model.** The summary refuses to start with 409 when it cannot call a model (`MOCK=1` or no OpenRouter key). The 409 says how to set the key. Today every candidate fails one by one instead.
- **One seam for tests.** One adapter seam in `model-call.ts` replaces the six `deps.chatFn` objects. Tests install one fake adapter.
- **Error name.** `SpeakerError` is renamed to `ModelCallError`.

## Capabilities

### New Capabilities

- `model-requests`: how every request to a language model behaves. It covers asking again with the bad answer, recording the cost with the step, and which setting turns the requests off.

### Modified Capabilities

- `app-runtime`: "Settings come from the .env file". Without a Jev key, only the classification is mocked. `MOCK=1` is the mock mode that sends no paid request.
- `app-settings`: "API keys are shown only as set or not set" and "Saving writes .env and applies at once". The scenarios about the Jev key talk about the keyword classifier, not mock mode.
- `policy-summary`: the summary refuses to start without a usable model.

## Impact

- **Code:** `src/lib/server/model-call.ts` (the helper, the adapter seam, the gate, `ModelCallError`) and the 8 callers: `speakers.ts`, `turn-names.ts`, `unit-split.ts`, `exchanges.ts`, `recheck.ts`, `discussion-points.ts`, `policy-summary.ts`, `summary-job.ts`. Also `units.ts`, `jev.ts` (`isMock`), the speaker routes, `api/config`, `hooks.server.ts` (the start message), `AGENT.md` and `CONTEXT.md`.
- **Files on disk:** `units.json`, `speakers.json` and `summary.json` get a `modelCost` field. Old runs are not filled in (no old-run compatibility).
- **Tests:** every test that patches `deps.chatFn` or sets a fake `TYPESAFE_API_KEY` to turn OpenRouter on. In the e2e setup, `MOCK=1` becomes "no Jev key", and the fake OpenRouter answers the request kinds it does not answer today.
