# policy-summary Specification

## Purpose
Let the user ask for a summary of what each candidate said about policy, made by a language model as the fourth step of a run: only the candidate's own policy sentences are sent, the result is at most three policy directions with sharper ideas that each cite the sentences they come from, it runs on the server and is saved per candidate, it never changes the analysis, and it is marked out of date when the user's category fixes change the sentences it was made from.

## Requirements

### Requirement: Only a candidate's own policy sentences are summarized
For each candidate the system SHALL send only the sentences that the candidate said, whose topic is policy and whose effective category is self-promotion or defense. The effective category and the effective topic SHALL include the user's manual fixes. Attacks on others, character sentences and sentences of other speakers SHALL NOT be sent.

#### Scenario: Self-promotion about policy
- **WHEN** a sentence by candidate X is labelled policy and self-promotion
- **THEN** it is part of X's input

#### Scenario: Defense of their own record
- **WHEN** a sentence by candidate X is labelled policy and defense
- **THEN** it is part of X's input

#### Scenario: Attack on another candidate
- **WHEN** a sentence by candidate X is labelled policy and attack
- **THEN** it is not part of X's input

#### Scenario: Manual topic fix
- **WHEN** the user changes the topic of a self-promotion sentence from character to policy
- **THEN** it becomes part of the input of the next summary, and a summary made before is shown as out of date

#### Scenario: Manual fix
- **WHEN** the user changes a policy sentence's category from attack to self-promotion
- **THEN** it becomes part of the input of the next summary

### Requirement: The result is at most three directions with sharper ideas
For each candidate the summary SHALL have at most three main policy directions, ordered by importance. Each direction SHALL have a short title and one to five sharper ideas, each idea a specific proposal in one short sentence. The summary SHALL state only what the candidate said, in neutral wording, without judgment and without mentioning other candidates.

#### Scenario: Normal result
- **WHEN** a candidate has many policy sentences
- **THEN** the summary has one to three directions, each with one to five ideas

#### Scenario: More than three directions returned
- **WHEN** the model returns more than three directions or more than five ideas in a direction
- **THEN** only the first three directions and the first five ideas of each are kept

#### Scenario: Candidate without policy sentences
- **WHEN** a candidate has no input sentences
- **THEN** no request is made for them and the page says they have no policy sentences

### Requirement: Every idea cites the sentences it comes from
Each idea SHALL cite one or more of the candidate's input sentences. An idea that cites no valid sentence SHALL be discarded, and a direction left with no idea SHALL be discarded. The page SHALL show each citation as a timestamp that moves the video to that sentence and SHALL let the user see the text of the cited sentences.

#### Scenario: Valid citations
- **WHEN** the model cites sentences from the candidate's input
- **THEN** the idea is kept and its timestamps seek the video

#### Scenario: Invalid citation
- **WHEN** an idea cites a sentence id that is not in the candidate's input
- **THEN** that citation is dropped, and the idea is dropped if it has no valid citation left

#### Scenario: Reading the original sentences
- **WHEN** the user opens the cited sentences of an idea
- **THEN** the text and time of each cited sentence are shown

### Requirement: The summary runs on the server and is saved per candidate
The summary SHALL run as a server job that continues when the page is closed, reports progress, and can be cancelled. Each candidate's result SHALL be saved with the run as soon as it is done. A candidate whose model output is unusable after retries SHALL be saved with an error message and SHALL NOT stop the other candidates. The step SHALL be done only when every candidate has a result, and otherwise failed with the finished candidates kept.

#### Scenario: Closing the page
- **WHEN** the user closes the page while the summary runs
- **THEN** the job continues and the finished candidates are there when the run is opened again

#### Scenario: Cancelling
- **WHEN** the user cancels the summary
- **THEN** no further request is made and the candidates already saved stay

#### Scenario: One candidate fails
- **WHEN** the output for one candidate is unusable on every attempt
- **THEN** that candidate shows the reason, the others have their results, and the step is failed

#### Scenario: Retrying only the missing
- **WHEN** the user retries after some candidates failed
- **THEN** only the candidates without a result are summarized again and the finished ones are kept

#### Scenario: Server stopped
- **WHEN** the server is restarted while the summary runs
- **THEN** the step is shown as failed (interrupted) and the finished candidates are kept

#### Scenario: Progress
- **WHEN** the summary runs
- **THEN** the page shows how many candidates are done out of the total

### Requirement: The summary never changes the analysis
The summary SHALL be a separate step with its own result file and SHALL NOT change any label, link, override or statistic. A failed or cancelled summary SHALL leave the analysis step done and its result as it was.

#### Scenario: Summary fails
- **WHEN** every request of the summary fails
- **THEN** the summary step is failed and the labels, links, statistics and the analysis step are exactly as before

#### Scenario: Cancelled
- **WHEN** the user cancels the summary
- **THEN** the analysis result and its step state are unchanged

### Requirement: Earlier steps are not redone while the summary runs
While a run's summary step is running, the system SHALL refuse to start the analysis again or to save a changed speaker assignment for that run, and SHALL tell the user to cancel the summary first. When an earlier step is completed again after the summary has finished, the summary SHALL be discarded with the other later results, except when the analysis classified no unit (only the reply passes were done again) or when only the kinds of the turns changed, because the summary uses only the labels and the user's categories.

#### Scenario: Restarting the analysis during a summary
- **WHEN** the user restarts the analysis while the summary runs
- **THEN** the request is refused and the summary keeps running

#### Scenario: Changing the speakers during a summary
- **WHEN** the user changes the speaker assignment while the summary runs
- **THEN** the change is refused and nothing is saved

#### Scenario: Redoing the analysis afterwards
- **WHEN** the user restarts the analysis after the summary has finished
- **THEN** the summary is removed and the summary step is pending

#### Scenario: Only the reply passes afterwards
- **WHEN** the user does only the reply passes again after the summary has finished
- **THEN** the summary and its step state stay

### Requirement: A summary made from different sentences is shown as out of date
The system SHALL remember which sentences each candidate's summary was made from. When the sentences that would be sent now are different, the page SHALL mark that summary as out of date and offer to make it again, and SHALL keep showing the old summary until the user makes a new one.

#### Scenario: Category fixed by hand
- **WHEN** the user changes a category so that a candidate's input sentences differ from those of the saved summary
- **THEN** the summary is marked out of date and the button is offered

#### Scenario: Nothing relevant changed
- **WHEN** the user changes a category of a sentence that is not, and would not be, part of a candidate's input
- **THEN** that candidate's summary is not marked out of date

#### Scenario: Making it again
- **WHEN** the user presses the button on an out-of-date summary
- **THEN** a new summary replaces the old one

### Requirement: Candidates are summarized at the same time
The summary SHALL be made for several candidates at the same time, at most four by default; the environment variable `SUMMARY_CONCURRENCY` SHALL change the number (1 to 12). Each result SHALL be saved when it is ready and kept in the order of the candidates. A failure of one candidate SHALL NOT stop the others. Cancel SHALL stop every running request and keep what is saved.

#### Scenario: Two requests at once
- **WHEN** two candidates have policy sentences
- **THEN** both requests are sent before either answers

#### Scenario: Order of the results
- **WHEN** the candidates finish in another order
- **THEN** the saved results are in the order of the candidates

#### Scenario: One fails
- **WHEN** the request of one candidate fails
- **THEN** that candidate is saved with its error and the others are made and saved

#### Scenario: Cancel
- **WHEN** the user cancels while several requests run
- **THEN** all requests stop and the results already saved are kept

### Requirement: A summary of each candidate's policies is made only on request
A run SHALL have a summary step after the analysis. When the analysis step is done, the system SHALL let the user start the summary step, and SHALL make a summary only when the user starts it. The summary SHALL be made by a language model through OpenRouter from the candidate's own sentences, one request per candidate. The model SHALL be the one model that also finds the candidates and suggests the speakers (`OPENROUTER_MODEL`, Claude Haiku 5.5 by default).

#### Scenario: The user asks
- **WHEN** the user presses the summary button on a complete analysis
- **THEN** a summary is made for every candidate who has policy sentences, and the analysis is not changed

#### Scenario: Not automatic
- **WHEN** an analysis finishes
- **THEN** no summary is made until the user asks

#### Scenario: Analysis not complete
- **WHEN** the analysis is partial, failed or still running
- **THEN** the summary button is not offered and a request for a summary is refused

#### Scenario: Same model as the other steps
- **WHEN** `OPENROUTER_MODEL` is not set
- **THEN** the summary is made with Claude Haiku 5.5 and the saved summary records that model

### Requirement: The summary needs a model
The system SHALL refuse to start the policy summary when it cannot send a request to the language model, that is in mock mode or without an OpenRouter key. It SHALL answer with an error that says why and, without a key, how to set it, and SHALL leave the summary step and its saved result unchanged.

#### Scenario: No OpenRouter key
- **WHEN** the user starts the policy summary of an analyzed run and no OpenRouter key is set
- **THEN** the request is refused with an error that says to set `OPENROUTER_API_KEY`, no request is sent, and the summary step stays as it was

#### Scenario: Mock mode
- **WHEN** the user starts the policy summary while `MOCK=1` is set
- **THEN** the request is refused with an error that says the app is in mock mode
