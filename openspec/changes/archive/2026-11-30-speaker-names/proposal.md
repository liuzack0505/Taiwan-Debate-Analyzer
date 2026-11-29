## Why

A speaker's name on screen was built in 11 places (9 components) with the same expression, `w.mod ? '主持人' : w.name || w.label`. `whoOf` sets `mod: true` for every speaker that is not a candidate, so a media questioner (`other`) and skipped content (`trimmed`) showed as 主持人. The server had two more rules: `speakerName` called `other` 其他, and the exchanges prompt (`roleName`) called it 媒體提問人.

## What Changes

- **One name table:** `ROLE_NAME` in `shared/candidates.ts` (主持人, 媒體提問人, 略過內容). `whoOf`, `speakerName`, `roleName` and the turn menu use it.
- **`Who.displayName`:** always the name to show. Components print it; the 11 copies go.
- **`Who.mod` becomes `Who.role`** (not a candidate), so nobody reads it as "moderator".
- **Bug fix:** media questioners and skipped content show their own names. `other` is 媒體提問人 everywhere (owner decision).

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

`client/util.ts`, `shared/candidates.ts`, `server/exchanges.ts`, 10 components, `CONTEXT.md` (Media questioner), `AGENT.md`. The unit split and classify prompts now say 媒體提問人 instead of 其他 for `other`.
