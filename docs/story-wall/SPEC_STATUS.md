# Story Wall specification status

Last updated: 2026-12-16 (integrated into Olukotan)

Story Wall now lives inside Olukotan as **View → Story Wall**. It is saved in each project's data
(`projectData.storyWall`, see `src/types.ts`), so it saves, autosaves, backs up and syncs to Google Drive with
the screenplay. The model is `src/lib/story-wall.ts` (pure functions, tested in `src/lib/story-wall.test.ts`);
the screen is `src/components/StoryWallView.tsx`. The original standalone prototype is kept for reference in
`docs/story-wall/reference/` and is not built or shipped.

## Integrated and verified in Olukotan

- **One wall per Olukotan project**, created from the Story Wall setup screen (format, episodes/acts, runtime,
  logline). Olukotan's home screen is the project dashboard; there is no second app shell or project list.
- **Persistence through Olukotan's storage layer**: `projectData.storyWall` is written by the existing project
  save (desktop project folder, web IndexedDB, Google Drive, backup ZIPs). Story Wall's `localStorage` is gone.
  `migrateProjectData` keeps a valid wall and drops a malformed one.
- **Source cards separate from placements**: cards hold the text; `arrangements[].placements` hold where each
  card sits (presentation order). Unassigned = no placement. Removing an episode unassigns its cards.
- **Stable ids and references**: internal ids never change; visible references (MARA-03) survive owner changes,
  and a deleted card's number is never reused (`refCounters`).
- **Character chronology vs presentation order**: Character story view orders each character's cards by
  movement and chronology; dragging there never changes the presentation order, and vice versa.
- **Shared scenes**: Combine keeps both source cards (`sharedFrom`), merges participants, takes the other card
  off the wall and marks it Needs review; the shared scene appears once in the breakdown.
- **Undo/redo** for every wall change (cards, placement, chronology, import, combine, delete, characters,
  episodes, restore), per open project. History is not stored in the project file (by design: it would bloat
  every save and Drive sync).
- **Mode B exact import** (.txt/.md): numbered or referenced entries, preview before commit, chosen owner,
  references from the file kept unless already in use, source filename and date recorded, one undo step.
- **Generated breakdown** in presentation order, shared scenes once, editorial notes excluded, optional card
  references; copy or save as Markdown.
- **Demo project kept separate**: "Try the demo wall" opens a fictional wall in memory only, clearly labelled;
  leaving it returns to the project's own (empty) wall. It is never written to a project.
- **Backups**: export the wall as JSON; restore a JSON backup (Olukotan's or the standalone prototype's, which is
  converted from card-held placements) after a preview, replacing the wall as one undoable step.
- **New in the integration**: "Cards from script scenes" makes one card per script scene (linked to the scene,
  heading as title, summary or first action line copied exactly; never duplicated); cards made from the script
  show "In script" and jump to their scene. Script character names are suggested when adding characters.
- Search, movement/status filters, Unassigned-only, zoom, print cards, warm wall look on device fonts (works
  offline in the desktop app), keyboard/phone placement via the card's Episode list and Move earlier/later.

Verification: 10 unit tests in `src/lib/story-wall.test.ts`; browser run on Mortal Sin Episode 3 (51 script
cards, characters, placement by list and drag, undo/redo, Mode B import and its undo, shared scene,
chronology, breakdown and Markdown save, JSON export, save → reload → reopen); phone layout checked.

## Pending

- Named alternative arrangements, duplicate/compare (the model already supports several arrangements).
- Rich episode/act workspace: markers, gap notes, minimap, bulk selection, placement conflict resolution.
- Scene outline editor with structured heading fields, linked revisions, snapshots and reconciliation rules.
- "Write this scene": turn a card into a scene heading and action in the screenplay (and keep them linked).
- Bringing the Beat Board and Story Wall together (they overlap).
- Mode A extraction review with source passages, manual boundaries and an optional consent-gated provider
  (Olukotan already has a user-key Anthropic adapter for breakdown tags that could be reused).
- DOCX/PDF extraction for Mode B (Olukotan's existing DOCX/PDF importers could feed it), OCR states.
- Printable A4/Letter card sheets with 4/6 cards and cutting guides (Print cards currently prints the wall).
- Notes on gaps/containers/project, relationship links, chronology warnings.
- Touch drag on phones (placement on phones uses the Episode list and Move buttons for now).

## Blocked / not silently assumed

- Real-time collaboration on a wall needs Olukotan's co-writing architecture review first.
- AI extraction stays off unless the user adds their own key and asks for it.
