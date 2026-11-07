# Proposal

## Why

The results step shows the category statistics, a count table of the exchanges and a long unit list, but there is no way to see how a question, its answers and the follow-ups connect across the debate, or which units a conclusion comes from. A list of every chain would make the page very long. A full-screen canvas that shows the whole transcript as one article and draws the connections on demand lets the user explore the debate one chain or one conclusion at a time.

## What Changes

- A new full-screen page for each analysis, `/runs/<id>/explore`, opened from a 「探索」 button in the header card of step 5 (政見摘要), where the other steps have 下一步, once the summary is done. It has a back link to step 5.
- The page is a canvas that the user can pan (drag or wheel) and zoom (Ctrl/⌘ + wheel, pinch, buttons), like Figma, with a 「全部顯示」 control.
- The whole transcript is on the canvas as one centered column of paragraphs, like an article on Medium: one paragraph per turn, with the speaker, the time and the section. The units are clickable pieces of text in the paragraphs, marked by their category colour.
- The canvas also has the category statistics (above the article) and the conclusion (政見摘要) cards (to the right of the article).
- QA chains: a card floating over the top left of the canvas (slightly transparent) shows one chain at a time (the first words of the first unit, the number of units, the verdict, its units) with buttons for the previous and the next chain; it folds up to its header and unfolds again. Selecting a chain from the list moves the canvas to it (clicking one of its units in the text selects it without moving), highlights its units, fades the rest and draws curved lines between each unit and the unit it replies to. Clicking a unit in the card's list moves the canvas to that unit and focuses it.
- Hovering a line shows a floating card with the two units, the kind of connection (reply, the answer verdict and the non-reply type, the follow-up reaction) and the times.
- A mini-map shows the whole debate, the visible part, and the units of the selected chain or conclusion; a click on it moves the canvas there.
- Clicking a conclusion idea highlights its source units, draws lines from the idea to them, and offers buttons for the previous and the next source unit.
- The first version is read-only and made for a desktop screen.

## Capabilities

### New Capabilities
- `debate-explorer`: the full-screen canvas page of an analysis: the transcript as an article, the statistics and the conclusion on the canvas, pan and zoom, the mini-map, the floating chain card and chain lines with their hover details, and the conclusion-to-unit links.

### Modified Capabilities

(none; step 5 only gains a link, which is part of the new capability)

## Impact

- New route `src/routes/runs/[id]/explore/` and new components for the canvas, the article, the chain panel, the mini-map and the line layer.
- Reuses the saved run data and the client state already used by the results step (units, labels, reply links, judgments, follow-ups, sections, summary). No new API and no change to saved files.
- `SummaryStep.svelte` gets the 「探索」 button; the layout hides the site header and the workspace on the explore page.
- No new dependency.
