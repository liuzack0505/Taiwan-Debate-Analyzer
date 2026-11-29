## Context

`Who` is the client's description of a speaker (`labeled`, `whoOf` in `client/util.ts`). Components need its name, colour, badge text and whether it is a candidate.

## Decisions

1. **The name is data, not a rule in each component.** `Who.displayName` is set once: candidates use their name, or the label when there is no name ("2號"); the others use `ROLE_NAME`; an unknown id is 未知. `Transcript` still shows 未知講者 for a turn point without a speaker, which is a state of the turn, not a name.
2. **`role` replaces `mod`.** The flag means "not a candidate" (grey badge, no number). The CSS class stays `mod`.
3. **`labeled()` keeps `name` raw.** `SavedCandidates` edits the raw name, so `displayName` is a separate field.
4. **Prompts share the table, not the candidate rule.** `speakerName` keeps the label for candidates and `roleName` keeps the name, because changing those changes model input.

## Risks

- The badge short text for `other` changes from 其他 to 提問.
