# Review

*See your script as a reader does.*

Review is step 7: **… → Script → Review → Pitch Pack**. It's self-coverage for shorts, features, TV episodes, pilots and vertical episodes. It's short enough to read in about two minutes, and it never rewrites.

## Where it lives

- Reports are stored per project in `ProjectData.review`; each records the draft it read (File → Drafts…).
- Logic: `src/lib/review.ts`. Screen: `src/components/ReviewView.tsx`.
- Entry points: home → 7 Review, and View → Review. The format is guessed from the project and can be changed.

## Script numbers (instant, no AI)

- Pages compared with the format's usual range, and the scene count.
- **Who carries the story:** each main character's share of scenes.
- **Flags, only when something is off:**
  - a main character absent for a long stretch;
  - very long scenes;
  - many speaking characters in the opening pages;
  - length outside the usual range.
- **Reverse outline:** one line per scene (number, page, heading, length, who's in it). Tap a scene to go to it.

## Reader's coverage (optional AI, the writer's own key)

- **Before the read:**
  - you can rate yourself on the six areas first (optional);
  - you can name one thing for the reader to focus on (optional);
  - a notice gives the size of the read and says the script goes to the writer's provider.
- **The reader also sees what the writer planned** (logline, Structure beats, main characters' goals) and points out where the page differs.
- **Report:**
  - the reader's logline next to yours;
  - ratings for Premise, Story, Structure, Characters, Dialogue and Pacing, each with one line, the writer's own rating, and arrows against the previous read;
  - the verdict (switchable);
  - **top 5 issues**, each with scene links, likely cause and a question for the writer, marked **Fixed / Disagree / Later**;
  - 3 strengths, loose threads and format checks.
- **Validation:** only well-formed items and scene numbers that exist are kept.
- **History:** every read is kept with its date and draft. **Save report as PDF** shares it.
