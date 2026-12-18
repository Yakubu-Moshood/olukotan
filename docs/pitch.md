# Pitch Pack

*Get it ready to send.*

Pitch Pack is step 6: **Story Idea → Profolio → World → Structure → Story Wall → Pitch Pack**, alongside the script. It holds the documents a writer sends out. Every document starts from the writer's own words in the earlier stages and is edited here. Missing pieces are flagged, never filled.

## Where it lives

- Per project, in `ProjectData.pitch` (`src/types.ts`). It saves locally and to Google Drive. Images are shrunk to at most 1600 px, with up to 12 per pitch.
- Logic: `src/lib/pitch.ts`. Screen: `src/components/PitchView.tsx`.
- Entry points: home → 6 Pitch Pack, and View → Pitch Pack.

## Tabs

- **Pitch details:**
  - title, logline, genre and tone, and format and length, each refillable from Story Idea or the Story Wall;
  - why this story, why now; audience and platform; about the writer / team;
  - **comparable titles**;
  - **characters**, from Profolio, with the main characters ticked to start;
  - **images** (tone and look, character photos, references);
  - **contact for pitches**, kept separate from the script's title page.
- **One-sheet:** a short synopsis (it can start from the opening of the synopsis), plus the details above.
- **Synopsis:** the full synopsis, which can be brought in from Story Idea.
- **Treatment:** a draft can be started from the Structure beats (in order, under their act or episode headings) or the Story Wall cards (episode by episode), then written up by the writer. A line starting `# ` is a heading.
- **Pitch deck:** landscape slides: title (over the first tone image), logline, why now, tone and look, characters, the story, episodes (series), comps, audience, and the writer / team. Slides with nothing to show are left out, and any slide can be unticked.

- **Series bible** (**Story bible** for films): put together from every stage.
  - **Overview:** logline, short synopsis and comps.
  - **Story engine** (series).
  - **Tone and style**, with tone images.
  - **The world:** World locations with pictures, rules, history and timeline.
  - **Characters:** fuller Profolio entries (who they are, age, occupation, personality, wants, what's in the way, needs, secret, start and end of the arc) with pictures.
  - **Season one** (series): the season arc, started from the Structure season beats, and episode summaries, started from each episode's beats or Story Wall cards. For a film, this section is **The story**.
  - **Story so far** (from World).
  - **Future seasons** (series).
  - **Themes**, started from Story Idea.
  - **Glossary** (from World).

  Empty sections are left out, and any section can be unticked. The PDF includes pictures; the Word file is text only.

Each document shows **Still to add** and a live preview. Exports:
- **PDF** through the print window ("Save as PDF"), A4, or A4 landscape for the deck;
- **Word (.docx)** for the one-sheet, synopsis and treatment.

## Comparable titles

- **Search:** Wikipedia (free, no key, film and TV pages only). Titles that aren't on Wikipedia can be added by hand.
- **Suggest (optional AI, the writer's own key):** Nollywood / African, international, or both, and recent titles only if wanted. Each suggestion is checked against Wikipedia: ✓ **Confirmed** when a film or series page has the same title (and the same year if both give one), or ⚠ **Couldn't confirm: check before using**. Nothing is added until the writer taps Add.
- The "X meets Y" comps line is written by the writer.
- No posters are fetched.

## What's missing?

Optional AI. It asks up to 6 questions a producer might ask (hook, stakes, why now, audience, comps, ending), and never writes.
