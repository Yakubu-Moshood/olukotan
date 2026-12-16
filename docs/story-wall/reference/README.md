# Story Wall

A self-contained, browser-local story development wall. It has no account, paid service, or API key requirement.

## Run

Open `index.html` in a modern browser. For a local server, from this folder run `python -m http.server 4173` and visit `http://localhost:4173`.

The first launch creates a clearly labelled fictional demo project. Use **Export** for a JSON backup before clearing browser data. The app stores projects in localStorage; this is local persistence, not cloud sync.

## Workflow

Create cards with **New scene card**, edit them in the right panel, drag them from Unassigned into episode columns, and use **Generate breakdown** to create a Markdown export in current presentation order. **Combine shared scene** preserves both source cards and marks the combined card for review. **Import exact breakdown** is Mode B: it previews detected numbered/ID entries and commits them as one undoable transaction without rewriting their text. **Print cards** uses the current wall view and browser print dialog.

This first vertical build intentionally keeps AI extraction unavailable and does not pretend to offer it. Mode A, richer project dashboard/alternatives, PDF card-sheet generation, full JSON restore UI, scene-outline editing, conflict handling and multi-tab protection remain tracked in `SPEC_STATUS.md`.
