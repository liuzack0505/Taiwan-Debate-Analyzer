# Design

## Context

See proposal.md for the list. Most items are small; the notes below cover the choices that were not obvious.

## Decisions

**Names, not a pattern, find speaker labels.** `parseReference(raw, isName)` removes a label only when `isName` accepts the words before the first colon. The server builds `isName` from the confirmed candidates and the moderator, with titles removed. With no names, nothing is removed. A pattern was rejected because it removed ordinary phrases such as "結論：".

**Numbers move with the order.** `moveCandidate` gives the same set of numbers back in the new order, so a set such as 3, 5, 7 is kept. `RowDrag` uses the browser's drag and drop, like the turn point banners, with arrow keys on the number circle.

**The run knows its video from the start.** `startTranscription` writes the video id and the title (from the cache that the candidate search filled) when it creates the run. The title is not fetched again by the page.

**Clear later steps on the page at once.** One helper, `forgetAfter(step)`, sets the later steps to pending, clears the analysis and the summary, and is called by every redo and by edits that make the analysis invalid. Redoing step 1 also clears the transcript and the turn points but keeps the candidates and the reference, which the new transcription uses.

**Redo of step 1 is watched.** The page address does not change, so the page starts its own polling; when the transcript is ready it runs the speaker search with the confirmed candidates kept.

**Candidates are summarized in a small pool.** `summary-job.ts` runs up to `SUMMARY_CONCURRENCY` candidates at a time (default 4, at most 12). Results are saved as each one finishes and kept in candidate order. Cancel stops all requests; if the step is reset, no more is written.

**Candidate editing is only in step 1.** The speaker step shows plain chips. The find-again button and its route stay, but only on the step 1 card.

## Risks

- A free model can answer with rate-limit errors when four requests run at once; the existing retry waits and tries again, and `SUMMARY_CONCURRENCY` can be lowered.
- A reference transcript whose labels are not candidate names keeps those labels in its text; the alignment treats them as unmatched.
