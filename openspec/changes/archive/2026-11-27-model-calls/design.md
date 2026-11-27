## Context

See proposal.md for the reasons. The current state (branch `refactor`, after the first, behaviour-preserving step):

- **`model-call.ts`** has the OpenRouter client:
  - `chat` (text only) and `chatFull` (text and usage), with retry and backoff;
  - `hasKey`, `modelName`, `parseJsonLoose`, `SpeakerError`;
  - two function types: `TextChatFn` (text only) and `ChatFn` (text and usage).
- **Ask-again loops.** There are 8 of them. In 4 (discovery, `splitTurn`, `nameTurns`, `summarizeCandidate`) the retry adds only `上一個回應無法使用：…`. In 4 (`exchangeTurn`, `recheckBatch`, `titlePoints`, `issuePoints`) the retry sends `base + assistant(bad answer) + user(reasons)` and keeps the best partial answer.
- **Cost.** Only the requests with `usage: { include: true }` (exchange, recheck, points) return `usage.cost`. `chat()` drops the usage.
- **Gates.**
  - `canSplit`, `canName`, `canExchange` and `canRecheck` are `!isMock() && key`, where `isMock()` in `jev.ts` is `MOCK=1 || no Jev key`.
  - Discovery, rediscover and the summary check only `hasKey()`, or nothing at all.
  - Transcription calls OpenRouter's audio endpoint and is never gated.
- **Test seams.** There are six `deps.chatFn` objects: `unit-split`, `turn-names`, `summary-job`, `exchanges`, `recheck`, `discussion-points`. Some functions also take a `chatFn` option.
- **e2e.** The e2e run uses `MOCK=1` together with a fake OpenRouter key and endpoint.

## Goals / Non-Goals

**Goals:**
- One interface for "ask the model and check the answer". It hides the retry, the re-ask with the bad answer, the cost and the cancel.
- One adapter seam with two adapters: OpenRouter, and a fake that tests install.
- One gate, `modelsOn()`, for every OpenRouter step.

**Non-Goals:**
- No change to the prompts, the checks of each step, the fallbacks, or the worker pools.
- No change to the Jev client or the transcription chunking.
- No UI for the new costs. They are saved only; showing them is a later change.

## Decisions

### 1. The adapter seam

`model-call.ts` keeps one module-level adapter, `let adapter: ChatAdapter = openRouter`. `ChatAdapter` is the current `ChatFn` shape: `(messages, opts) => Promise<{ content, usage }>`. `setModelAdapter(fake)` installs a fake and returns a restore function; only tests call it.

`TextChatFn` and `chat()` are removed. Every caller gets the usage, so every caller can sum the cost. The `chatFn` options on the step functions and the six `deps` objects are removed, and tests install the one fake instead.

*Alternative:* pass the adapter as an argument through every step. Rejected, because the steps are reached through background jobs and routes, so the argument would have to travel through 3–4 layers.

### 2. `askChecked`, the ask-and-check helper

```ts
askChecked<T>({ messages, check, retries, signal, model, request })
  → { value: T | null, errors: string[], requests: number, cost: number }
```

- `check(content)` parses and checks one answer and returns `{ value?, errors }`. A parse error becomes `['不是 JSON：…']`.
- The helper keeps the last answer that gave a value, as `exchangeTurn` does today.
- After a failed check, the next request is `base + { assistant: badAnswer } + { user: 這個回答有問題，請修正後重新輸出完整的 JSON：\n<reasons> }`. This is the wording the exchange pass uses today, with at most 40 reasons.
- A `ModelCallError` from the adapter (no key, network, rate limit after its retries, cancel) is not a bad answer, so it is rethrown at once.
- The helper adds `usage: { include: true }` to every request, so OpenRouter returns the cost.

Each step keeps its own decision about a result that is still bad:
- unit split → fallback;
- turn model → no names;
- discovery → no candidates and a warning;
- summary → error;
- exchange, recheck, points → the partial answer plus the recorded errors.

### 3. One gate

- `mockMode()` is `MOCK === '1'`.
- `modelsOn()` is `!mockMode() && hasKey()`.
- `canSplit`, `canName`, `canExchange` and `canRecheck` become `modelsOn()`, and so do discovery, rediscover (409 when off) and the summary (409 when off, decision 5).
- `isMock()` in `jev.ts` keeps its meaning for the classification only (`mockMode() || no Jev key`), and `/api/config` still reports `mode: 'mock'|'jev'` from it.
- Transcription: in mock mode, `buildTranscript` refuses the audio path with the transcription's own error type, `CloudAsrError('模擬模式（MOCK=1）不送語音辨識…')`. A reference with its own times and punctuation still works, because it needs no audio.
- The start log names both states. Example: `逐句分類：關鍵字（沒有 TYPESAFE_API_KEY）；語言模型：OpenRouter`.

### 4. Where the cost is saved

| Step | File | Field |
|---|---|---|
| unit split | `units.json` | `modelCost`: the sum over the turns split; a `changed` run adds to the cost of the turns it keeps, and `all` starts from 0 |
| discovery + turn model (`api/speakers`, first time) | `speakers.json` | `modelCost` |
| suggest, rediscover | `speakers.json` | `modelCost` = saved + new |
| policy summary | `summary.json` | `modelCost`; `continue` adds to the kept cost |
| analysis | `analysis.json` | `meta.modelCost`, unchanged |

The pre-run candidate search (`/api/candidates`, before a run exists) has nowhere to save its cost. It logs the cost to the console only. When a candidate's summary still fails after its re-asks, `summarizeCandidate` throws an error that carries the cost, so the summary still adds the cost of the failed requests.

### 5. The summary refuses without a model

`startSummary` checks `modelsOn()` before `startJob`. When it is off, it answers 409 with `沒有設定 OPENROUTER_API_KEY：…` or `模擬模式（MOCK=1）不送政見摘要的請求`. This is checked first, so no step state changes.

### 6. `SpeakerError` → `ModelCallError`

This is a plain rename in about 20 files, with no alias kept (no compatibility code).

### 7. e2e and the HTTP tests

`e2e/support.ts` and the HTTP tests that talk to a fake OpenRouter drop `MOCK=1` and set `TYPESAFE_API_KEY: ''`, so the classification uses keywords. An empty value is safe, because `process.loadEnvFile` does not replace an existing empty value, so a real key in the project `.env` is never used. The OpenRouter key and the fake endpoint stay. Test servers that need no model keep `MOCK=1`, and that now also keeps them from using a real OpenRouter key in `.env`.

The shared `test/helpers/model-answers.ts` (`basicAnswer`) gives the minimal valid answer per step:
- split: one unit per sentence, the same as the old fallback;
- turns: no names;
- links: no links;
- recheck: no change;
- points: one point per track.

The e2e explore tests depend on the mock reply links, and the mock links need the classification labels, which a fake model never sees. So a test-only switch, `DEBATE_TEST_MOCK_REPLIES=1`, makes `canExchange()` false: the link pass, the recheck and the points use the mock path, while discovery, the turn model, the split and the summary ask the fake. `startSite` sets it. It follows the existing test-only settings (`ANALYSIS_BATCH_DELAY_MS`, `DEBATE_TEST_AUDIO`).

The original plan for the e2e fake is kept below for reference.

The fake `/chat` already recognises the exchange and summary prompts. It learns the unit-split, turn-model, recheck and point prompts from a marker in each system prompt, and gives the smallest valid answer to each:
- split: one unit per turn;
- turn model: no names;
- recheck: keep every answer;
- points: one point per track.

Expectations that change because these steps now run are updated in the same task.

## Risks / Trade-offs

- **[More requests and cost for an owner with an OpenRouter key and no Jev key]** → This is the intended change (BREAKING in the proposal). The settings page already says which key does what.
- **[The re-ask is longer (it holds the bad answer), so it costs more tokens]** → Retries are 1–2 per request, and the cost is now recorded, so the owner can see it.
- **[The e2e fake must recognise 4 more prompt kinds]** → Each recognises a fixed marker string, and a test fails loudly on an unknown prompt instead of answering it with candidates.
- **[One module-level adapter is global state]** → Only tests set it. Each test file restores it in `afterEach`, and Vitest runs files in separate workers.

## Migration Plan

None. Old runs simply have no `modelCost` in `units.json`, `speakers.json` and `summary.json`. Rollback is reverting the commit.
