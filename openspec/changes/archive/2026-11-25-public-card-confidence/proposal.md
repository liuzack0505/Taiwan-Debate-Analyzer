## Why

Readers of the public site cannot see how sure the model was about a label. The owner wants the hover card of a unit to show the confidence, without the details of the recheck model.

## What Changes

- The bundle (version 6) holds, for the category and the topic of each unit, the confidence of Jev when the published value is Jev's answer, and a mark when the recheck model checked the field. A field the user changed has neither.
- The public hover card ends each row with 「信心 N%」, 「信心 N%・Haiku已複查」 (checked, kept) or 「Haiku已複查」 (checked, changed), or nothing (changed by the user).
- The public statistics page still shows no confidence. The local app does not change.
- **BREAKING**: bundles of version 5 show no confidence; the owner publishes them again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `analysis-publishing`: the bundle holds the card confidences and the recheck mark.
- `public-site`: the hover card shows them.

## Impact

- `src/lib/shared/publish.ts` (`BundleSure`, `sureOf`, version 6), `src/public/lib/adapt.ts`, `src/lib/shared/explore.ts` (`CardField.rechecked`), `src/lib/components/explore/ExplorePage.svelte`.
- Tests: `test/publish.test.ts`, `test/public-adapt.test.ts`, `test/helpers/examples.ts`, `e2e/public.spec.ts`.
