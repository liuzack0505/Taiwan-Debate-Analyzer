## Context

Each label keeps the confidences of Jev; after a recheck the field holds the value of the recheck model and `recheck[field]` holds Jev's value, and the confidence stays Jev's. A user change is in `overrides` (category) and `edits` (topic). The bundle had no confidence.

## Decisions

1. **A confidence only for the value it belongs to.** `sureOf` drops the confidence when the recheck changed the value, and drops everything when the user changed it (a user value equal to the model value is not a change).
2. **The recheck is a mark, not a value.** `rechecked: true`; Jev's replaced answer is not in the bundle. The card text names Haiku (「Haiku已複查」), as the owner asked, but the bundle holds no model name.
3. **Three decimals** for the confidence, enough for a whole percentage.
4. **One card component.** `CardField.rechecked` is set only by the public adapter, so the local card does not change.
