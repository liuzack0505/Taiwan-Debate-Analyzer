# Spec Delta

## ADDED Requirements

### Requirement: The speech model also tells where the voice changes
Every cloud transcription request SHALL ask the speech model for speaker diarization. The system SHALL keep, with the transcript, the voice segments it returns: for each segment its start and end time in the video, its voice label, the audio piece it came from, and its text in Traditional characters. A voice label SHALL be read only inside its own audio piece, because the labels start again in every piece.

#### Scenario: Voice segments are kept
- **WHEN** a video is transcribed in the cloud
- **THEN** the saved transcript holds the voice segments of every piece, with times in the video, not in the piece

#### Scenario: Labels belong to their piece
- **WHEN** voice 0 in one piece and voice 0 in the next piece are different people
- **THEN** the saved segments keep the piece of each label, so the two are never read as the same voice

#### Scenario: Diarization not returned
- **WHEN** the service returns a piece with text but without voice labels
- **THEN** the transcription succeeds, and that piece has no voice segments

#### Scenario: Reference transcript
- **WHEN** a reference transcript without times is given and the audio is still transcribed in the cloud for the times
- **THEN** the voice segments of the cloud transcription are kept as well

### Requirement: Sources without audio have no voice segments
A transcript made with no cloud transcription (a reference transcript with times and punctuation, or the built-in sample) SHALL have no voice segments, and SHALL be used without them.

#### Scenario: Sample
- **WHEN** the user loads the built-in sample
- **THEN** the run has no voice segments and nothing fails
