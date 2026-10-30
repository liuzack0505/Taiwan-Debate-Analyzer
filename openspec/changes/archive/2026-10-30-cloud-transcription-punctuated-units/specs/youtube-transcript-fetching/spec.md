## REMOVED Requirements

### Requirement: No external binary required
**Reason**: Caption fetching is removed; transcripts now come from the audio (cloud transcription) or from a reference transcript, and the audio download uses a helper binary that is fetched automatically.
**Migration**: See `audio-transcription` ("No manual installation") and `transcript-source`.

### Requirement: Caption track selection
**Reason**: Captions have no punctuation and more recognition errors than the cloud transcript, so they are no longer a transcript source.
**Migration**: None.

### Requirement: Timestamped cues
**Reason**: The cue format is defined for every source in `audio-transcription` ("Same cue format") and `transcript-source` ("Cues are cut at every punctuation mark").
**Migration**: See those requirements.

### Requirement: Fallback source
**Reason**: There are no caption sources to fall back between.
**Migration**: None.

### Requirement: Failure reporting
**Reason**: Caption failures no longer exist. Refusing an unparseable URL moves to `transcript-source`, and failures of the audio download and transcription are in `audio-transcription`.
**Migration**: See "A source is a YouTube URL with an optional reference transcript" and "Failure reporting" in `audio-transcription`.
