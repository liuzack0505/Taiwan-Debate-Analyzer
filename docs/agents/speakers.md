# Speakers

`src/lib/server/speakers/speaker-marks.ts`, `src/lib/rule/segment.ts`

One LLM call, through `askChecked` (`model-call.ts`): `identifyCandidates({ meta, cues })`. Tier 1 gets
only the title and description; tier 2 (tier 1 found nobody, or there is no description, e.g. pasted text)
also gets the first ~8 minutes of the transcript. `validateCandidates` keeps a name only if (after
`stripHonorific`) it occurs literally in the text that was read, de-duplicates, caps at 12, and keeps a
ballot number only if the text says "N號". It throws a 502 when nobody is found; `POST /api/speakers`
catches that (and any other `ModelCallError`) and completes with no candidates plus a `warning`.

The speakers themselves are the user's **marks**: `[{ cue, speaker, suggested? }]`, sorted, one per cue
at most; `speaker` is `mod`, `other`, `skip` or a candidate id; before the first mark everything is the
host. `speakersFromMarks` gives each cue's speaker (`skip` → `other`), `segmentsFromMarks` the turns
(`state`, `host`/`candidate_K`/`other`, `from`, `to`, `time` from the cues, `trimmed` + reason
"使用者標記略過" for skip). `marksFromSpeakers(speakers, trimmedFlags(segments, n))` makes marks from per-cue
speakers: the sample route uses it, so a sample's speakers.json has marks like every other run; tests use it too. The page reads `marks` as saved and converts nothing.
`mergeCandidates(existing, found)` (match by name, keep existing, new ids = first unused `c<k>`, cap 12) and `mergeSuggestedMarks({ saved, suggestions })` (reads `saved.marks`) are shared by `/speakers/suggest` and `/speakers/rediscover`; both, like the first suggestions, use `suggestTurns` (the turn model on the voices) and pass its kinds to `assignment`, which fills only turns with no kind. `speakers.json` for a manual run: `{ manual: true, tier, candidates, moderator,
marks, segments, speakers, trimmedSeconds, usedMeta, meta: { title, description ≤10,000 chars } }`.

Skipping is a flag, not a deletion: skipped cues stay in `app.assignment.cues` (flag `trimmed`), are shown dimmed, and
are excluded from analysis via `analysisSpeakers()`. The candidate names the user confirmed before transcription are reused by `POST /api/speakers` (no second discovery; confirmed but empty means tier 2 only).
