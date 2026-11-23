## Context

`TrackGraph` keeps `hoverEdge` and `hoverNode`, set on pointer enter and cleared on pointer leave, and reports the replied-to units through `onReplied`. It keeps a `touch` flag (the last pointer was a touch or a pen) and reports nothing while it is set. On a touch screen the pointer leaves when the finger lifts.

## Goals / Non-Goals

**Goals:** the hover state lasts on a touch screen, with no new control. One implementation for step 4 and the explore page.

**Non-Goals:** a pinned selection for the mouse. A change of the step 4 layout under 760 px.

## Decisions

1. **The selection lives in `TrackGraph`** (`picked`: a box or a line). The current item is the hovered line, else the hovered box, else `picked`; the marks, the fade and `onReplied` all read it, so a selection looks the same as a hover.
2. **A touch does not set the hover state.** A pointer enter from a touch or a pen only sets the `touch` flag; the click that follows toggles `picked`. The click handler reads the flag, not `pointerType` of the click, because not every browser gives a click a pointer type.
3. **The end of a selection**: a tap on the graph background (handled in `TrackGraph`), Escape (a window listener in `TrackGraph`), and `unpick()` (exported; the explore page calls it for a tap on empty canvas, where the background of the graph is small). A change of point remounts the component.
4. **The explore page always keeps the replied-to units**, also with the panel folded; the panel shows them when it is open. This gives "「回應的是」 is there when the user opens the sheet".
5. **No line limit in the phone sheet.** `RepliedUnits` cuts each text to the lines that fit a column of fixed height. In the sheet the column has no fixed height and the sheet scrolls, so `ChainMode` (which gets `phone` from the page) turns the limit off.
6. **Step 4 under 760 px** keeps its rule (`PointsTab` drops the replied-to units there); at 760 px or wider a tap changes the column as a hover does.

## Risks / Trade-offs

- A drag that starts on a box must not select → the canvas already swallows the click after a drag.
- A device with touch and mouse: the flag follows the last pointer, so each input keeps its own behaviour.
