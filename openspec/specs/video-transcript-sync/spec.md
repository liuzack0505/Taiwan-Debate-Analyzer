# video-transcript-sync Specification

## Purpose
Keep the embedded YouTube video and the transcript in step in both directions, so users can read the transcript and watch the video at the same time: the transcript follows playback and seeking, and clicking a sentence moves the video.

## Requirements

### Requirement: Current sentence follows playback
While a YouTube video is loaded with its transcript, the system SHALL mark the transcript sentence whose time range contains the video's current position as the current sentence, updating as playback advances.

#### Scenario: Playing
- **WHEN** the video plays
- **THEN** the current-sentence marker moves to each next sentence as its start time is reached

#### Scenario: Between sentences
- **WHEN** the current position falls in a gap between two sentences
- **THEN** the most recently started sentence stays marked

#### Scenario: Before the first sentence
- **WHEN** the current position is before the first sentence starts
- **THEN** no sentence is marked

### Requirement: Progress-bar seeking updates the transcript
When the user seeks using the video's own progress bar, whether playing or paused, the system SHALL update the current sentence to match the new position without further user action.

#### Scenario: Drag while paused
- **WHEN** the video is paused and the user drags the progress bar to a new time
- **THEN** the transcript marks and shows the sentence at that time

#### Scenario: Drag while playing
- **WHEN** the user drags the progress bar during playback
- **THEN** the transcript jumps to the sentence at the new time and keeps following playback

### Requirement: Sentence click seeks the video
Clicking a transcript sentence's timestamp SHALL move the video to that sentence's start time and start playback. When speakers cannot be edited (the built-in sample, or before the speaker step is done), clicking the sentence text SHALL do the same. When speakers can be edited, clicking the sentence text SHALL open the speaker list for that sentence and SHALL NOT move the video.

#### Scenario: Click sentence text
- **WHEN** the user clicks the text of a sentence while speakers can be edited
- **THEN** the speaker list for that sentence opens and the video does not move

#### Scenario: Click sentence timestamp
- **WHEN** the user clicks the timestamp of a sentence
- **THEN** the video seeks to that sentence's start, plays, and that sentence becomes the current sentence

#### Scenario: Click sentence text when speakers cannot be edited
- **WHEN** the user clicks the text of a sentence in the built-in sample
- **THEN** the video seeks to that sentence's start, plays, and that sentence becomes the current sentence

### Requirement: Auto-scroll with manual override
The system SHALL scroll the transcript to keep the current sentence visible while following. If the user scrolls the transcript manually, the system SHALL stop auto-scrolling and offer a control to resume; clicking a sentence or using that control SHALL resume following.

#### Scenario: Follow during playback
- **WHEN** the current sentence moves outside the visible transcript area and the user has not scrolled manually
- **THEN** the transcript scrolls to bring it into view

#### Scenario: User scrolls away
- **WHEN** the user scrolls the transcript by hand during playback
- **THEN** the transcript stops auto-scrolling, the current sentence is still highlighted, and a "follow playback" control is shown

#### Scenario: Resume
- **WHEN** the user clicks "follow playback"
- **THEN** the transcript scrolls to the current sentence and resumes following

### Requirement: Sources without video
When the transcript has no video (pasted text or sample data), the system SHALL NOT show sync controls or highlights, and sentence clicks SHALL do nothing to any video.

#### Scenario: Pasted transcript
- **WHEN** the user loads a pasted transcript
- **THEN** no video is shown and no current-sentence marker or follow control appears

### Requirement: Player unavailable
If the video player cannot be loaded (for example the YouTube player script is blocked), the transcript SHALL remain readable and usable, and sync features SHALL be inactive without errors shown to the user beyond a short notice.

#### Scenario: Script blocked
- **WHEN** the YouTube player script fails to load
- **THEN** the transcript is displayed normally and a notice says the video sync is unavailable
