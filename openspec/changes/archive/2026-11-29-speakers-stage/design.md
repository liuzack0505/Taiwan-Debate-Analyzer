## Decisions

### 1. The interface

```ts
candidatesForUrl(url): { videoId, title, candidates, moderator, warning }
discoverSpeakers({ cues, videoId?, runId? }): SpeakersFile & { warning, runId? }
suggestAgain(runId): { run, speakers, suggested }
rediscover(runId): { run, speakers, addedCandidates, skippedCandidates, suggested }
saveSpeakers(runId, { marks, candidates, sections } | { speakers, candidates }): { run, speakers? }
```

The response bodies are the same as before, so the page and the HTTP tests do not change.

### 2. Private helpers

- **`findCandidates(meta, cues, signal?)`:** if there is no model, if nobody is found, or if the model output cannot be used, it returns an empty list and the reason. It never blocks the user.
- **`savedSpeakers(got, verb)`:** checks that the transcript and the speakers are there, that the run is not the sample, and that no other step is running.
- **`cancellable(runId, work)`:** runs the work through `trackRequest`. After an abort it always throws `RunError('已取消', 409)`.

### 3. Cancellation

Every paid request of the step now goes through `trackRequest`:

- the first suggestion with a run goes through `runInRequest`, which uses `trackRequest`;
- re-suggest and rediscover go through `cancellable`.

So `cancelRequest` and `cancelAll` stop all of them. The run's files change only after the work finishes.
