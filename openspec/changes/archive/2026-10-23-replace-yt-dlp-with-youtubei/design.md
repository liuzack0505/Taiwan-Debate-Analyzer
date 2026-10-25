# Design

## Context

`lib/youtube.js` exports `fetchTranscript(input)`. It currently tries `viaYtDlp` (spawns `yt-dlp -J` to list tracks, then downloads json3) and then `viaNpm` (`youtube-transcript`). Track choice lives in `chooseLang`, json3 parsing in `parseJson3`. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Same `fetchTranscript` return shape (`videoId, title, lang, auto, cues, via`).
- Preserve existing track-selection preference and cue cleanup.

**Non-Goals:**
- No change to server routes, analysis logic or UI.
- No authentication/cookie support or proxy handling.

## Decisions

1. **Use `youtubei.js` `Innertube.create()` + `getInfo(videoId)`**, reading `info.captions.caption_tracks` (each has `language_code`, `kind` (`asr` = auto), `base_url`). Alternative: `info.getTranscript()` — rejected because it exposes no track/language choice and no manual-vs-auto distinction.
2. **Fetch the chosen track as json3** by requesting `base_url` with `&fmt=json3` and reusing `parseJson3` unchanged. Alternative: parse XML — rejected to avoid new parsing code.
3. **Adapt `chooseLang` to track list** (`caption_tracks`) instead of yt-dlp's `subtitles`/`automatic_captions` maps; same preference order. Original-language auto = the `asr` track (no `tlang` translation applied).
4. **Title from `info.basic_info.title`**, avoiding the oEmbed call in the common path (kept as fallback).
5. **Fallback chain: `youtubei.js` → `youtube-transcript`.** yt-dlp code, `run()`, and the `spawn`/`fs`/`os` imports are deleted.
6. **Reuse a lazily created `Innertube` instance** (module-level promise) to avoid re-initialising per request; reset it on failure.

## Risks / Trade-offs

- [InnerTube changes break the library] → keep `youtube-transcript` fallback; pin a minimum version and note upgrade path in README.
- [Some tracks require PO tokens / return empty bodies] → treat empty body as failure so fallback runs; verify against a real auto-caption video during apply.
- [Slightly less robust than yt-dlp] → accepted trade-off for zero-install.
