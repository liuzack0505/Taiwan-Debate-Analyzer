# Design

## Decisions

- **The rule uses kinds of speakers, not speakers.** Turns of the same speaker are already one turn (`turns()` joins them), so "two turns in a row" can only mean two different speakers of the same kind. The kinds are candidate and non-candidate (host or media person).
- **Only candidate pairs are reminders.** We measured all pairs of the same kind on the TVBS run. Seven pairs are not candidate-candidate-outside-cross: four are host ↔ media hand-overs (「請黃燕儀女士提問」 and 「請沈伯洋先生回答」), and three are candidates inside the cross-examination. All seven are correct. A rule on host/media pairs would only give false reminders, so it is not in the rule.
- **Cross-examination is the exception, with one turn of margin.** On the built-in sample, the first cross-examination turn is classified one turn late, so a pair across the edge would be a false reminder. A pair is skipped when either turn is in a cross-examination. A section that is not classified yet counts as a normal section.
- **Skipped turns break the pair.** If a skipped turn (an ad, a break) is between two candidates, we do not know what was said there.
- **The result is derived, not saved.** The list is a pure function (`shared/turn-order.ts`) of the turns and the sections. No server code, no new file format. 「沒問題」 is state of the page only: if the user reloads, the row comes back. We chose this because a saved flag would need a place in `speakers.json` and a rule for when a flag is outdated; the list is short, so this cost is small. If it is too noisy, a saved flag is the next step.
- **No block.** The reminder is a hint. The two turns can be right (for example, a candidate who speaks twice in a closing statement round).
- **Not shown for the built-in sample**, because its speakers cannot be edited, as for every other editing control of this step.

## Measured

| Run | Turns | Reminders | What they are |
|---|---|---|---|
| TVBS 2026 (92 turns) | 92 | 0 | none |
| Built-in sample (42 turns) | 42 | 3 | two in a question section where the host turn between the candidates is missing in the transcript, one in the closing statements |

## Not done

- The list does not look at the text (for example, a turn that says 「謝謝主持人」 after a candidate). Text rules would be more precise, but they depend on the language of the debate.
- A host turn between two host turns of the same kind, and the number of turns per section, are not checked.
