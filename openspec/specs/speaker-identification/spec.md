# speaker-identification Specification

## Purpose
Find out who the candidates are and split a debate transcript into host and candidate segments in one automatic pass, flagging non-debate content and correcting misheard candidate names, with no manual editing.

## Requirements

### Requirement: Automatic speaker assignment
After a transcript is loaded, the system SHALL assign every cue to exactly one speaker, which is the host, one of the candidates the system identified, or other content, without requiring any manual labeling or data entry.

#### Scenario: Debate with announced turns
- **WHEN** a transcript of a multi-candidate debate is loaded
- **THEN** every cue is labeled as the host or an identified candidate and the transcript is grouped into speaker turns

#### Scenario: Identified names and numbers inform the result
- **WHEN** candidates were identified with names and, where available, numbers
- **THEN** a turn announced by number, order or name is assigned to that candidate

### Requirement: Structured result
The system SHALL obtain the split as an ordered list of segments that together cover every cue exactly once, each segment stating its number (`state`), its speaker (`host`, `candidate_N` for the Nth identified candidate, or `other`), the first and last cue it covers with the start and end time of that range, whether it is suggested for trimming, and, when it is, a short reason.

#### Scenario: Well-formed result
- **WHEN** the split succeeds
- **THEN** the segments are numbered in order from 1, are contiguous and non-overlapping, and cover the first cue through the last cue

#### Scenario: Times come from the cues
- **WHEN** the result is built
- **THEN** each segment's start and end time are taken from the cues it covers, not from the model's own arithmetic

#### Scenario: Trim flag needs a reason
- **WHEN** a segment is marked as trimmed
- **THEN** it carries a non-empty reason such as advertisement or music

### Requirement: Non-debate content is flagged, not removed
The system SHALL let the model suggest segments to trim, such as advertisements, music or off-topic parts, SHALL NOT delete any cue because of it, and SHALL show the flagged segments to the user, and SHALL leave flagged segments out of the analysis.

#### Scenario: Advertisement after the event
- **WHEN** the model flags the final advertisement as trimmed
- **THEN** its cues stay in the transcript, appear dimmed with the reason, and the page reports how much time was flagged

#### Scenario: Flagged content is not analyzed
- **WHEN** the user runs the analysis
- **THEN** sentences inside trimmed segments are not sent for classification

#### Scenario: Nothing flagged
- **WHEN** no segment is flagged
- **THEN** the page shows no trim notice and every cue is analyzed

### Requirement: Speaker split and name correction in one pass
The system SHALL split the speakers and correct candidate names in a single pass over the whole transcript, so that a speaker's turn is never broken at an artificial processing boundary, and SHALL go on to the classification step only after that pass has succeeded.

#### Scenario: Ninety-minute debate
- **WHEN** a transcript with about 1,600 cues is processed
- **THEN** all cues are assigned and a continuous speech by one speaker forms one turn

#### Scenario: Transcript too long
- **WHEN** a transcript has more cues than the supported maximum
- **THEN** the request is refused with a clear message instead of being truncated

### Requirement: Candidates are found automatically
The system SHALL identify the candidates itself, without the user entering them, reading the video's title and description first and the opening of the transcript when those name nobody.

#### Scenario: Names in the title or description
- **WHEN** the description lists "侯友宜先生", "賴清德先生" and "柯文哲先生"
- **THEN** those three candidates are identified before the transcript is fetched

#### Scenario: Names only in the transcript opening
- **WHEN** the title and description name nobody, or the transcript was pasted, and the host introduces the candidates at the start
- **THEN** the candidates are identified from the opening of the transcript

#### Scenario: No candidates found
- **WHEN** neither source names a candidate
- **THEN** the split fails with a message that no candidates could be found, and nothing is assigned

#### Scenario: No invented names
- **WHEN** the model proposes a candidate whose name is not in the text it was read from
- **THEN** that candidate is discarded

#### Scenario: Honorifics and numbers
- **WHEN** the text says "侯友宜先生" and gives no ballot number
- **THEN** the candidate is "侯友宜" with no number, and ballot numbers are used only when the text states them

#### Scenario: Candidates are shown
- **WHEN** the candidates have been identified
- **THEN** the page lists them read-only, each with a color badge, and uses the same colors for their segments

### Requirement: Video title and description inform the result
For YouTube sources, the system SHALL use the video's title and description as additional context for finding candidates, splitting speakers and correcting names. When the description contains a schedule of timestamped names, the system SHALL use it as guidance for where each person's turn begins.

#### Scenario: Description with a timestamp schedule
- **WHEN** the description lists lines such as "2:35 侯友宜先生" and "12:47 賴清德先生"
- **THEN** the turns beginning near those times are assigned to the named candidates

#### Scenario: No timestamps or no description
- **WHEN** the description is empty or has no timestamp schedule
- **THEN** the split still completes using the transcript, title and candidates

#### Scenario: Non-YouTube source
- **WHEN** the transcript was pasted or is the built-in sample
- **THEN** no title or description is used

### Requirement: Candidate name correction
The system SHALL correct misrecognized or mis-typed spellings of the identified candidates' names in the transcript text, in the same pass that splits the speakers. It SHALL change only those names, SHALL NOT change cue timing or the number of cues, and SHALL NOT introduce a name that is not an identified candidate. Other misheard words and the names of other people are not corrected.

#### Scenario: Misrecognized candidate name
- **WHEN** the transcript contains "同友宜" and "侯友宜" is an identified candidate
- **THEN** every occurrence in the cue text becomes "侯友宜"

#### Scenario: Titles are kept
- **WHEN** the transcript contains "奈清德先生" or "同友宜市長" and 賴清德 and 侯友宜 are identified candidates
- **THEN** only the name part is replaced and the title stays: "賴清德先生" and "侯友宜市長"

#### Scenario: Surname with title
- **WHEN** the transcript contains "耐先生" and exactly one identified candidate has the surname 賴
- **THEN** it becomes "賴先生" (the surname and the title are kept, and the name is not expanded to the full name)

#### Scenario: Ambiguous surname
- **WHEN** two identified candidates share the surname
- **THEN** a surname-plus-title correction is not applied

#### Scenario: Different title rejected
- **WHEN** the model proposes a replacement that carries a different title than the text it replaces
- **THEN** that correction is not applied

#### Scenario: Unsupported correction rejected
- **WHEN** the model proposes replacing a string with a name that is not an identified candidate
- **THEN** that correction is not applied and the rest of the result is unaffected

#### Scenario: Correction that does not resemble the name
- **WHEN** the model proposes replacing a string with a candidate's name although the string shares no character with that name, or looks more like another candidate's name
- **THEN** that correction is not applied

#### Scenario: Correction source absent from the transcript
- **WHEN** the model proposes correcting a string that does not occur in the transcript
- **THEN** it is ignored

#### Scenario: Other misheard words
- **WHEN** the transcript contains a misheard word that is not a candidate name
- **THEN** it is left unchanged

### Requirement: Corrections are visible
The system SHALL show the user which candidate-name corrections were applied and how many places each changed, and SHALL keep the original text of corrected cues.

#### Scenario: Summary shown
- **WHEN** one or more corrections were applied
- **THEN** the page lists each as "from → to (N 處)"

#### Scenario: Downstream analysis
- **WHEN** the user runs the analysis
- **THEN** it uses the corrected text

### Requirement: No manual speaker or candidate editing
The system SHALL NOT offer controls for editing speaker assignments, or for adding, removing or renaming candidates, by hand. The only way to change them SHALL be to run the split again.

#### Scenario: No edit controls
- **WHEN** the transcript is displayed
- **THEN** there are no per-turn or per-line speaker selectors and no candidate add, remove or edit controls, and clicking a sentence only seeks the video

#### Scenario: Re-split
- **WHEN** the user chooses to re-split
- **THEN** the system identifies the candidates again, recomputes all assignments and corrections, and marks any earlier analysis results as out of date

### Requirement: Progress while it runs
Because the pass can take many minutes, the system SHALL show which stage is running and how long it has been running, and SHALL cancel the work when the user leaves or starts another load.

#### Scenario: Long run
- **WHEN** the split takes several minutes
- **THEN** the page shows the stage and the elapsed time throughout

### Requirement: Output validation and retry
The system SHALL reject model output that references an unknown speaker, is out of range, or is not usable, retry a limited number of times (including after rate-limit responses), and fail with an error rather than apply a partial or invalid assignment.

#### Scenario: Malformed response
- **WHEN** the model returns invalid output on every attempt
- **THEN** the split fails with an error, no assignment or correction is changed, and the user can retry

#### Scenario: Unknown speaker id
- **WHEN** the model names a speaker that is not `host`, an identified `candidate_N` or `other`
- **THEN** that output is rejected and retried

#### Scenario: Gaps or overlaps
- **WHEN** the segments leave a cue uncovered or cover one twice
- **THEN** that output is rejected and retried

#### Scenario: Rate limited
- **WHEN** the service answers with a rate-limit error
- **THEN** the system waits and retries before giving up

### Requirement: Configuration and missing key
The system SHALL use a model configured through the environment on OpenRouter for candidate identification and for the speaker split. If no API key is configured, the split SHALL fail with a message naming the missing setting, and analysis SHALL NOT start until a split has succeeded.

#### Scenario: No key
- **WHEN** a transcript is loaded and no API key is configured
- **THEN** the user sees a message that the speaker split needs the OpenRouter key, the transcript is shown unsplit, and the analyze step is disabled

#### Scenario: Built-in sample
- **WHEN** the user loads the built-in sample
- **THEN** its stored candidates and speaker labels are used and no key is needed

### Requirement: Disclosure of external processing
The system SHALL tell the user that the transcript text (including its opening), the video title and the description are sent to an external service for candidate and speaker identification, and that the model provider may retain them.

#### Scenario: Notice shown
- **WHEN** the user views the split step
- **THEN** a notice states that this text is sent to OpenRouter and its model provider
