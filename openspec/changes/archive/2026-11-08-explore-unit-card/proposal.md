# Proposal

## Why

On the explore canvas, a unit shows only a small browser tooltip with its category and time. The user cannot see how sure the model was, or what the claim is about (policy or character), without leaving the canvas.

## What Changes

- When the pointer rests on a candidate's unit for 1 second, a floating card appears next to the unit. It shows:
  - the speaker and the time of the unit;
  - 類別 (category) with the model's confidence;
  - 主題 (topic: 政策 / 人格 / 無) with the model's confidence.
- The card shows only the results of the classification call of JEV. Results of the later chain calls (reply, answered, follow-up) are not on it.
- When the user changed the category or the topic, the card shows the user's value and a line with the model's answer and its confidence.
- The card closes when the pointer leaves the unit, and when the canvas is dragged or zoomed. It does not open during a drag.
- There is no card for units of the moderator or other speakers, and no card on keyboard focus.
- The browser tooltip on units (「攻擊・12:34」) is removed.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `debate-explorer`: a hover card shows the classification of a candidate's unit.

## Impact

- `src/lib/components/explore/ExploreArticle.svelte`: no `title`; pointer enter and leave events for each unit.
- `src/lib/components/explore/ExplorePage.svelte`: the 1-second timer, the card and its position, closing it on canvas moves.
- A small pure helper for the card's content (model value, user value, confidence as a percentage), with unit tests.
- Tests: unit tests for the helper, e2e tests in `e2e/explore.spec.ts`.
- README, README.en and AGENT describe the card.
- No API change, no change to saved files, no new dependency. The public site does not change.
