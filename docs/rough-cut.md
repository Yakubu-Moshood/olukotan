# Assemble rough cut (Story Wall, AI)

Once each character's story is broken down into cards, **Assemble rough cut** on the Story Wall's arrangement bar lays them out into episodes as a first draft, like a rough cut in editing. You then read it, fill the gaps, and add, remove or rearrange anything.

## Setup
- **Number of episodes**, and optionally **scenes per episode** (switch it off to let the story decide).
- **Allow flashbacks**: off by default, so every character's cards stay in their story order.
- **Characters**: whose cards to use.
- **Use from your other stages**: Story Idea, Structure, World, Profolio, wherever you've written something.
- **Attach a story document**: a treatment, synopsis or notes (Word, PDF or text). Optional.
- The size of the request and the provider it goes to are shown before anything is sent. Your API key stays on this device.

## What the AI does
- Finds **shared events**: the same encounter told from two characters' sides.
- Flags **contradictions** between cards and suggests the smallest fix to one card.
- Marks **gaps** where the story jumps.
- Arranges the cards into the episodes you asked for, with a working title and one-line summary for each.

It never writes scenes.

## Big stories
When there are more than 120 cards (or the request would be very large), the rough cut is done in steps so nothing is rushed or dropped:
1. The **season plan**, made from short card lines, decides which events go in which episode and finds shared events.
2. **Each episode** is then read in full: the best order, contradictions, gaps, and its title and summary.

The setup screen says when this will happen and how many requests it takes. If one episode can't be checked, it keeps the season plan's order and you're told. Contradictions are checked within each episode.

## Review, then Create
Nothing changes until you press **Create rough cut**:
- Shared events (ticked) become one new shared card in the rough cut. Both original cards are kept, unchanged.
- **Apply this fix** changes that card's text only if you tap it. The card shows **AI-edited**, and **Restore original** in its details puts the old text back.
- Gaps (ticked) become pink **GAP** sticky notes where they fall.
- Cards the AI left out stay in Unassigned.

The rough cut is a new arrangement, e.g. "Rough cut 1 (AI)", with its own episodes. **Main is never touched.** Switch between them from the arrangement list, compare them with **Compare**, or press Undo once to take the rough cut away.

## Re-assemble one episode
In any episode's ⋯ menu, **Re-assemble this episode (AI)** reworks just that episode:
- a better order for its cards;
- contradictions, with a fix only if you tap it;
- gaps;
- a fresh title and summary, which you can choose not to use.

The review screen shows the current and suggested order side by side, and nothing changes until you press **Apply**. Sticky notes keep their place, and the episode's old GAP notes are replaced by the new ones you tick. Only that episode changes, and one Undo takes it back.

## Fill a gap
Click a **GAP** note. Its details panel has **Fill this gap**: choose the character (it starts with the one whose card comes just before the gap) and press **Write this card**. A new scene card takes the note's place, with the gap kept in the card's notes, ready for you to write.

## Main: your locked assemblage
The rough cut is only a starting point. Your final episodes live in **Main**, which is marked with a green **Main** badge and "(Main)" in the arrangement list. **Structure, Pitch Pack and World always read Main**, whichever arrangement is open on the wall.

There are two ways to get from the rough cut to your final episodes:
- **Build Main yourself** with the rough cut beside it, using **Compare**.
- **Polish the rough cut itself.** Cut 7 episodes down to 5, rearrange and fill the gaps, then press **Make this my Main**. Its episodes become Main. The old Main isn't deleted: it's kept as a backup arrangement named "Main arrangement (before 25 Dec)", and Undo takes the switch back.
