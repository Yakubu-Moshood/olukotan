# Story Wall specification status

Last updated: 2026-12-16 (integrated into Olukotan)

Story Wall now lives inside Olukotan as **View → Story Wall**. It is saved in each project's data
(`projectData.storyWall`, see `src/types.ts`), so it saves, autosaves, backs up and syncs to Google Drive with
the screenplay. The model is `src/lib/story-wall.ts` (pure functions, tested in `src/lib/story-wall.test.ts`);
the screen is `src/components/StoryWallView.tsx`. The original standalone prototype is kept for reference in
`docs/story-wall/reference/` and is not built or shipped.

## Integrated and verified in Olukotan

- **From the home screen**: "Story Wall" (step 3 of "Start a story, step by step") creates a project that opens on its wall (story first,
  script later); each recent project has a "Story Wall" button that opens it straight on its wall.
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
- **Mode B exact import** (.docx, .txt, .md): Word's automatic numbering (on the paragraph or its "List Number" style)
  is read so each numbered scene becomes a card, with sub-points kept on their scene; the writer can re-split by
  numbered entries, blank-line blocks or every paragraph in the preview; an entry starting with INT./EXT. gets it as the
  card's heading (the text itself is unchanged); numbered or referenced entries, preview before commit, chosen owner,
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
- **Sticky notes**: plain notes (free text, six colours; no character, reference or chronology) added at the end of
  any episode, before or after any placed card, or loose in Unassigned; dragged, ordered and undone like cards.
  Left out of the story breakdown unless "Include sticky notes" is ticked.
- **Beat Board folded in**: the Beat Board view and its split-screen pane are gone (the pane now shows Story Wall).
  A project's beats come onto its wall as sticky notes when the wall is set up (or with "Bring in N Beat Board
  beats"), once each, keeping title, text, colour and linked scenes. `projectData.beats` is left unchanged, so the
  fold is reversible. Document → Send to Script now sends sticky notes (first line as the summary, rest as action).
- **Alternative arrangements**: switch, Duplicate (copy the current order to try a variation), New (empty), Rename,
  Delete (never the last), and Compare two arrangements side by side with moved cards highlighted. Cards are
  shared by all arrangements; only placements differ.
- **Episode titles and episodes per arrangement:** Rename (or Add episode) has an optional Title, shown as
  "Episode 1 · The Debt" on the wall, in Move to and the card's episode list, in the episode view (where the title is
  edited in place) and in the Pitch Pack treatment. Episodes can also belong to one arrangement (`arrangementId`): an
  arrangement with episodes of its own (e.g. a rough cut with a different episode count) shows only those; every other
  arrangement shows the shared episodes, exactly as before. Duplicating such an arrangement copies its episodes;
  deleting it removes them. Shared episodes are never touched. Scene numbers count within each set (EP-01 again).
- **Assemble rough cut (AI):** arrangement bar → setup (episode count, optional scenes-per-episode target, flashbacks
  on/off, characters, material from Story Idea / Structure / World / Profolio, optional story document, request size) →
  one AI read (shared events, contradictions with a suggested fix, gaps, N episodes with titles and summaries) → review
  (tick/untick; "Apply this fix" only when tapped) → a new arrangement with its own episodes. Main untouched; one Undo.
  See `docs/rough-cut.md`.
- **Rough cut at scale:** above 120 cards (or ~45k tokens) it runs a season plan (short card lines) and then one detailed
  pass per episode, with progress shown; a failed episode keeps the plan's order and is reported. **Re-assemble this
  episode (AI)** (episode ⋯ menu) reworks one episode with review (order, contradictions, gaps, optional new title).
  **GAP note → card**: "Write this card" replaces the note with a new card for a character, gap kept in its notes.
- **Main arrangement:** `wall.mainArrangementId` (older walls: the first arrangement using the shared episodes). Structure,
  Pitch Pack and World read Main via `asMain`, whatever is open. "Make this my Main" (`makeMain`) promotes an
  arrangement; a rough cut's own episodes become the shared ones, the old Main keeps its episodes as a backup
  "(before <date>)", and any other arrangement using the old episodes gets its own copies.
- The Project wall / Character story switch slides; with no characters yet, Character story asks for one.
- Search, movement/status filters, Unassigned-only, zoom, print cards, warm wall look on device fonts (works
  offline in the desktop app), keyboard/phone placement via the card's Episode list and Move earlier/later.

Verification: 13 unit tests in `src/lib/story-wall.test.ts`; a second browser run (older project with two beats:
beats as notes, notes before/after/at the end, colour, undo/redo, duplicate arrangement, compare, switch back,
breakdown with and without notes, Send to Script choices, save → reload → reopen); browser run on Mortal Sin Episode 3 (51 script
cards, characters, placement by list and drag, undo/redo, Mode B import and its undo, shared scene,
chronology, breakdown and Markdown save, JSON export, save → reload → reopen); phone layout checked.

- **Import a character's story** (Character story view → "Import [Name]'s story…"): paste text or open .docx/.txt/.md, then break it down either *by paragraph* (words kept exactly) or *into story beats with AI* (the user's own Anthropic key from AI suggestions settings; only that story text is sent). A preview lets the writer untick pieces, then they land in Unassigned as sticky notes (default) or as the character's cards on their timeline, with movements from the AI where given. One undo removes the whole import. Each piece records `source: { mode: "character-story", characterId, ai, filename, importedAt }`, shown as a "[Name]'s story" tag on notes and in card/note details. Verified with a Word file, a stubbed Anthropic reply, save/reload/reopen, and phone width.
- **Mode B references on their own line, and sections:** a reference may sit alone on its line (or end a Word line break) with the scene text underneath, e.g. `JOCHEBED-01` ↵ text. All-caps headings between entries ("ONSET & COMPLICATION") are read as sections, never appended to the previous card; a title or intro before the first entry is left out. When the cards belong to a character, the file's sections can become that character's movements (ticked by default; movements their existing cards still use are kept) and each card goes into its section. A file whose references use a character's prefix picks that character by default. Imported cards are titled from their first words instead of "Imported scene". Verified with a 130-card Word breakdown (4 sections → 26/33/40/31 cards).

- **Board scrolling, bold text and a hideable sidebar:** on desktop the board fits the window and scrolls (it used to grow to its full height and be cut off, so long columns couldn't be reached). Card descriptions, card notes and sticky notes take Ctrl+B / Ctrl+I / Ctrl+U and the toolbar's B/I/U, stored as the script's Fountain markers (**bold**, *italic*, _underline_) and shown formatted on the cards; the toolbar acts on the Story Wall box last typed in, otherwise the script. The sidebar can be hidden from the button beside the Story Wall title; the choice is remembered on that device only.

- **Formatted card text and an independently scrolling Unassigned column:** card descriptions, card notes and sticky notes are edited in a formatted box (`RichTextArea`) that shows bold, italic and underline as you type (Ctrl+B/I/U or the toolbar), with line breaks kept; the stored text is still Fountain markers, written per line. On desktop the Unassigned column scrolls on its own and stays in view, so its cards can be browsed while the episodes stay still. Cards keep the writer's line breaks.

- **Scene numbers and per-column card size:** a column's ⋯ menu numbers its scene cards in order (EP-01 Sc.01, Sc.02 …; ACT-01 for acts; sticky notes skipped), renumbers, or clears. The scene number lives on the card's placement in the active arrangement, never on the card, so the story reference (JOCHEBED-01) is untouched: on the project wall the scene number replaces it, the "Story numbers" switch shows both, and taking a card out of the episode (or clearing its number in Card details) brings the reference back. Reordering within the episode keeps numbers until Renumber. Scene numbers appear in search and the breakdown. Each column can show cards Full, Compact or Titles only (per device).

- **Episode on its own:** a column's ⋯ menu → "View [Episode] on its own" opens a full-screen grid of big cards with full text (3–6 per row, default 5, remembered per device; one per row on phones). Drag onto a card's left half to place before it, right half after; Previous/Next (Alt+←/→) switch episodes; double-click a card to edit it on the wall; Print (A4 landscape); Esc closes.

- **Resets and swapping:** an episode's ⋯ menu → "Send all cards back to Unassigned" empties that episode only (sticky notes too; Undo restores). "Reset all…" in the arrangement bar empties every episode after a confirmation that shows the counts, with "Keep a copy of the arrangement as it is now" ticked by default (saved as "<name> (before reset <date>)"). Resets move placements only: cards, text, timelines and other arrangements are untouched; scene numbers go with the placements. Dropping a card on the middle of another placed card swaps them (top/bottom edge still inserts before/after; in the episode view, left/right edges); a swap within an episode keeps scene numbers with their cards, across episodes the moved cards lose them.

- **Newly created cards (NCC):** "New scene card" numbers cards NCC-01, NCC-02 … (own counter, never reused) and puts them at the top of Unassigned, newest first, above imported cards. They still belong to a character (first character on the wall, or the one in Character story; changeable in Card details). Imported cards keep their character numbering; existing hand-made cards keep their refs.

- **Several cards at once:** Ctrl/Cmd+click picks cards, Shift+click adds a range in a column, a column's ⋯ menu has "Select all in [column]", and a Select button (for touch) makes taps pick. A bar shows the count with Move to (Unassigned or an episode, keeping board order), Delete… (confirmation with the count and a list; removes from every arrangement; references never reused; one Undo restores) and Clear; Delete key opens the confirmation, Esc clears. A plain click still opens Card details.

- **PDF import:** "Import exact breakdown" and "Import [Name]'s story" accept PDF files (text-based; scanned PDFs get a clear "needs OCR" message). `src/lib/pdf-text.ts` rebuilds paragraphs from the PDF's positioned lines (larger gaps or a first-line indent start a paragraph; wrapped lines are joined, hyphenated words rejoined; a paragraph runs on across a page when the page's last line is full width), keeps references, headings and entry starts on their own lines, and drops page numbers and headers/footers repeated at the same height. Yaks's 130-card breakdown exported to PDF imports identically to the Word file.

## Pending

- Rich episode/act workspace: markers, gap notes, minimap, bulk selection, placement conflict resolution.
- Scene outline editor with structured heading fields, linked revisions, snapshots and reconciliation rules.
- "Write this scene": turn a card into a scene heading and action in the screenplay (and keep them linked).
  Parked until the workflow is decided (Send to Script already does a simple version for sticky notes).
- Arrangement snapshots (dated copies) and a side-by-side compare that also shows order changes within an episode.
- Mode A extraction review with source passages, manual boundaries and an optional consent-gated provider
  (Olukotan already has a user-key Anthropic adapter for breakdown tags that could be reused).
- PDF extraction for Mode B (Olukotan's PDF importer could feed it), OCR states.
- Printable A4/Letter card sheets with 4/6 cards and cutting guides (Print cards currently prints the wall).
- Notes on gaps/containers/project, relationship links, chronology warnings.
- Touch drag on phones (placement on phones uses the Episode list and Move buttons for now).

## Blocked / not silently assumed

- Real-time collaboration on a wall needs Olukotan's co-writing architecture review first.
- AI extraction stays off unless the user adds their own key and asks for it.
