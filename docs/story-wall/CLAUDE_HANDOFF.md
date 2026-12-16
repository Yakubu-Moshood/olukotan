# Story Wall → Screenplay App handoff

Story Wall is intentionally kept as a self-contained module under `story-wall/` so it can be brought into the screenplay writing application without losing the working vertical slice.

## Current location

- `docs/story-wall/reference/index.html` — working browser UI entry point.
- `docs/story-wall/reference/app.js` — current data model, interactions and local persistence.
- `docs/story-wall/reference/styles.css` — warm story-wall UI styling.
- `docs/story-wall/reference/README.md` — run and usage instructions.
- `docs/story-wall/SPEC_STATUS.md` — implemented, pending and blocked requirements.

## Integration guidance

1. Preserve the `story-wall/` folder during the merge so the feature remains runnable while it is being embedded.
2. Treat the current demo data as demonstration content only; do not import it into real screenplay projects.
3. Extract the project/card schema from `app.js` into the screenplay app's shared domain model.
4. Replace the current browser-local storage adapter with the screenplay app's existing repository/database layer, keeping the same separation between source cards and arrangement placements.
5. Route the screenplay app into the Story Wall view rather than creating a second application shell.
6. Keep `SPEC_STATUS.md` as the acceptance checklist while adding Mode A extraction, scene outlines, print sheets and richer project/arrangement management.

## Integration status (2026-12-16)

Integrated into Olukotan as View → Story Wall: model in `src/lib/story-wall.ts`, screen in
`src/components/StoryWallView.tsx`, saved in `projectData.storyWall` through Olukotan's own project storage.
The original standalone files are kept in `docs/story-wall/reference/` for comparison and are not built.
`SPEC_STATUS.md` is the acceptance checklist.

## Handoff prompt for Claude

> Read `story-wall/README.md`, `story-wall/SPEC_STATUS.md`, and `story-wall/CLAUDE_HANDOFF.md`. Locate the existing screenplay writing app in this repository and integrate Story Wall into its existing application shell and persistence layer. Preserve the Story Wall source/placement separation, stable IDs, chronology versus presentation order, Mode B exact-import behavior, shared-scene provenance, undo/redo semantics, and the warm wall visual language. Do not delete the working `story-wall/` slice until the integrated view has equivalent or better coverage. Update `SPEC_STATUS.md` and add verification for the integration.
