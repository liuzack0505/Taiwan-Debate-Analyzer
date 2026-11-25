## Why

The home page shows all runs in one list. The owner analyzes debates of different elections (for example 2026地方選舉, 2026公投 and 2024總統大選) and wants to see the runs of one election at a time, in the local app and on the public site.

## What Changes

- A collection (分區) is a named list of runs. The collections are in one file, `data/collections.json`, in the order the user gives. A run is in one collection at most. A run in no collection is in 「未歸類」.
- The run folders move from `data/<id>/` to `data/runs/<id>/`. They do not move when a collection changes, so a running step is never in the way of a change.
- The local home page shows the collections at the left of the tiles. A click shows the tiles of one collection; the address keeps it as `?collection=<id>`. The user adds a collection, renames it with a double click, deletes it (its runs go to 「未歸類」), changes the order by dragging a name, and moves a run by dragging its tile onto a name. A new run is in 「未歸類」.
- The run page links back to the collection of the run.
- Every change of a collection, a publish and an unpublish write `examples/collections.json`: the same order and names, only published runs, no empty collection. No republish is necessary.
- The public home page shows the collections (at the left on a desktop, one row of buttons on a phone) and the cards of one collection; the published runs in no collection are in 「其他」. The analysis page links back to its collection. The public site has no control that changes a collection.
- **BREAKING**: runs in `data/<id>/` are not read; the owner moves them to `data/runs/` once.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `analysis-runs`: run folders are in `data/runs/`; collections of runs.
- `app-shell`: the home page shows one collection at a time and edits the collections; the run page links back.
- `analysis-publishing`: the examples folder has the public collections.
- `public-site`: the home page shows one collection at a time; the analysis page links back to it.

## Impact

- New: `src/lib/shared/collections.ts`, `src/lib/server/collections.ts`, `src/lib/components/CollectionList.svelte`, routes `api/collections`, `api/collections/[id]`, `api/collections/order`, `api/runs/[id]/collection`.
- Changed: `runs.ts` (`runsDir`, `runExists`, delete takes the run out of its collection), `publish.ts` (`syncPublicCollections`), `app.svelte.ts`, `RunTiles.svelte`, `RunTile.svelte`, `Workspace.svelte`, `routes/+page.svelte`, the public home and analysis pages and `public/lib/data.ts`.
- Tests: `test/collections.test.ts`, `test/collections-server.test.ts`, `test/components/home.test.ts`, `test/components/public-home.test.ts`, `e2e/runs.spec.ts`, `e2e/public.spec.ts`; tests that read run files use `data/runs/`.
