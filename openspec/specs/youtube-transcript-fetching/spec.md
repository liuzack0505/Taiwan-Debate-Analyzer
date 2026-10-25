# youtube-transcript-fetching Specification

## Purpose
Turn a YouTube link or video ID into timestamped caption cues using only the project's npm dependencies, choosing the best available caption track and falling back across sources.

## Requirements

### Requirement: No external binary required
The system SHALL fetch YouTube captions using only dependencies installed via `npm install`, and SHALL NOT require or invoke any separately installed command-line tool.

#### Scenario: Fresh machine without yt-dlp
- **WHEN** a user who has only Node.js and the project's npm dependencies requests a transcript for a video that has captions
- **THEN** the transcript is returned successfully

### Requirement: Caption track selection
The system SHALL choose a caption track preferring, in order: manually uploaded Chinese tracks (zh-TW, zh-Hant, zh, zh-HK, zh-Hans, zh-CN, then any zh-*), original-language Chinese auto captions (not machine-translated), any other Chinese auto caption, then the first available manual track. The result SHALL report the chosen language and whether it is auto-generated.

#### Scenario: Manual track available
- **WHEN** a video has both a manual zh-TW track and auto captions
- **THEN** the manual zh-TW track is used and `auto` is false

#### Scenario: Only auto captions
- **WHEN** a video has only auto-generated captions
- **THEN** the original-language auto track is used and `auto` is true

### Requirement: Timestamped cues
The system SHALL return an ordered list of cues, each with `start` and `end` in seconds and non-empty `text`, where no cue's end exceeds the next cue's start.

#### Scenario: Overlapping auto-caption timing
- **WHEN** a track's cues overlap in time
- **THEN** each cue's end is clipped to the next cue's start

### Requirement: Fallback source
If the primary source fails or returns no cues, the system SHALL attempt a secondary caption source before reporting failure.

#### Scenario: Primary fails
- **WHEN** the primary source throws an error and the secondary source has captions
- **THEN** the transcript is returned from the secondary source

### Requirement: Failure reporting
If no source yields cues, the system SHALL fail with HTTP status 502 and a message listing each source's error; an unparseable video URL SHALL fail with status 400.

#### Scenario: Video without captions
- **WHEN** a video has no captions in any source
- **THEN** the request fails with status 502 and a message naming each source's error

#### Scenario: Invalid input
- **WHEN** the input is not a YouTube URL or video ID
- **THEN** the request fails with status 400
