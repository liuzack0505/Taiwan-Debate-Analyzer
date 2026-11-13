## 1. Rule

- [x] 1.1 `shared/turn-order.ts`: `turnOrderChecks(turns, sections)`
- [x] 1.2 `test/turn-order.test.ts`: alternating turns, candidate pair with a section kind, unclassified, cross-examination and its edge, host → media, skipped turn, same candidate twice
- [x] 1.3 Measure on the real runs (TVBS 0, sample 3) and write the result in design.md

## 2. Screen

- [x] 2.1 `TurnChecks.svelte`: list with 「看這裡」 and 「沒問題」, a layout for a phone
- [x] 2.2 `SpeakersStep.svelte`: the list below the timeline; hidden while the model runs, when the run cannot be edited, or with no reminders
- [x] 2.3 `Transcript.svelte`: 「請檢查」 tag on the banner of the second turn (`checkAt`)

## 3. Check

- [x] 3.1 e2e in `speakers.spec.ts`: no turn points → no list; a pair → one row and one tag; look; cross-examination kind removes it; unclassified brings it back; 「沒問題」 hides it until a reload
- [x] 3.2 `npm run check`, `npm test`, `npm run test:e2e`
