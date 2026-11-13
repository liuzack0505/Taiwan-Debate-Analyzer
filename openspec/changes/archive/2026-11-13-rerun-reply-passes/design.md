# Design

## Context

- This change builds on `link-replies-with-haiku` (not archived, implemented in the working tree). After that change the analysis job (`src/lib/server/analysis.ts`) runs on version 4 units: pass 1 `classify` (Jev) → `host` (Jev host acts of the moderator and media units) → `link` (Haiku, `reply-links.ts`, one request per candidate turn) → `answer` (Jev) → `followup` (Jev). Each pass saves after each batch or turn, and `continue` skips what is saved. The spec deltas of this change are written against the requirements as they are after that change; the requirements that this change modifies are not touched by it.
- `startAnalysis` has two modes. `restart` deletes `analysis.json` and does all passes. `continue` needs `complete: false` and the same fingerprint (the ids, speakers and texts of the candidate units), keeps the saved labels and the saved reply data, and uses the saved settings snapshot.
- `runs.applyStage(..., 'done')` resets every later step (state pending, file deleted). The only exception today: a speaker save keeps `units.json`, and `refreshUnitsStage` marks the unit step done again when every turn still has units.
- `assignment.save` compares the old and the new speaker data with `sameAssignment` (speakers, segments, candidates, sections). When they are the same, it only rewrites `speakers.json`. Else it calls `completeStage('speakers')`, which resets the unit step, the analysis and the summary.
- What uses the sections: the link transcript (`## 段落` lines), the rounds and the link kinds (`exchangeView`, computed when read), the questions to judge and the follow-up targets (from the kinds), and the section filter of the statistics (computed when shown). The unit split, the turns, the fingerprint, the classification and the host acts do not use the sections.
- The page asks first (`#edit-confirm`) before any change of the assignment of a run with an analysis, a kind change too, and then clears the analysis.

## Goals / Non-Goals

**Goals:**
- Do the reply passes again with no classification request.
- A kind change keeps the units and the labels, and tells the user that the reply results are out of date.
- Cancel and continue work for the new mode as for the other modes.

**Non-Goals:**
- No way to do only one reply pass (for example only the links).
- Publishing is not blocked while the reply results are out of date. The notice is on the same card as the publish control.
- No out-of-date notice on the explore page. It computes the link kinds from the current sections, as the results do.
- No change to how a change of the speakers or the turn points resets the later steps.

## Decisions

### 1. Mode `replies` of the analysis
`POST /api/runs/:id/analysis { mode: 'replies' }` → 202. Refused with 409 when: the analysis or a later step runs (as today, `setStage`); there is no saved analysis of version 4 with `groups`; the units rebuilt from the current files have another fingerprint; a candidate unit has no label (then the user continues the classification first). 400 for an unknown mode.

It keeps: `units`, `groups`, `split`, `fingerprint`, `labels`, `overrides`, `edits`, and from the settings snapshot `minUnitChars`, `contextBefore`, `contextAfter` (these make the units and the context of pass 1). It takes the current `jevModel`, `concurrency`, `batch`, `linkModel` and `linkConcurrency`, because a change of a model or a setting is a reason to use this mode. The saved `meta.mode` and `meta.model` stay (they tell which service made the labels); `meta.tokens` adds the new Jev tokens; `meta.linkCost` starts at 0, because it is the cost of the saved links.

Before the job starts, `startAnalysis` writes `analysis.json` with `complete: false` and empty `hostActs`, `replies`, `judgments` and `followUps`, right after the stage becomes running and before the job starts (the page reads the file only when the step does not run). So the page never shows the old reply data as the result of the new job, and a cancel leaves a file that `continue` accepts (its labels are complete, so continue goes straight to the reply passes).

**Host acts are done again.** They depend only on the units, so a kind change does not need them again. But this mode is also for a change of a prompt or a model, and the host acts are the input of the links (a host unit can be a parent only when its act is question). They cost under US$0.005 a debate. One mode that redoes all four reply passes is simpler to explain («只重做回應分析») than a mode that keeps one of them.

*Alternative:* a mode that keeps the host acts for a kind change. Rejected: it saves less than a cent and adds a second button or a hidden rule.

### 2. The analysis saves its sections
The job writes `sections` (the sections it read from `speakers.json` at its start, `null` when none) with every save of a version 4 analysis. The reply results are out of date when these sections are not the same as the current sections of the run. `sameSections(a, b)` in `src/lib/shared/exchanges.ts` compares `from`, `to` and `kind` in order, and reads `null`, a missing value and an empty list as the same. The page and the server use the same function.

`continue` keeps the host acts. When the saved sections are not the same as the current sections, it drops the saved links, judgments, follow-ups and link cost, and does those passes again with the current sections. So a job never mixes links made from two sets of sections.

### 3. A kind-only speaker save keeps the later steps
`sameAssignment` becomes `sameSpeakers`: speakers, segments and candidates, without the sections. When they are the same and the speaker step is done, `save` only writes the new `speakers.json` (this was the path for a confirmation of a suggested mark). The unit step, the analysis and the summary keep their states and files. This is the same rule as for the units after a speaker change: what does not depend on the change is kept.

### 4. How "out of date" is shown
The out-of-date state is not saved. It is computed: a version 4 analysis that has all its labels and is not running, and whose saved `sections` is not the same as the current sections. The analysis step stays done.
- The analysis card shows a notice 「段落在回應分析之後改過了：回應連結、回答判斷和追問還是用舊的段落做的。」 and the button 「只重做回應分析」 (the button is there anyway for a done analysis).
- The results show the same notice above the statistics, with the button.
- The old reply data stays visible. The link kinds and the section filter already use the current sections, so the page shows them at once; only the saved judgments and follow-ups (and the links, which saw the old section lines) are old, and the notice says so.

*Why computed and not a flag:* the speaker save does not need to write into `analysis.json` (a running job also writes that file); a change back to the old kinds removes the notice; the job's own snapshot is the only truth.
*Why not clear the reply data:* clearing would need a new state for the analysis step (done without reply data, or a false "failed"), would block the summary for no reason, and would hide results that the user may still want to read before the redo.
*Assumption:* an analysis saved before this change has no `sections`, so it shows the notice when its run has sections. This is acceptable by the AGENT.md principle: the owner presses 「只重做回應分析」 (old analyses also have no host acts from `link-replies-with-haiku`).

### 5. The summary is kept when no unit was classified
`completeStage(id, stage, data, extra)` gets `extra.keepLater`: the later steps keep their states and files. The job passes `keepLater: true` when it classified no unit (mode `replies`, or a `continue` that had only reply passes left). The summary uses only the labels and the user's categories, and these do not change in that case.

For this rule to be safe, a `restart` now resets the summary when it starts (state pending, file deleted), not only when it finishes. Before, a restart that was cancelled left the old summary on the server while the page had cleared it; now the server agrees with the page. A `restart` that failed in the reply passes and is then continued cannot keep a summary of older labels, because there is none.

### 6. The page
- `setSections` uses `editAssignment(..., { flagsOnly: true })`: no confirmation, no clearing. A kind change is still refused while the analysis or the summary runs (as for every change of the assignment on the page).
- 「重新建議」 can change only kinds. After it, the page clears the analysis only when the server says that the analysis step is pending (as 「再找一次」 does already), not always.
- `app.analysisSections` holds `analysis.json` `sections`; `app.repliesStale` is derived with `sameSections`.
- `app.startAnalysis('replies')`: empties the local reply maps (the server has emptied the file), keeps labels and corrections, polls as for the other modes.
- The analysis card shows 「只重做回應分析」 (`#redo-replies`) when the analysis is version 4, every candidate unit has a label and no job runs: for a done analysis and for an interrupted one whose labels are complete. It is disabled under the same conditions as 「重新分析」 (the unit step must be done). It needs no confirmation, because no later result is deleted. Its line (`#replies-info`) gives the estimate: the Jev estimate of the reply passes, then the link estimate when a link model is used.
- When the analysis stopped in the reply passes (all labels saved), the interrupted line says 「回應分析中斷」 instead of 「分類中斷」.

### 7. Estimate of the reply passes
`replyJevEstimate(hostChars, hostUnits, judgments, followUps)` in `src/lib/shared/estimates.ts`, with the same price as `classifyEstimate` (US$0.042 per million tokens). Host acts: the characters of the host units and their context × 1.3 plus 120 tokens of instructions per unit. A judgment: up to `TURN_CHARS` (1,200) characters of reply plus the question, about 1,700 tokens with the instructions (the answer questions are about four times longer than the host question). A follow-up: about 1,800 tokens. The page counts the judgments and follow-ups of the saved analysis (the best guess before the links exist); an analysis with none gives only the host part. The result is under US$0.01 for a debate, so the line mostly shows the link estimate as the real cost.

## Risks / Trade-offs

- [The user publishes while the reply results are out of date] → The bundle has the new sections and the old judgments. The notice is on the card next to the publish control. Blocking was left out to keep the change small.
- [A kind change during a running analysis] → The page refuses it (as before). The server accepts it (as before); the job uses the sections it read at its start and saves them, so the result shows as out of date when it finishes.
- [Mode `replies` with a new Jev model] → The labels and the reply passes can come from two Jev versions. `meta.model` keeps the model of the labels; `settings.jevModel` is the model of the last job. This is what the user asked for when they changed the model.
- [Old analyses show the notice] → Expected (Decision 4 assumption).

## Migration Plan

None. Old runs are not converted (AGENT.md).
