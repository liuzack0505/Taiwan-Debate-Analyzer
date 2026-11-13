# Proposal

## Why

In step 2 (講者與段落), the user clicks the banner of a turn to cancel its turn point (取消換人點). When the run already has an analysis, the page must ask for confirmation first. The confirmation bar was rendered inside the card at the top of the page. The transcript is long (about 2,000 sentences), so the user is usually far below that card. The click seemed to do nothing, and the turn point stayed. We saw this on a real run: the bar was about 770 px above the visible part of the page.

The same bar appears in step 1 (影片來源) when the user changes the candidates of a run with an analysis.

## What Changes

- The confirmation bar floats at the bottom of the window, centred, above the page content. It has a shadow, and it is announced as an alert.
- The text and the two buttons (「繼續」, 「取消」) do not change.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `speaker-identification`: the confirmation for a change to the assignment is always on the screen.
