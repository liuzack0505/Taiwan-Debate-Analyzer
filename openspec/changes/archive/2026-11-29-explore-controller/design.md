## Context

See proposal.md. Candidate 5 gave the explore page one `AnalysisView` prop. This change splits the page's selection rules from its geometry. The research (candidate 7) recommended a class like `StepJob`, built on pure rules, with today's behaviour kept as explicit options.

## Goals / Non-Goals

**Goals:**
- The selection rules live in one pure module.
- The explore page's transitions live in a class that tests can drive without a DOM.
- No user-visible change.

**Non-Goals:**
- No change to the Stats or explore attack-cell policies (making them the same is a separate design decision).
- The hover card, its timer and every measurement stay in the page.
- `TrackGraph`, `ExploreCanvas` and `ExplorePanel` stay as they are.

## Decisions

### 1. `shared/selection.ts`

```ts
wrap(i, n)                       // ((i % n) + n) % n; 0 when n = 0
clampIndex(i, n)                 // min(i, max(0, n - 1))
stepIndex(i, by, n, ends)        // ends: 'wrap' loops, 'stop' stays inside [0, n-1]
cycle(list, current, by)         // the next value in a loop (the section kinds, the candidates)
parseIdeaKey(key) → { cand, dir, idea } ; ideaOf(summary, key, has?) → { text, ids } | null
pointsOfUnit(chains) → Map<unit, pointId[]>
currentPoint(chains, id) → the chain with id, else the first, else null
pointForUnit(pointsOf, current, unit) → current if it holds the unit, else the first that does, else null
cellOrFirst(picked, count, first) → picked while it has attacks, else first  (the Stats policy)
```

### 2. `ExploreController`

```ts
new ExploreController(view: () => AnalysisView, io: ExploreIO)
interface ExploreIO {
  move(to: { unit: string } | { follow: string; always: boolean }): void; // the page computes the view
  seek(t: number): boolean;   // the player; false when it cannot seek
  pause(): void;
  unpick(): void;             // the graph's touch selection
  dismiss(): void;            // close the hover card and the edge card
}
```

- **State:** `mode`, `selected`, `focusId`, `only`, `pointId`, `section`, `graphFocus`, `replied`, `pending`, `ideaAt`, `attackAt`, `concCand`, `concDir`, `follow`, `playTime`, `started`, `noSync`.
- **Derived values:** `chains`, `pointsOf`, `chain`, `inGraph`, `idea`, `ideaUnits`, `cell`, `attackItems`, `attackIdx`, `attack`, `lit`, `playingId`.
- **Methods:** `setMode`, `cancel`, `showPoint`, `takePending`, `locate`, `clickUnit`, `showUnit`, `selectIdea`, `stepIdea`, `selectCell`, `showAttack`, `turnSection`, `turnCand`, `turnDir`, `play`, `playAt`, `onTime`, `toggleFollow`, `userMoved`, `unavailable`, `dispose`.
- A move to a unit (`showUnit`, an idea or attack step, `locate`, leaving the graph) sets `follow = false` and calls `io.move({ unit })`, as `goToUnit` does today.
- The graph move stays a hand-off. `showPoint` sets `pending`. The page's effect waits for the layout of that point, calls `takePending()` and moves the canvas with `graphView`.
- Effects stay in the page: following the playing unit, pausing when the panel folds, and returning to the table when an attack cell empties. They read and call the controller.
- **Alternative:** a pure reducer (`state, action → state, effects`). Rejected: the page's state is Svelte runes, and `StepJob` already sets the pattern of a class with `$state` fields.

### 3. ConclusionMode

It takes `cand` (id or null), `dir` (index), `onCand(by)` and `onDir(by)`, and derives the candidate and direction objects with `clampIndex`. It no longer parses the idea key: the controller gives it `idea` (`{ text, ids }`).

### 4. Stats, AttackDetails, AttackMode

- **Stats:** `cellOrFirst` and `clampIndex`.
- **AttackDetails:** `stepIndex(.., 'stop')`.
- **AttackMode:** `stepIndex(.., 'wrap')`.

## Risks / Trade-offs

- [Timers move out of the page] → The controller clears its click timer in `cancel` and `dispose`; the page calls `dispose` on destroy.
- [Reactivity across the class boundary] → The fields are `$state` in a `.svelte.ts` class, as in `StepJob`. The controller test reads the derived values after `flushSync`.
