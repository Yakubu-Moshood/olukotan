# Structure

*Find the shape of your story.*

Structure is step 4 of the flow: **Story Idea → Profolio → World → Structure → Story Wall → Script → Review → Pitch Pack**. The writer picks or makes a structure and writes each story beat in their own words. Olukotan explains what each beat does and asks guiding questions; it never writes beats, assigns scenes or moves cards.

## Where it lives

- Per project, in `ProjectData.structure` (`src/types.ts`). It saves locally and to Google Drive with the rest of the project.
- Templates: `src/lib/structure-templates.ts`. Logic: `src/lib/structure.ts`. Screen: `src/components/StructureView.tsx`.
- Entry points: home → "Start a story, step by step" → 4 Structure, and View → Structure.

## What's in it

- **11 built-in structures:**
  - Three-Act (2A / 2B), the default;
  - Save the Cat (15 beats);
  - Hero's Journey (12 stages);
  - Story Circle;
  - Seven-Point;
  - Sequence Approach;
  - TV One-Hour;
  - TV Half-Hour;
  - Short-Form / Vertical;
  - Freytag's Pyramid;
  - Kishōtenketsu.

  There is also a **Season Arc** for series, and **Blank**. Each structure shows who it's by, a summary, "Often used for…", and its beats. Structures that match the writer's Genre and tone (from Story Idea) are marked "Suggested for your genre". Any structure can be used for any story.
- **Each beat:** what it does, guiding questions under **?**, and a box for the writer's own text.
- **Switching structure:** beats that mean the same thing (they share a `key`, such as `midpoint`) carry the text and the beat id across, so Story Wall tags keep working. Written beats with no match go to **From your earlier structure**, where they can be put back or removed. Nothing is lost silently.
- **Edit beats:** rename, describe, reorder, add and remove beats. Removing a written beat keeps it with the leftovers.
- **Save as my structure:** saves the beats (not the writing) as a template on this device, listed under **My structures** in any project.
- **Film or series:**
  - **Series** has a **Season** structure (Season Arc by default) plus a structure per episode.
  - The episodes start from the Story Wall's episodes; more can be added.
  - "New episodes use…" sets the episode template.
  - Series is the starting mode when the Story Wall is laid out in episodes.
- **Page / time targets:** off by default. When on, each beat shows "≈ p.12" or "≈ 12 min" from its share of the length.
- **What's missing?:** with the writer's own AI key, the AI may only ask up to 6 questions about empty or thin beats.

## Link to the Story Wall (only what the writer does)

- A card's details have an optional **Story beat** picker, grouped by Film, or by Season and episodes.
- Tagged cards show a small ◆ beat label. A **Story beats** switch hides the labels.
- In Structure, each beat shows how many cards are tagged with it, and lists them.
- **Add a card for this beat** creates a hand-made card (NCC-…) at the top of Unassigned, carrying the beat's text and tag.
- The Story Wall's yellow sticky notes (the old Beat Board "beats") are separate and unchanged.
