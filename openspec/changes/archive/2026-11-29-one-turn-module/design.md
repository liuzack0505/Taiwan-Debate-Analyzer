## Decisions

### 1. Five named kinds, not one function with options

The kinds are different on purpose:

| Kind | Works on | Skipped content | Empty cue | Used for |
|---|---|---|---|---|
| `turns` | cues | its own turn | inside the turn | the transcript, the timeline, order checks |
| `sectionTurns` | cues | left out | a turn with no text is left out | section kinds (page and server) |
| `splitTurns` | non-empty cues | ends the turn, left out | does not break | the unit step (keyed by speaker, first and last cue) |
| `exchangeTurns` | units | ends the turn, left out | — | one exchange request each; "第 N 輪" |
| `speakingOrder` | units | dropped first (does not break) | — | the direct-reply rule, the graph stacks |

A name for each kind makes the difference visible. Options on one function would hide it.

### 2. The keys stay the same

`splitTurns` keeps the speaker, first cue and last cue key, so saved `units.json` files still match. `sectionTurns` keeps `from`, so saved section kinds still match.

### 3. The estimate follows the server

`exchangeEstimateText` uses `exchangeTurns`, which is the rule the server's `exchangeIndex` uses to send requests.
