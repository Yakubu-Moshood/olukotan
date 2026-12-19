# World

*Build the world your story lives in.*

World is step 3 of the flow: **Story Idea → Profolio → World → Structure → Story Wall → Script → Review → Pitch Pack**. It's a working reference for films and series, which writers come back to while writing. It guides new writers but never fills anything in for them.

## Where it lives

- Per project, in `ProjectData.world` (`src/types.ts`). It saves locally and to Google Drive. Location pictures are shrunk to at most 1200 px.
- Logic and guidance text: `src/lib/world.ts`. Screen: `src/components/WorldView.tsx`.
- Entry points: home → 3 World, and View → World.

## Sections

- **Locations:**
  - each location has a name (as in the scene headings), INT / EXT, a description, a picture of the look, and notes;
  - **Used in N** lists the script scenes (tap to jump) and Story Wall cards that use it.
- **Rules:** each rule, and what happens when it's broken.
- **History:** backstory prose and an optional timeline.
- **Glossary:** term, language (Yoruba, Igbo, Hausa, Pidgin and others), meaning and pronunciation. It can be sorted A–Z.
- **Story so far:** a recap per earlier season. It shows for series (Structure in Series mode, or a Story Wall laid out in episodes).

## Guidance for new writers

- **A welcome** on first open, with a **Start here** checklist that ticks itself off:
  - 3 locations;
  - 2 rules;
  - a history paragraph of 25+ words.

  It can be closed and reopened with **Start here**.
- **Every section** gives one line on why it matters, plus **Questions**, **See an example** (an invented Nollywood-style world, never copied into the project) and **Common mistakes**.
- **Rules get genre-matched questions** (supernatural, crime, faith, period) from Genre and tone in Story Idea.
- **Notes** (switchable): places used in scenes or cards but not described, and rules with no consequence.

## Links with the script and Story Wall (suggestions only)

- **World → script:** location names are added to the scene-heading location suggestions.
- **Script → World:** **Found in your script or Story Wall, not in World yet** lists unlisted locations with one-tap **Add**. A likely match is flagged ("might be the same place as…"), and nothing is renamed automatically.
- Matching ignores case and apostrophe style ("Mama Ngozi's Shop" = "MAMA NGOZI'S SHOP").
