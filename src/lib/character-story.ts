import type { StoryWall, StoryWallCard } from "../types";
import { askAi, type AiSettings } from "./ai-breakdown";
import { addCard, addNote, bestSplit, chronologyFor, NOTE_COLOURS, splitEntries } from "./story-wall";

/**
 * Import a character's already-written story into Story Wall and break it into pieces: by paragraph (the writer's own
 * words, kept exactly) or into story beats with AI (the user's own Anthropic or OpenAI key; only this text is sent). The pieces go to
 * Unassigned as sticky notes (default) or as cards on the character's timeline, in one undoable step.
 */

export interface StoryPiece { id: string; title?: string; text: string; movement?: string }

/** Splits by numbered entries, blank-line blocks or paragraphs, whichever fits the text. Words are kept exactly. */
export function piecesByParagraph(text: string): StoryPiece[] {
  return splitEntries(text, bestSplit(text)).map((entry, i) => ({ id: `p${i}`, text: entry.text }));
}

const AI_SYSTEM = (movements: string[]) => `You are a story editor helping a screenwriter (often Nollywood and African diaspora drama) turn a character's written backstory or arc into story beats for a story wall.
Break the character's story into its distinct beats, in the order they happen in the character's life. Each beat is one event or turning point: who does what, and what changes.
Keep the writer's names, places and facts; do not invent events. Write each beat in the present tense, 1–3 sentences, in British English.
Give each beat a short title (2–6 words). Choose the movement it belongs to from this list, in order: ${movements.map((m) => `"${m}"`).join(", ")}.
Reply with JSON only, no other text: {"beats":[{"title":"...","text":"...","movement":"..."}]}`;

export async function piecesWithAi(settings: AiSettings, characterName: string, movements: string[], text: string, fetchImpl: typeof fetch = fetch): Promise<StoryPiece[]> {
  const reply = await askAi(settings, `Character: ${characterName}\n\nThe character's story:\n${text}`, fetchImpl, { system: AI_SYSTEM(movements), maxTokens: 6000 });
  return parseAiBeats(reply, movements);
}

export function parseAiBeats(reply: string, movements: string[]): StoryPiece[] {
  let raw: unknown;
  try { raw = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)); } catch { throw new Error("The AI's answer couldn't be read. Try again, or break it down by paragraph."); }
  const beats = Array.isArray((raw as { beats?: unknown })?.beats) ? (raw as { beats: unknown[] }).beats : [];
  const pieces = beats.flatMap((beat, i) => {
    const { title, text, movement } = (beat ?? {}) as Record<string, unknown>;
    if (typeof text !== "string" || !text.trim()) return [];
    return [{ id: `a${i}`, title: typeof title === "string" && title.trim() ? title.trim() : undefined, text: text.trim(), movement: typeof movement === "string" && movements.includes(movement) ? movement : undefined }];
  });
  if (!pieces.length) throw new Error("The AI didn't find any beats in that text.");
  return pieces;
}

/** Adds the pieces in order, in one step: sticky notes in Unassigned, or the character's own cards (Unassigned, on their timeline). */
export function addStoryPieces(wall: StoryWall, characterId: string, pieces: StoryPiece[], as: "notes" | "cards", source: { filename?: string; ai: boolean }, importedAt = new Date().toISOString()): StoryWall {
  const character = wall.characters.find((item) => item.id === characterId);
  if (!character) return wall;
  const origin: StoryWallCard["source"] = { mode: "character-story", characterId, ai: source.ai, filename: source.filename, importedAt };
  let next = wall;
  // Cards continue the character's chronology after their last card.
  let chronology = Math.max(0, ...wall.cards.map((card) => card.chronology));
  const startAfter = chronologyFor(wall, characterId).at(-1)?.chronology ?? 0;
  if (startAfter > chronology) chronology = startAfter;
  for (const piece of pieces) {
    if (as === "notes") {
      const made = addNote(next, piece.title ? `${piece.title}\n${piece.text}` : piece.text, {}, NOTE_COLOURS[0]);
      next = { ...made.wall, cards: made.wall.cards.map((card) => card.id === made.card.id ? { ...card, shortTitle: piece.title ?? "", source: origin } : card) };
    } else {
      chronology++;
      const title = piece.title ?? piece.text.split(/\s+/u).slice(0, 7).join(" ") + (piece.text.split(/\s+/u).length > 7 ? "…" : "");
      next = addCard(next, { ownerId: characterId, shortTitle: title, description: piece.text, movement: piece.movement && character.movements.includes(piece.movement) ? piece.movement : character.movements[0], chronology, source: origin }).wall;
    }
  }
  return next;
}
