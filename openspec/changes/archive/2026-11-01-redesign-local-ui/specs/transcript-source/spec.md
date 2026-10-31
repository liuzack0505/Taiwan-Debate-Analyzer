# Spec Delta

## MODIFIED Requirements

### Requirement: A source is a YouTube URL with an optional reference transcript
The system SHALL start an analysis from a YouTube video URL (or an 11-character video ID) that the user enters on the home page. The optional reference transcript SHALL be entered on the new analysis page, before transcription starts. The built-in sample remains a separate choice. An input that is not a YouTube URL or video ID SHALL be refused with status 400, and an empty URL SHALL be refused before any work starts.

#### Scenario: URL only
- **WHEN** the user gives a video URL, no reference transcript, and confirms the candidates
- **THEN** the transcript is produced from the video's audio

#### Scenario: URL with a reference transcript
- **WHEN** the user gives a video URL and a reference transcript
- **THEN** the run is created for that video with the reference stored, and the video is shown in the player

#### Scenario: No URL
- **WHEN** the user submits the home form with no URL
- **THEN** the form asks for the URL and nothing is created

#### Scenario: Invalid input
- **WHEN** the input is not a YouTube URL or video ID
- **THEN** the request fails with status 400

### Requirement: Candidates are found before transcription starts
When the new analysis page opens with a valid video URL, the system SHALL start the search at once, with no button to press: it reads the video's title and description, finds the candidates and the moderator from them, and shows them as an editable list before any audio is downloaded. The user SHALL be able to find them again, add a candidate with a name and an optional ballot number, rename, renumber and remove candidates, and set the moderator.

#### Scenario: Search starts by itself
- **WHEN** the user opens the new analysis page with a valid URL
- **THEN** the search starts at once, a message says that it is running, the candidate list is shown empty and editable, and the start button for transcription is not offered until it ends

#### Scenario: Names found
- **WHEN** the description lists three candidates and the host
- **THEN** the new analysis page shows them as an editable list and no audio is downloaded until the user starts

#### Scenario: Nobody found
- **WHEN** the title and description name nobody
- **THEN** the list is empty, the user can add names or start with none, and transcription still works

#### Scenario: Name finding fails
- **WHEN** the model call that finds the names fails
- **THEN** the page shows an empty list with the reason, and the user can add names or start anyway

#### Scenario: Find again
- **WHEN** the user chooses to find the candidates again on the new analysis page
- **THEN** the video title and description are read again and the list is replaced by the new result
