# Proposal

## Why

Three steps ask a language model on OpenRouter, and each has its own setting:

| Step | Setting today | Default today |
|---|---|---|
| Find the candidates (step 1) | `OPENROUTER_MODEL` | free `nvidia/nemotron-3-ultra-550b-a55b:free` |
| Suggest speakers and turn kinds (step 2, the turn model) | `TURN_MODEL` | `anthropic/claude-haiku-5.5` |
| Policy summary (step 5) | `SUMMARY_MODEL`, else `OPENROUTER_MODEL` | free Nemotron |

The owner wants to change one setting and have all three steps use that model. The free default is often rate-limited. A measurement on the real TVBS run (`46c98b66`, 2026-11-06) with Claude Haiku 5.5 found the right two candidates in 1 request (2 s, US$0.00015) and made a usable summary for both candidates in 2 requests (16 s, US$0.0044). The turn model already uses Haiku 5.5 (about US$0.012 per debate). A whole run then costs about US$0.27 on OpenRouter, and most of that (about US$0.22) is the transcription.

## What Changes

- **BREAKING** One setting, `OPENROUTER_MODEL`, picks the model for finding the candidates, for the turn model and for the policy summary. Its default becomes `anthropic/claude-haiku-5.5`.
- **BREAKING** `TURN_MODEL` and `SUMMARY_MODEL` are removed. A `.env` that sets them has no effect.
- The unit split keeps its own setting (`SPLIT_MODEL`), and the transcription keeps `TRANSCRIBE_MODEL`. They are not part of this change.
- `/api/config` reports the one model as `speakers.model` and no longer has `speakers.turnModel`.
- The documents, the example environment file and the measurement script use the one setting.
- No change to the prompts, the retries or the JSON parsing.
- **BREAKING** The speaker step no longer says that its text goes to OpenRouter; the disclosure requirement of `speaker-identification` is removed. Step 2 shows a short note with the model name and what it reads. The summary keeps its own notice.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `speaker-identification`: the configuration requirement names one model, `OPENROUTER_MODEL` with Claude Haiku 5.5 by default, for finding the candidates and for the turn model; the turn-model requirement no longer names `TURN_MODEL`; the disclosure requirement is removed.
- `policy-summary`: the summary uses that same model; there is no separate summary setting.

## Impact

- Code: `src/lib/server/speakers.ts` (`DEFAULT_MODEL`, comments), `src/lib/server/turn-names.ts` (`turnModel`, `DEFAULT_TURN_MODEL` removed; uses `modelName()`), `src/lib/server/policy-summary.ts` (`summaryModel` removed; uses `modelName()`), `src/lib/server/summary-job.ts`, `src/routes/api/config/+server.ts`.
- Tests: `test/app-settings.test.ts`, `test/turn-names.test.ts`, `test/turn-names-server.test.ts`, `test/policy-summary.test.ts`, `test/unit-split.test.ts`.
- Scripts: `scripts/measure-turns.ts` sets `OPENROUTER_MODEL` from its argument.
- Docs: `.env.example`, `README.md`, `README.en.md`, `AGENT.md`.
- Cost: steps 1 and 5 now cost about US$0.005 per run together instead of nothing. No new key or dependency.
