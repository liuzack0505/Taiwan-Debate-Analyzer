# Proposal

## Why

In a debate, the host or media person and the candidates take turns: the host asks, a candidate answers, the host gives the floor, and so on. Two candidates rarely speak one after the other outside a cross-examination. When the speaker model puts two candidates in a row, one of these is usually true: the host turn between them is missing, a speaker is wrong, or the two turns are really one. The user has no way to see these places now. They must read the whole transcript (about 2,000 sentences).

We tested the rule on the TVBS run (92 turns, all suggested by the model). It gives no reminder there. The turns alternate between host and candidate, and the three candidate pairs are in the cross-examination. On the built-in sample (42 turns) it gives three reminders, which are real places to look at.

## What Changes

- Step 2 (講者與段落) lists the places where two different candidates speak in two turns in a row. Each row has the time, the two names, the kind of section, the end of the first turn, the start of the second turn, and two buttons: 「看這裡」 (go to the turn in the transcript) and 「沒問題」 (hide the row until the page is loaded again).
- The banner of the second turn in the transcript has a 「請檢查」 tag.
- The list is calculated from the turns and the section kinds, so it changes at once when the user changes a turn point, a speaker or a section kind. It is shown only when the user can edit the speakers, after the speaker model has finished.
- The reminder never blocks 「下一步」 and never changes data.

The rule: two turns that follow each other, neither skipped, both by candidates and not by the same one, are a reminder, except when one of them is in a cross-examination (candidates speak to each other there, and the edge of a section is often one turn off). Host and media person after each other (the host introduces the media person) is a normal hand-over and is not a reminder.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `speaker-identification`: a reminder list for turns of two candidates in a row.
