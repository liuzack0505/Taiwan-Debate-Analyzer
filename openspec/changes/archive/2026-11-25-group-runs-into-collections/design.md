## Context

Runs were folders in `data/<id>/`, listed by `listRuns()`. The owner first asked for one folder per collection, then chose a list file so that a collection can change while a step of one of its runs is running (a step writes to the path of its run folder).

## Goals / Non-Goals

**Goals:** see one collection at a time on both home pages; edit the collections only in the local app; keep the public site in step without a republish.

**Non-Goals:** a run in two collections; moving a run with a menu; dragging on a touch screen (the owner edits on a desktop); a 「全部」 view.

## Decisions

1. **The word in code is `collection`.** `section` already means a part of a debate (段落: `app.sections`, `Section` in `shared/exchanges.ts`). The UI word is 分區.
2. **One list file, run folders stay.** `data/collections.json` is `[{ id, name, runs }]` in the user order; `id` is `s` + 8 hex characters and does not change on a rename. 「未歸類」 is every run that no collection lists; it is not stored, so it cannot be renamed, deleted or dragged, and it is always last. All changes go through one queue (read, change, atomic write).
3. **Name rules**: trimmed, not empty, at most 20 characters, unique, not 「未歸類」.
4. **Public collections are derived.** `examples/collections.json` = the local list with only published run ids, without empty collections. It is written after every collection change and after every publish and unpublish, in the queue of `publish.ts` (so it reads the newest index). When nothing was ever published and the file does not exist, it is not written. The bundle hash does not include the collection, so a move does not mark the published copy as changed.
5. **The selection is in the address.** Local: `?collection=<id>`, else the last choice in this browser (`localStorage`), else 「未歸類」; an unknown id shows 「未歸類」. Public: `?collection=<id>`, read after the page opens (the pages are prerendered), else the first collection; 「其他」 (`other`) is last and only when it has cards. Without collections the public home page is as before (「所有分析」).
6. **Drag and drop is HTML drag and drop.** A tile carries `application/x-debate-run`; a collection name carries `application/x-debate-collection`. A name dropped on the upper half of another name goes before it, on the lower half after it; on 「未歸類」 it goes last.

## Risks / Trade-offs

- A run id in the list whose folder is gone is not shown and is taken out when the run is deleted through the app.
- The old run folders in `data/` are not read (no compatibility code); the owner moves them once to `data/runs/`.
