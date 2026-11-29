# Debate analyzer

Analyzes a Taiwanese election platform presentation (政見發表會) from its video, step by step, and publishes the result.

## Language

**Run**:
One analysis of one video, from the source to the policy summary.
_Avoid_: job, analysis (when you mean the whole run)

**Stage**:
One step of a run: transcript, speakers, units, analysis, summary, in this order. The UI calls it a step (步驟); the code calls it a stage.
_Avoid_: phase (a phase is a part of the analysis stage)

**Running stage**:
The stage of a run that has work in progress. A run has at most one running stage at a time. While it runs, no other stage of that run can start, finish, or be saved.

**Stage job**:
The work in progress of a running stage. A user can cancel it; when the server restarts, it fails.
_Avoid_: task, worker

**Unit**:
A piece of one speaker's turn that carries one meaning; what the analysis classifies.
_Avoid_: sentence (a unit can hold several sentences), segment

**Turn**:
What one speaker says without another speaker in between. The UI calls it a round (輪). There are five kinds, all defined in `src/lib/shared/turns.ts`:
- a **speaker turn** (cues; skipped cues form their own turns);
- a **section turn** (a speaker turn that is not skipped and has text; section kinds are recorded on these);
- a **split turn** (the non-empty cues the unit step splits; a skipped cue ends it);
- an **exchange turn** (units; a skipped unit ends it; one exchange request each, and "第 N 輪" counts these);
- the **speaking order** (units with skipped ones dropped first, so "A, skipped, A" is one turn; used for "a direct reply").
_Avoid_: segment (a segment is a range of cues with one speaker and a trimmed state, saved in `speakers.json`)

**Media questioner**:
The speaker id `other`: someone who is not a candidate or the moderator, usually a journalist who asks questions. Its name on screen and in prompts is 媒體提問人.
_Avoid_: 其他 (as a speaker name), moderator

**Mock mode**:
The app with `MOCK=1`: it sends no paid request to any service (Jev, the language model, speech recognition), and every step uses its fallback.
_Avoid_: test mode; and do not call a run without a Jev key "mock mode"

**Keyword classifier**:
The crude classifier used instead of Jev when there is no Jev key or in mock mode. It does not turn off the language-model steps.
_Avoid_: mock (alone), fake Jev

**Model cost**:
What the language-model requests of a step cost, as OpenRouter reports it, saved with that step's result.
