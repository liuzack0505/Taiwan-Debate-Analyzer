## Why

Speakers used to be assigned by a regex over the host's announcements plus hand-edited dropdowns; it breaks on other phrasings and on Whisper's misheard words, and fixing a 1,600-cue transcript by hand is tedious. Whisper also misspells candidate names ("同友宜" for "侯友宜"). One LLM call over the whole transcript can both split the speakers and fix those names, and the video's title and description usually carry the right names (and often a per-turn timestamp list), which makes both jobs more reliable.

## What Changes

- **Speaker split and candidate-name correction in one LLM call.** The whole transcript goes to the model in a single call (OpenRouter, Nemotron 3 Ultra free by default; plain `fetch`). It returns a list of **segments** in a fixed JSON format (`state`, `speaker` = `host` | `candidate_N` | `other`, the cue range with its `time`, `trimmed` true/false with a `reason`, and a short `note`) plus a list of candidate-name corrections. No windowing, no per-cue labels. After it succeeds the flow goes straight to the Jev classification.
- **The LLM also suggests what should be trimmed** (advertisements, music, off-topic parts) by setting `trimmed: true` on a segment. **Nothing is deleted:** trimmed segments stay in the transcript and the raw data and are **shown in the UI** (dimmed with the reason, hatched on the timeline, with a summary of how much was flagged); trimmed segments are left out of the Jev analysis.
- **Candidates are found automatically** (no candidate editor): an LLM first reads the video's title and description, and the opening of the transcript if that finds nobody. Names must literally appear in the text read. For YouTube this runs *before* Whisper so the names can be given to Whisper as a hint (`buildWhisperPrompt`, already built).
- The title and description go into the split call as context; when the description has a timestamp schedule (`2:35 侯友宜先生`), it is parsed and given as a hint for where each turn begins.
- Candidate-name correction is limited to candidate names; other misheard words and other people's names are out of scope. Corrections are applied by plain string replacement from the original text (re-running never compounds), listed on the page, and the originals are kept.
- Output is validated (unknown speaker ids, gaps or overlaps between segments, invalid `trimmed`/`reason`, invalid corrections) with retries on malformed replies and rate limits; failure applies nothing.
- Run automatically after a transcript loads, with progress and elapsed time (the call takes minutes) and a "重新切分講者" button.
- **BREAKING**: remove the candidate editor (number/name rows, "新增候選人", remove buttons, the "請至少填一位候選人" check), the regex detector (`detectSpeakers`) and the per-turn speaker dropdowns. Speakers and candidates can no longer be hand-edited; the only fix is re-running. Ballot numbers become optional (badge falls back to speaking order).
- Needs `OPENROUTER_API_KEY`. Transcript text, title and description are sent to OpenRouter and the model provider; free models may log prompts. The page and README say so. The built-in sample ships its own candidates and speakers and needs no key.
- Out of scope: voice-based speaker diarization (tested, not adopted: see design.md), actually deleting trimmed content, editing detected candidates or trim flags by hand, Jev-based text splitting (kept only as an experiment script).

## Capabilities

### New Capabilities
- `speaker-identification`: Finding who the candidates are, splitting a transcript into host and candidate turns, and correcting candidate names, with no manual editing.

### Modified Capabilities
- `audio-transcription`: Whisper is given known candidate names as a hint (delta spec in this change).

## Impact

- Code: pure helpers in `lib/speakers.js` (done: validation, schedule, corrections; new: candidate discovery), `lib/videometa.js` (done), `POST /api/speakers` (done for the split; new: discovery and the candidates response), `fetchTranscript({ names })` for the Whisper hint, `public/app.js` (progress with elapsed time, read-only candidates, remove the candidate editor), `public/index.html`, `.env.example`, README/AGENT.md.
- Dependencies: none added.
- Time: the single call takes about 12–21 minutes on the free model for a 95-minute debate (measured); the UI says so.
- Sequencing: `record-analysis-runs` waits for this change.
