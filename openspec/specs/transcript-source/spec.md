# transcript-source Specification

## Purpose
Define the single place where an analysis starts: a YouTube video with an optional reference transcript, what the system detects in that transcript, and how text, timing and punctuation are taken from the best available source to produce the cues that the rest of the system uses.

## Requirements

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

### Requirement: The reference transcript can be in any common form
The system SHALL read a reference transcript given as SRT or VTT cues, as lines that start with a time such as `[mm:ss]` or `mm:ss`, or as plain text without any time. A speaker label at the start of a line (the name of a confirmed candidate or of the moderator, with or without a title, followed by a colon) SHALL NOT become part of the transcript text. A colon after any other words SHALL stay in the text.

#### Scenario: SRT or VTT
- **WHEN** the reference is SRT or VTT
- **THEN** its cues keep their start and end times and their text

#### Scenario: Times at the start of lines
- **WHEN** every line starts with a time
- **THEN** each line is a cue starting at that time and ending at the next line's time

#### Scenario: Plain text
- **WHEN** the reference has no times
- **THEN** it is read as text without timing

#### Scenario: Speaker labels
- **WHEN** a line starts with the name of a confirmed candidate or the moderator followed by a colon, such as "賴清德：" or "賴清德先生：", or is only that label
- **THEN** the label is not part of the text

#### Scenario: A colon that is not a speaker label
- **WHEN** a line starts with other words before a colon, such as "好的，請說：" or "賴清德說：", or with a name that is not a confirmed one
- **THEN** the line stays as it is

### Requirement: What the reference lacks is detected
The system SHALL decide for a reference transcript whether it has timestamps and whether it has sentence punctuation, and SHALL treat a text as having punctuation when it has at least one sentence-ending mark (。？！) per 100 characters on average. A text with only commas or other weak marks counts as having no sentence punctuation.

#### Scenario: Plain text with periods
- **WHEN** a plain text has about three periods per 100 characters
- **THEN** it is detected as having punctuation and no timestamps

#### Scenario: Only commas
- **WHEN** a text has commas but almost no periods, question marks or exclamation marks
- **THEN** it is detected as having no sentence punctuation

### Requirement: Audio and cloud transcription are used when something is missing
The system SHALL download the video's audio and transcribe it in the cloud when there is no reference transcript, when the reference has no timestamps, or when the reference has no sentence punctuation. It SHALL NOT download the audio or call the transcription service when the reference has both timestamps and sentence punctuation.

#### Scenario: Complete reference
- **WHEN** the reference has timestamps and punctuation
- **THEN** no audio is downloaded and no transcription request is made

#### Scenario: No timestamps
- **WHEN** the reference has punctuation but no timestamps
- **THEN** the audio is transcribed and the times come from it

#### Scenario: No punctuation
- **WHEN** the reference has timestamps but no sentence punctuation
- **THEN** the audio is transcribed and the punctuation comes from it

### Requirement: Text, time and punctuation come from the best source of each
The final transcript SHALL use the reference text when a reference is given and the cloud transcript text otherwise; the reference timestamps when it has them and otherwise the times of the cloud transcript's characters; and the reference's punctuation when it has sentence punctuation and otherwise the cloud transcript's punctuation.

#### Scenario: Reference without timestamps
- **WHEN** a reference with punctuation is combined with the cloud transcript of the video
- **THEN** the cues contain the reference's text and punctuation, with the times of the matching speech

#### Scenario: Reference without punctuation
- **WHEN** a reference with timestamps and no punctuation is combined with the cloud transcript
- **THEN** the cues keep the reference's text and times, and the cloud transcript's sentence marks appear at the matching positions

#### Scenario: No reference
- **WHEN** there is no reference
- **THEN** text, times and punctuation all come from the cloud transcript

### Requirement: Two sources are aligned by their characters
When the reference and the cloud transcript are both used, the system SHALL align their texts by characters, SHALL keep every character of the reference text, and SHALL place the cloud times and marks at the matching positions of the reference text. Stretches of the reference that the alignment cannot match SHALL get times interpolated between their matched neighbours and no marks of their own.

#### Scenario: Misheard words
- **WHEN** the cloud transcript spells a word differently from the reference
- **THEN** the reference's spelling is kept and the surrounding times and marks still line up

#### Scenario: Text the video does not contain
- **WHEN** the reference has a stretch with no matching speech
- **THEN** that stretch keeps its text with interpolated times and the rest of the transcript is not shifted

#### Scenario: Long video
- **WHEN** a 96-minute reference is aligned to its cloud transcript
- **THEN** the alignment finishes within seconds

### Requirement: Cues are cut at every punctuation mark
The system SHALL cut the final text into cues at every punctuation mark (，。？！、；), SHALL keep the mark at the end of its cue's text, and SHALL give every cue a start and end in seconds taken from the characters it contains. For a reference with timestamps, the time inside a long cue SHALL be interpolated by character count. Cues SHALL be ordered, non-empty, with no cue ending after the next begins.

#### Scenario: Cloud transcript
- **WHEN** the cloud text is 「獨裁和阿爸的經營底下，不僅弊病叢生，也是弊案不斷。」
- **THEN** it becomes three cues, each ending with its mark and each timed from its own characters

#### Scenario: Reference with one time per paragraph
- **WHEN** a reference cue is a whole paragraph with several sentences
- **THEN** it is cut at its marks and each part gets a time interpolated by character count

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

### Requirement: The confirmed candidates are used for the whole run
Transcription SHALL start only when the user starts it. The confirmed list SHALL be stored with the run, SHALL be sent to the speech model as keyword hints, and SHALL be the candidates of the speaker step.

#### Scenario: User edits the list
- **WHEN** the user removes a wrong name and adds a missing one before starting
- **THEN** the keyword hints and the speaker step's candidates use the edited list

#### Scenario: Not started yet
- **WHEN** the user has entered a URL and has not pressed the start button
- **THEN** no run is created and no audio is downloaded

### Requirement: Runs saved before this source form still open
A run saved from pasted text or from a caption-based or local-transcription YouTube source SHALL open, be listed and be analyzed as before, including its saved cues, speakers and analysis.

#### Scenario: Old pasted run
- **WHEN** the user reopens a run that was made from pasted text
- **THEN** it opens with its saved cues and no video, and can be analyzed

#### Scenario: Old YouTube run
- **WHEN** the user reopens a run whose cues came from captions or the local speech model
- **THEN** it opens with its saved cues and can be analyzed

### Requirement: A new run keeps its video and title from the start
When a transcription creates a new run, the run SHALL record the video id and the title of the video at once, before the audio is processed, using the title that the candidate search already read when it is available. A reload during the transcription SHALL show them.

#### Scenario: Run created
- **WHEN** a transcription starts for a video whose title is known
- **THEN** the run has the video id and the title while the transcription is still running

#### Scenario: Reload during the transcription
- **WHEN** the user reloads the page of the run during the transcription
- **THEN** the thumbnail and the title are shown
