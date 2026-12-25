import type { Beat, StoryCardStatus, StoryWall, StoryWallArrangement, StoryWallCard, StoryWallCharacter, StoryWallContainer } from "../types";
import type { SceneRow } from "./scene-index";

/**
 * Story Wall: character-led scene cards, arranged into episodes or acts.
 *
 * Integrated from the standalone Story Wall prototype (docs/story-wall). The rules it keeps:
 * - Source cards (what happens) are separate from placements (where a card sits in an arrangement).
 * - Card ids and visible references (MARA-03) are stable; changing the owner keeps the reference.
 * - Each character's chronology (movement + order) is independent of presentation order.
 * - A shared scene keeps both source cards and appears once in the generated breakdown.
 * - Mode B import keeps the imported text exactly as written.
 * All functions here are pure: they return a new wall and never change the one passed in.
 */

export const STORY_COLORS = ["#e3b421", "#8fa9c8", "#b79ac9", "#9aa982", "#d18265", "#d9a19a", "#8fb8a9", "#c5a478"];
export const STATUSES: StoryCardStatus[] = ["Draft", "In review", "Approved", "Needs review"];
export const DEFAULT_MOVEMENTS = ["Onset & Complication", "Escalation", "Resolution"];
export const FORMATS = ["Series", "Web series", "Feature film", "Short film", "Vertical series", "Custom"];
export const NOTE_COLOURS = ["#fff27a", "#ffc6d9", "#b9e6ff", "#c8f0b4", "#ffd59e", "#e3d4ff"];
export const isNote = (card: StoryWallCard) => card.kind === "note";
const NO_OWNER_PREFIX = "SC";

let counter = 0;
export const storyId = (kind: string) => `${kind}-${Date.now().toString(36)}-${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const isFilm = (format: string) => /film/iu.test(format);
export const containerKind = (format: string): StoryWallContainer["kind"] => isFilm(format) ? "act" : "episode";

export function createWall(options: { format: string; count: number; runtimeTarget?: string; logline?: string }): StoryWall {
  const kind = containerKind(options.format);
  const arrangement: StoryWallArrangement = { id: storyId("arr"), name: "Main arrangement", placements: [] };
  return {
    schemaVersion: 1, format: options.format, runtimeTarget: options.runtimeTarget || undefined, logline: options.logline || undefined,
    characters: [], cards: [], arrangements: [arrangement], activeArrangementId: arrangement.id,
    containers: Array.from({ length: Math.max(1, Math.min(60, options.count)) }, (_, i) => ({ id: storyId("ctr"), name: `${kind === "act" ? "Act" : "Episode"} ${i + 1}`, kind })),
  };
}

export const activeArrangement = (wall: StoryWall) => wall.arrangements.find((item) => item.id === wall.activeArrangementId) ?? wall.arrangements[0];
const withArrangement = (wall: StoryWall, change: (arrangement: StoryWallArrangement) => StoryWallArrangement): StoryWall => {
  const current = activeArrangement(wall);
  return { ...wall, arrangements: wall.arrangements.map((item) => item.id === current.id ? change(item) : item) };
};
export const placementOf = (wall: StoryWall, cardId: string) => activeArrangement(wall).placements.find((item) => item.cardId === cardId);

/** Cards in a container, in presentation order; or the unassigned cards (containerId null), in the order they were made. */
export function cardsIn(wall: StoryWall, containerId: string | null): StoryWallCard[] {
  const byId = new Map(wall.cards.map((card) => [card.id, card]));
  if (containerId) return activeArrangement(wall).placements.filter((item) => item.containerId === containerId).flatMap((item) => byId.get(item.cardId) ?? []);
  const placed = new Set(activeArrangement(wall).placements.map((item) => item.cardId));
  return wall.cards.filter((card) => !placed.has(card.id));
}

export function cleanPrefix(text: string) { return text.replace(/[^\p{L}\p{N}]/gu, "").toLocaleUpperCase("en-GB").slice(0, 12); }

export function addCharacter(wall: StoryWall, input: { name: string; prefix?: string; hierarchy?: string }): { wall: StoryWall; character: StoryWallCharacter } {
  const name = input.name.trim();
  let prefix = cleanPrefix(input.prefix || name) || "CHAR";
  // Prefixes must be unique so references stay unambiguous.
  const used = new Set(wall.characters.map((item) => item.prefix));
  for (let n = 2; used.has(prefix); n++) prefix = `${cleanPrefix(input.prefix || name) || "CHAR"}${n}`;
  const character: StoryWallCharacter = { id: storyId("chr"), name, prefix, color: STORY_COLORS[wall.characters.length % STORY_COLORS.length], hierarchy: input.hierarchy ?? (wall.characters.length ? "Supporting" : "Protagonist"), movements: [...DEFAULT_MOVEMENTS] };
  return { wall: { ...wall, characters: [...wall.characters, character] }, character };
}

export const updateCharacter = (wall: StoryWall, id: string, patch: Partial<Omit<StoryWallCharacter, "id">>): StoryWall =>
  ({ ...wall, characters: wall.characters.map((item) => item.id === id ? { ...item, ...patch } : item) });

/** The next visible reference for an owner: MARA-04 after MARA-03. Numbers are never reused, even after a card is deleted. */
export function nextRef(wall: StoryWall, ownerId: string, taken: string[] = []): string {
  const prefix = wall.characters.find((item) => item.id === ownerId)?.prefix ?? NO_OWNER_PREFIX;
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, "u");
  const highest = Math.max(wall.refCounters?.[prefix] ?? 0, ...[...wall.cards.map((card) => card.ref), ...taken].map((ref) => Number(ref.match(pattern)?.[1] ?? 0)));
  return `${prefix}-${String(highest + 1).padStart(2, "0")}`;
}

const nextChronology = (wall: StoryWall) => Math.max(0, ...wall.cards.map((card) => card.chronology)) + 1;

export function addCard(wall: StoryWall, input: Partial<StoryWallCard> = {}): { wall: StoryWall; card: StoryWallCard } {
  const owner = wall.characters.find((item) => item.id === input.ownerId) ?? (input.ownerId === "" ? undefined : wall.characters[0]);
  const ownerId = owner?.id ?? "";
  const card: StoryWallCard = {
    id: storyId("card"), ref: input.ref ?? nextRef(wall, ownerId), shortTitle: input.shortTitle ?? "New scene", description: input.description ?? "",
    ownerId, participants: input.participants ?? (ownerId ? [ownerId] : []), movement: input.movement ?? owner?.movements[0] ?? DEFAULT_MOVEMENTS[0],
    chronology: input.chronology ?? nextChronology(wall), status: input.status ?? "Draft", heading: input.heading, notes: input.notes,
    source: input.source ?? { mode: "manual" }, sharedFrom: input.sharedFrom,
  };
  return { wall: { ...wall, cards: [...wall.cards, card], refCounters: countRef(wall.refCounters, card.ref) }, card };
}

/** Remembers the highest number used for a reference's prefix. */
function countRef(counters: StoryWall["refCounters"], ref: string): Record<string, number> {
  const match = ref.match(/^(.+)-(\d+)$/u); if (!match) return { ...counters };
  return { ...counters, [match[1]]: Math.max(counters?.[match[1]] ?? 0, Number(match[2])) };
}

/** Prefix for scene cards made by hand on the wall ("NCC-01": newly created card), separate from any character's numbering. */
export const NEW_CARD_PREFIX = "NCC";
/** The next NCC number. Like every reference, a number is never reused, even after its card is deleted. */
export function nextNewCardRef(wall: StoryWall): string {
  const pattern = new RegExp(`^${NEW_CARD_PREFIX}-(\\d+)$`, "u");
  const highest = Math.max(wall.refCounters?.[NEW_CARD_PREFIX] ?? 0, ...wall.cards.map((card) => Number(card.ref.match(pattern)?.[1] ?? 0)));
  return `${NEW_CARD_PREFIX}-${String(highest + 1).padStart(2, "0")}`;
}
/**
 * A scene card made by hand: numbered NCC-01, NCC-02 … and put at the top of the pile (newest first), above imported cards.
 * It still belongs to a character (for their timeline), which can be changed in Card details.
 */
export function addNewCard(wall: StoryWall, ownerId: string): { wall: StoryWall; card: StoryWallCard } {
  const made = addCard(wall, { ownerId, ref: nextNewCardRef(wall) });
  return { wall: { ...made.wall, cards: [made.card, ...made.wall.cards.filter((card) => card.id !== made.card.id)] }, card: made.card };
}

/** Edits a card. Its id and reference never change; a new owner's first movement is used if the old one isn't theirs. */
export function updateCard(wall: StoryWall, id: string, patch: Partial<Omit<StoryWallCard, "id" | "ref">>): StoryWall {
  return { ...wall, cards: wall.cards.map((card) => {
    if (card.id !== id) return card;
    const next = { ...card, ...patch };
    if (patch.ownerId !== undefined && patch.ownerId !== card.ownerId) {
      const owner = wall.characters.find((item) => item.id === patch.ownerId);
      if (owner && !owner.movements.includes(next.movement)) next.movement = owner.movements[0];
      next.participants = [...new Set([...(owner ? [owner.id] : []), ...next.participants.filter((p) => p !== card.ownerId)])];
    }
    return next;
  }) };
}

/** Removes a card and its placements. Shared scenes that came from it keep their record of it. */
export function deleteCard(wall: StoryWall, id: string): StoryWall {
  const cleared = { ...wall, cards: wall.cards.filter((card) => card.id !== id) };
  return { ...cleared, arrangements: cleared.arrangements.map((item) => ({ ...item, placements: item.placements.filter((p) => p.cardId !== id) })) };
}

/** Deletes several cards and sticky notes at once (one undo step). Their references are never reused. */
export function deleteCards(wall: StoryWall, ids: string[]): StoryWall {
  const gone = new Set(ids);
  const cleared = { ...wall, cards: wall.cards.filter((card) => !gone.has(card.id)) };
  return { ...cleared, arrangements: cleared.arrangements.map((item) => ({ ...item, placements: item.placements.filter((p) => !gone.has(p.cardId)) })) };
}
/** Moves several cards to the end of an episode, in the order given, or back to Unassigned (containerId null). */
export function placeCards(wall: StoryWall, ids: string[], containerId: string | null): StoryWall {
  return ids.reduce((next, id) => placementOf(next, id)?.containerId === containerId && containerId ? next : placeCard(next, id, containerId), wall);
}

/** Places a card in a container (before another card, or at the end), or makes it unassigned (containerId null). */
export function placeCard(wall: StoryWall, cardId: string, containerId: string | null, beforeCardId: string | null = null): StoryWall {
  return withArrangement(wall, (arrangement) => {
    const previous = arrangement.placements.find((item) => item.cardId === cardId);
    // Reordering within the same episode keeps the scene number; moving to another episode (or Unassigned) drops it.
    const keep = previous && previous.containerId === containerId && previous.scene ? { scene: previous.scene } : {};
    const placements = arrangement.placements.filter((item) => item.cardId !== cardId);
    if (!containerId) return { ...arrangement, placements };
    let at = beforeCardId ? placements.findIndex((item) => item.cardId === beforeCardId) : -1;
    if (at < 0) {
      // After the last card already in this container, so the container keeps its cards together.
      const last = placements.map((item) => item.containerId).lastIndexOf(containerId);
      at = last < 0 ? placements.length : last + 1;
    }
    return { ...arrangement, placements: [...placements.slice(0, at), { cardId, containerId, ...keep }, ...placements.slice(at)] };
  });
}

// ── Episodes per arrangement ──────────────────────────────────────────────────────────────────

/** Episodes an arrangement has of its own (none for the original wall). */
export const ownContainers = (wall: StoryWall, arrangementId: string) => wall.containers.filter((item) => item.arrangementId === arrangementId);
/** The shared episodes: the wall's original episodes, used by every arrangement without its own. */
export const sharedContainers = (wall: StoryWall) => wall.containers.filter((item) => !item.arrangementId);
/** The episodes shown for an arrangement (the current one by default): its own if it has any, otherwise the shared ones. */
export function containersFor(wall: StoryWall, arrangementId = wall.activeArrangementId): StoryWallContainer[] {
  const own = ownContainers(wall, arrangementId);
  return own.length ? own : sharedContainers(wall);
}
/** The writer's Main arrangement: the one marked Main, else the first using the shared episodes, else the first. */
export function mainArrangementId(wall: StoryWall): string {
  if (wall.mainArrangementId && wall.arrangements.some((a) => a.id === wall.mainArrangementId)) return wall.mainArrangementId;
  return (wall.arrangements.find((a) => !ownContainers(wall, a.id).length) ?? wall.arrangements[0]).id;
}
/** The wall as seen from Main, for the stages that read only the locked arrangement (Structure, Pitch Pack, World). */
export const asMain = (wall: StoryWall): StoryWall => { const id = mainArrangementId(wall); return id === wall.activeArrangementId ? wall : { ...wall, activeArrangementId: id }; };

/**
 * Makes an arrangement the writer's Main. When it has episodes of its own (e.g. a polished rough cut), those become the
 * shared episodes; the old shared episodes are kept for the old Main (and copied for any other arrangement that used
 * them), so nothing is lost. The old Main stays as a backup named "<name> (before <date>)" and the new Main takes its name.
 */
export function makeMain(wall: StoryWall, id: string, date = new Date()): StoryWall {
  const target = wall.arrangements.find((a) => a.id === id);
  const oldId = mainArrangementId(wall);
  if (!target || id === oldId) return wall;
  const old = wall.arrangements.find((a) => a.id === oldId)!;
  let containers = wall.containers;
  let arrangements = wall.arrangements;
  if (ownContainers(wall, id).length) {
    const shared = sharedContainers(wall);
    const usingShared = wall.arrangements.filter((a) => a.id !== id && !ownContainers(wall, a.id).length);
    const copies: StoryWallContainer[] = [];
    const remaps = new Map<string, Map<string, string>>();
    usingShared.forEach((a) => {
      // The old Main keeps the original episodes (same ids, so its placements stay valid); others get copies.
      const remap = new Map(shared.map((c) => [c.id, a.id === oldId ? c.id : storyId("ctr")]));
      if (a.id !== oldId) remaps.set(a.id, remap);
      shared.forEach((c) => copies.push({ ...c, id: remap.get(c.id)!, arrangementId: a.id }));
    });
    containers = [
      ...wall.containers.filter((c) => c.arrangementId === id).map(({ arrangementId: _a, ...c }) => c),
      ...wall.containers.filter((c) => c.arrangementId && c.arrangementId !== id),
      ...copies,
    ];
    arrangements = wall.arrangements.map((a) => { const remap = remaps.get(a.id); return remap ? { ...a, placements: a.placements.map((p) => ({ ...p, containerId: remap.get(p.containerId) ?? p.containerId })) } : a; });
  }
  const stamp = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  arrangements = arrangements.map((a) => a.id === oldId ? { ...a, name: `${old.name} (before ${stamp})` } : a.id === id ? { ...a, name: old.name } : a);
  return { ...wall, containers, arrangements, mainArrangementId: id, activeArrangementId: id };
}

/** Kind name for the wall's episodes ("Act" for films laid out in acts). */
export const containerKindName = (wall: StoryWall) => (containersFor(wall)[0]?.kind ?? containerKind(wall.format)) === "act" ? "Act" : "Episode";

/** Adds an episode (or act) to the current arrangement: its own if it already has its own episodes, shared otherwise. */
export function addContainer(wall: StoryWall, name: string, title?: string): StoryWall {
  const own = ownContainers(wall, wall.activeArrangementId).length > 0;
  return { ...wall, containers: [...wall.containers, { id: storyId("ctr"), name: name.trim(), kind: containerKind(wall.format), ...(title?.trim() ? { title: title.trim() } : {}), ...(own ? { arrangementId: wall.activeArrangementId } : {}) }] };
}
export const setContainerTitle = (wall: StoryWall, id: string, title: string): StoryWall => ({ ...wall, containers: wall.containers.map((item) => item.id === id ? { ...item, title: title.trim() || undefined } : item) });
/** "Episode 1 · The Debt", or just the name. */
export const containerLabel = (container: StoryWallContainer) => container.title ? `${container.name} · ${container.title}` : container.name;
/**
 * A new arrangement with episodes of its own (for an AI rough cut, or trying a different episode count), made active.
 * The shared episodes and every other arrangement are untouched.
 */
export function addArrangementWithEpisodes(wall: StoryWall, name: string, episodes: { name: string; title?: string; summary?: string; beats?: { beat: string; text: string }[] }[]): { wall: StoryWall; arrangementId: string; containerIds: string[] } {
  const arrangementId = storyId("arr");
  const kind = containerKind(wall.format);
  const containers = episodes.map((episode) => ({ id: storyId("ctr"), name: episode.name.trim(), kind, arrangementId, ...(episode.title?.trim() ? { title: episode.title.trim() } : {}), ...(episode.summary?.trim() ? { summary: episode.summary.trim() } : {}), ...(episode.beats?.some((b) => b.text.trim()) ? { beats: episode.beats.map((b) => ({ ...b })) } : {}) }));
  return {
    wall: { ...wall, containers: [...wall.containers, ...containers], arrangements: [...wall.arrangements, { id: arrangementId, name: name.trim() || "New arrangement", placements: [] }], activeArrangementId: arrangementId },
    arrangementId, containerIds: containers.map((item) => item.id),
  };
}
export const renameContainer = (wall: StoryWall, id: string, name: string): StoryWall => ({ ...wall, containers: wall.containers.map((item) => item.id === id ? { ...item, name } : item) });
/** Removes an episode or act; its cards become unassigned (nothing is deleted). */
export function removeContainer(wall: StoryWall, id: string): StoryWall {
  const cleared = { ...wall, containers: wall.containers.filter((item) => item.id !== id) };
  return { ...cleared, arrangements: cleared.arrangements.map((item) => ({ ...item, placements: item.placements.filter((p) => p.containerId !== id) })) };
}

/** Cards on a character's own timeline (as owner or participant), in story chronology. */
export function chronologyFor(wall: StoryWall, characterId: string, movement?: string): StoryWallCard[] {
  return wall.cards.filter((card) => !isNote(card) && (card.ownerId === characterId || card.participants.includes(characterId)) && (!movement || card.movement === movement))
    .sort((a, b) => a.chronology - b.chronology);
}

/** Moves a card on a character's timeline: into a movement, before another card (or last). Presentation order is untouched. */
export function moveInChronology(wall: StoryWall, cardId: string, characterId: string, movement: string, beforeCardId: string | null = null): StoryWall {
  const line = chronologyFor(wall, characterId).filter((card) => card.id !== cardId);
  const moving = wall.cards.find((card) => card.id === cardId); if (!moving) return wall;
  const character = wall.characters.find((item) => item.id === characterId);
  const order = character ? character.movements : DEFAULT_MOVEMENTS;
  const rank = (card: StoryWallCard) => Math.max(0, order.indexOf(card.id === cardId ? movement : card.movement));
  // Insert before the given card, or after the last card in the target movement.
  let at = beforeCardId ? line.findIndex((card) => card.id === beforeCardId) : -1;
  if (at < 0) { const after = line.filter((card) => rank(card) <= order.indexOf(movement)).at(-1); at = after ? line.indexOf(after) + 1 : 0; }
  const sequence = [...line.slice(0, at), { ...moving, movement }, ...line.slice(at)];
  // Renumber only this timeline's cards, reusing their existing chronology slots in order.
  const slots = sequence.map((card) => card.chronology).sort((a, b) => a - b);
  const updates = new Map(sequence.map((card, i) => [card.id, { movement: card.id === cardId ? movement : card.movement, chronology: slots[i] }]));
  return { ...wall, cards: wall.cards.map((card) => updates.has(card.id) ? { ...card, ...updates.get(card.id)! } : card) };
}

/**
 * Combines a card with another that's the same encounter. Both source cards are kept: the first becomes
 * the shared scene (listing both sources and all participants); the other is taken off the wall and marked Needs review.
 */
export function combineCards(wall: StoryWall, cardId: string, otherId: string, description: string): StoryWall {
  const card = wall.cards.find((item) => item.id === cardId), other = wall.cards.find((item) => item.id === otherId);
  if (!card || !other || card.id === other.id || isNote(card) || isNote(other)) return wall;
  const sources = [...new Set([...(card.sharedFrom?.length ? card.sharedFrom : [card.id]), ...(other.sharedFrom?.length ? other.sharedFrom : [other.id])])];
  let next = updateCard(wall, card.id, { sharedFrom: sources, participants: [...new Set([...card.participants, ...other.participants, ...(other.ownerId ? [other.ownerId] : [])])], description, shortTitle: card.shortTitle.startsWith("Shared: ") ? card.shortTitle : `Shared: ${card.shortTitle}` });
  next = updateCard(next, other.id, { status: "Needs review" });
  return placeCard(next, other.id, null);
}

// ── Mode B: exact breakdown import ────────────────────────────────────────────────────────────

/** `section` is the all-caps heading the entry sat under in the file ("ONSET & COMPLICATION"), if any. */
export interface ImportEntry { ref: string; text: string; section?: string }

// An entry starts with "1." / "2)" and text, or with a reference ("MARA-03") followed by text or alone on its line.
const ENTRY_START = /^\s*(?:\d+[.)]\s+(.+)|([A-Z][A-Z0-9_]+-\d+)[.:)]?(?:\s+(.*))?)$/u;
// A section heading between entries: short, no lower-case letters, not a scene heading ("ESCALATION & CLIMAX").
const isSectionLine = (line: string) => { const t = line.trim(); return t.length > 2 && t.length <= 60 && /[A-Z]{2}/u.test(t) && !/[a-z]/u.test(t) && !ENTRY_START.test(t) && !headingOf(t); };

/**
 * Finds numbered ("1." / "2)") or referenced ("MARA-03") entries; following lines join the entry. A reference may sit on
 * its own line with the text underneath. An all-caps heading directly before an entry is a section, not part of the
 * previous entry's text. Text before the first entry (a title, an intro) is left out. Entry text is kept exactly.
 */
export function parseEntries(text: string): ImportEntry[] {
  const out: ImportEntry[] = []; let current: ImportEntry | null = null; let section: string | undefined;
  const lines = text.replace(/\r/gu, "").split("\n");
  const nextEntryFollows = (from: number) => { for (let j = from; j < lines.length; j += 1) { if (!lines[j].trim()) continue; return ENTRY_START.test(lines[j]) || isSectionLine(lines[j]); } return false; };
  lines.forEach((line, i) => {
    const match = line.match(ENTRY_START);
    if (match) { if (current) out.push(current); current = { ref: match[2] ?? "", text: match[1] ?? match[3] ?? "", ...(section ? { section } : {}) }; return; }
    if (!line.trim()) return;
    if (isSectionLine(line) && nextEntryFollows(i + 1)) { if (current) { out.push(current); current = null; } section = line.trim(); return; }
    if (current) current.text = current.text ? `${current.text}\n${line}` : line;
  });
  if (current) out.push(current);
  return out.length ? out : text.trim() ? [{ ref: "", text: text.trim() }] : [];
}

/** "COMPLICATION & ESCALATION" → "Complication & Escalation". */
export const sectionName = (section: string) => section.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());

/** The file's sections in order, as movement names. */
export const sectionsOf = (entries: ImportEntry[]) => [...new Set(entries.flatMap((entry) => entry.section ? [sectionName(entry.section)] : []))];

export type SplitMode = "numbered" | "blank-lines" | "paragraphs";
export const SPLIT_LABELS: Record<SplitMode, string> = { numbered: "Numbered entries (1. 2. … or MARA-03)", "blank-lines": "Blocks separated by a blank line", paragraphs: "Every paragraph" };
const REF_START = /^([A-Z][A-Z0-9_]+-\d+)\s+([\s\S]+)$/u;
const withRef = (text: string): ImportEntry => { const match = text.match(REF_START); return match ? { ref: match[1], text: match[2] } : { ref: "", text }; };

/** Splits imported text into entries the way the writer chooses. Text inside each entry is kept exactly. */
export function splitEntries(text: string, mode: SplitMode): ImportEntry[] {
  const clean = text.replace(/\r/gu, "");
  if (mode === "numbered") return parseEntries(clean);
  if (mode === "blank-lines") return clean.split(/\n[ \t]*\n+/u).map((block) => block.replace(/^\n+|\n+$/gu, "")).filter((block) => block.trim()).map(withRef);
  return clean.split("\n").filter((line) => line.trim()).map(withRef);
}

/** The split that finds more than one entry, trying numbered entries first, then blank-line blocks, then paragraphs. */
export function bestSplit(text: string): SplitMode {
  if (parseEntries(text).length > 1) return "numbered";
  if (splitEntries(text, "blank-lines").length > 1) return "blank-lines";
  return "paragraphs";
}

/** A scene heading at the start of an entry ("INT. MORGUE - NIGHT"), used to fill the card's heading. The text is untouched. */
export const headingOf = (text: string) => { const first = text.split("\n")[0].trim(); return /^(?:INT|EXT|INT\.?\/EXT|I\/E|EST)[.\s]/iu.test(first) ? first : undefined; };

/** A card title from the first words of its text, so imported cards can be told apart on the wall. */
const shortTitleOf = (text: string) => { const words = text.trim().split(/\s+/u); return words.length > 7 ? `${words.slice(0, 7).join(" ")}…` : words.join(" ") || "Imported scene"; };

/** Commits import entries as unassigned cards, in one step. References in the file are kept; missing ones are made from the owner. */
export function importEntries(wall: StoryWall, entries: ImportEntry[], ownerId: string, filename: string, importedAt = new Date().toISOString(), options: { sectionsAsMovements?: boolean } = {}): StoryWall {
  let next = wall; const taken: string[] = [];
  const sections = sectionsOf(entries);
  const owner = wall.characters.find((item) => item.id === ownerId);
  if (owner && options.sectionsAsMovements && sections.length) {
    // The file's sections become the character's movements, in file order. A movement their existing cards still use is kept after them.
    const used = owner.movements.filter((movement) => !sections.some((item) => item.toLowerCase() === movement.toLowerCase()) && wall.cards.some((card) => card.ownerId === owner.id && card.movement === movement));
    next = updateCharacter(next, owner.id, { movements: [...sections, ...used] });
  }
  const movements = next.characters.find((item) => item.id === ownerId)?.movements ?? [];
  const movementOf = (entry: ImportEntry) => entry.section ? movements.find((item) => item.toLowerCase() === sectionName(entry.section!).toLowerCase()) : undefined;
  const existing = new Set(wall.cards.map((card) => card.ref));
  for (const entry of entries) {
    // A reference from the file is kept unless another card already uses it.
    const ref = entry.ref && !existing.has(entry.ref) && !taken.includes(entry.ref) ? entry.ref : nextRef(next, ownerId, taken);
    taken.push(ref);
    const heading = headingOf(entry.text);
    next = addCard(next, { ownerId, ref, shortTitle: heading ?? shortTitleOf(entry.text), heading, description: entry.text, movement: movementOf(entry), source: { mode: "B", filename, importedAt } }).wall;
  }
  return next;
}

/**
 * One card per script scene (not omitted, not already on the wall), linked to its scene. The heading is the title; the
 * description is the scene's summary or, without one, its first action line, copied exactly.
 */
export function cardsFromScript(wall: StoryWall, rows: SceneRow[], ownerId = "", firstAction: (row: SceneRow) => string = () => ""): { wall: StoryWall; added: number } {
  const linked = new Set(wall.cards.map((card) => card.source?.sceneId).filter(Boolean));
  let next = wall, added = 0;
  const importedAt = new Date().toISOString();
  for (const row of rows) {
    if (row.omitted || linked.has(row.sceneId)) continue;
    next = addCard(next, { ownerId, shortTitle: row.heading, heading: row.heading, description: row.summary || firstAction(row), source: { mode: "script", sceneId: row.sceneId, importedAt } }).wall;
    added++;
  }
  return { wall: next, added };
}

// ── Generated breakdown ───────────────────────────────────────────────────────────────────────

/** Placed cards in presentation order (container order, then placement order); a shared scene appears once. */
export function presentationOrder(wall: StoryWall, options: { includeNotes?: boolean } = {}): { card: StoryWallCard; container: StoryWallContainer }[] {
  const seen = new Set<string>(); const out: { card: StoryWallCard; container: StoryWallContainer }[] = [];
  for (const container of containersFor(wall)) for (const card of cardsIn(wall, container.id)) {
    if (isNote(card) && !options.includeNotes) continue;
    const key = card.sharedFrom?.length ? [...card.sharedFrom].sort().join("|") : card.id;
    if (seen.has(key)) continue; seen.add(key); out.push({ card, container });
  }
  return out;
}

// ── Scene numbers (EP-01 Sc.01) ───────────────────────────────────────────────────────────────

const two = (n: number) => String(n).padStart(2, "0");
/** "EP-01" for the first episode, "ACT-02" for the second act (counted among containers of the same kind). */
export function containerCode(wall: StoryWall, containerId: string): string {
  const container = wall.containers.find((item) => item.id === containerId);
  const kind = container?.kind ?? "episode";
  // Counted among the episodes of the same set: the arrangement's own, or the shared ones.
  const set = container?.arrangementId ? ownContainers(wall, container.arrangementId) : sharedContainers(wall);
  const n = set.filter((item) => item.kind === kind).findIndex((item) => item.id === containerId) + 1;
  return `${kind === "act" ? "ACT" : "EP"}-${two(Math.max(1, n))}`;
}
export const sceneLabel = (wall: StoryWall, containerId: string, n: number) => `${containerCode(wall, containerId)} Sc.${two(n)}`;
export const sceneOf = (wall: StoryWall, cardId: string) => placementOf(wall, cardId)?.scene;
export const hasScenes = (wall: StoryWall, containerId?: string) => activeArrangement(wall).placements.some((item) => item.scene && (!containerId || item.containerId === containerId));

/** Numbers the scene cards in an episode in their current order (EP-01 Sc.01, Sc.02 …); sticky notes are skipped. Renumbers if already numbered. */
export function numberScenes(wall: StoryWall, containerId: string): StoryWall {
  const scenes = cardsIn(wall, containerId).filter((card) => !isNote(card)).map((card) => card.id);
  return withArrangement(wall, (arrangement) => ({ ...arrangement, placements: arrangement.placements.map((item) => {
    const at = item.containerId === containerId ? scenes.indexOf(item.cardId) : -1;
    return at < 0 ? item : { ...item, scene: sceneLabel(wall, containerId, at + 1) };
  }) }));
}

/** Sets or (with an empty value) clears one card's scene number. Only cards placed in an episode or act can have one. */
export function setScene(wall: StoryWall, cardId: string, scene: string | undefined): StoryWall {
  const value = scene?.trim();
  return withArrangement(wall, (arrangement) => ({ ...arrangement, placements: arrangement.placements.map((item) => {
    if (item.cardId !== cardId) return item;
    const { scene: _old, ...rest } = item;
    return value ? { ...rest, scene: value } : rest;
  }) }));
}

/** Clears every scene number in an episode; the character references show again. */
export function clearScenes(wall: StoryWall, containerId: string): StoryWall {
  return withArrangement(wall, (arrangement) => ({ ...arrangement, placements: arrangement.placements.map((item) => {
    if (item.containerId !== containerId || !item.scene) return item;
    const { scene: _old, ...rest } = item; return rest;
  }) }));
}

/** The story breakdown as Markdown, in presentation order. Editorial notes are left out. */
export function breakdownMarkdown(title: string, wall: StoryWall, options: { includeRefs?: boolean; includeNotes?: boolean } = {}): string {
  const lines = [`# ${title}`, ""];
  if (wall.logline) lines.push(`*${wall.logline}*`, "");
  let current = "", n = 0;
  for (const { card, container } of presentationOrder(wall, options)) {
    if (container.id !== current) { current = container.id; lines.push(`## ${container.name}`, ""); }
    if (isNote(card)) { lines.push(`> **Note:** ${card.description.trim().split("\n").join("\n> ")}`, ""); continue; }
    n++;
    const heading = card.heading && card.heading !== card.shortTitle ? ` — ${card.heading}` : "";
    const scene = sceneOf(wall, card.id);
    lines.push(`${n}. ${scene ? `${scene} · ` : ""}**${card.shortTitle || card.ref}**${options.includeRefs ? ` (${card.ref})` : ""}${heading}`, "", card.description.trim() ? card.description.trim().split("\n").map((line) => `   ${line}`).join("\n") : "   *(no description)*", "");
  }
  if (!n && !lines.some((line) => line.startsWith("> **Note"))) lines.push("*No cards are placed in an episode or act yet.*", "");
  return lines.join("\n");
}

// ── Sticky notes ──────────────────────────────────────────────────────────────────────────────

/**
 * Adds a plain sticky note. With a container it's placed there: before or after a given card, or at the end.
 * Without one it goes to Unassigned.
 */
export function addNote(wall: StoryWall, text = "", place: { containerId?: string | null; before?: string; after?: string } = {}, colour = NOTE_COLOURS[0]): { wall: StoryWall; card: StoryWallCard } {
  const card: StoryWallCard = { id: storyId("note"), kind: "note", colour, ref: "", shortTitle: "", description: text, ownerId: "", participants: [], movement: "", chronology: 0, status: "Draft", source: { mode: "manual" } };
  let next: StoryWall = { ...wall, cards: [...wall.cards, card] };
  const containerId = place.containerId ?? (place.before ? placementOf(wall, place.before)?.containerId : place.after ? placementOf(wall, place.after)?.containerId : null) ?? null;
  if (containerId) {
    let before: string | null = place.before ?? null;
    if (!before && place.after) { const list = cardsIn(wall, containerId); const at = list.findIndex((item) => item.id === place.after); before = at >= 0 ? list[at + 1]?.id ?? null : null; }
    next = placeCard(next, card.id, containerId, before);
  }
  return { wall: next, card };
}

// ── Beats from the old Beat Board ─────────────────────────────────────────────────────────────

/** Brings Beat Board beats onto the wall as sticky notes (once each; the beats themselves are left as they were). */
export function notesFromBeats(wall: StoryWall, beats: Beat[]): { wall: StoryWall; added: number } {
  const done = new Set(wall.cards.map((card) => card.source?.beatId).filter(Boolean));
  let next = wall, added = 0;
  for (const beat of beats) {
    if (done.has(beat.id)) continue;
    const text = [beat.title, beat.body].filter((part) => part?.trim()).join("\n");
    const made = addNote(next, text, {}, beat.colour || NOTE_COLOURS[0]);
    next = { ...made.wall, cards: made.wall.cards.map((card) => card.id === made.card.id ? { ...card, shortTitle: beat.title, source: { mode: "beat", beatId: beat.id, sceneIds: beat.sceneIds } } : card) };
    added++;
  }
  return { wall: next, added };
}

/** A sticky note as the text Send to Script uses: first line as the summary, the rest (if any) as the action. */
export function noteAsBeat(card: StoryWallCard): Beat {
  const [first = "", ...rest] = card.description.split("\n");
  const body = rest.join("\n").trim();
  return { id: card.id, title: first.trim() || card.shortTitle || "Note", body: body || undefined, colour: card.colour, x: 0, y: 0, sceneIds: card.source?.sceneIds };
}

// ── Arrangements ──────────────────────────────────────────────────────────────────────────────

/** A new arrangement, empty or copied from the current one, which becomes the active one. */
export function addArrangement(wall: StoryWall, name: string, copyCurrent: boolean): StoryWall {
  const current = activeArrangement(wall);
  const own = ownContainers(wall, current.id);
  const arrangement: StoryWallArrangement = { id: storyId("arr"), name: name.trim() || "New arrangement", placements: copyCurrent ? current.placements.map((item) => ({ ...item })) : [] };
  if (!own.length) return { ...wall, arrangements: [...wall.arrangements, arrangement], activeArrangementId: arrangement.id };
  // An arrangement with its own episodes is copied with copies of those episodes, so the two can change independently.
  const remap = new Map(own.map((item) => [item.id, storyId("ctr")]));
  const copies = own.map((item) => ({ ...item, id: remap.get(item.id)!, arrangementId: arrangement.id }));
  const placements = arrangement.placements.map((item) => ({ ...item, containerId: remap.get(item.containerId) ?? item.containerId }));
  return { ...wall, containers: [...wall.containers, ...copies], arrangements: [...wall.arrangements, { ...arrangement, placements }], activeArrangementId: arrangement.id };
}
/**
 * Sends every card and sticky note in one episode (or act) back to Unassigned, in the current arrangement only. The episode
 * stays, empty; the cards' scene numbers go with their placements, so the story references show again. Cards, text and
 * character timelines are untouched.
 */
/**
 * Two placed cards trade places: each takes the other's episode and position. Within one episode, scene numbers stay with
 * their cards (as with any reorder, until Renumber); a card moving to a different episode loses its number, as when moved by
 * hand. Does nothing unless both cards are in episodes.
 */
export function swapCards(wall: StoryWall, a: string, b: string): StoryWall {
  if (a === b) return wall;
  return withArrangement(wall, (arrangement) => {
    const ia = arrangement.placements.findIndex((item) => item.cardId === a), ib = arrangement.placements.findIndex((item) => item.cardId === b);
    if (ia < 0 || ib < 0) return arrangement;
    const pa = arrangement.placements[ia], pb = arrangement.placements[ib];
    const moved = (from: typeof pa, to: typeof pa) => {
      const { scene, ...rest } = from;
      return from.containerId === to.containerId && scene ? { ...rest, containerId: to.containerId, scene } : { ...rest, containerId: to.containerId };
    };
    const placements = [...arrangement.placements];
    placements[ia] = moved(pb, pa); placements[ib] = moved(pa, pb);
    return { ...arrangement, placements };
  });
}

export function resetContainer(wall: StoryWall, containerId: string): StoryWall {
  return withArrangement(wall, (arrangement) => ({ ...arrangement, placements: arrangement.placements.filter((item) => item.containerId !== containerId) }));
}
/**
 * Sends every card in every episode back to Unassigned, in the current arrangement. With keepCopy, a copy of the arrangement
 * as it was is saved first (named "<name> (before reset)") and the reset arrangement stays the one in use.
 */
export function resetAll(wall: StoryWall, options: { keepCopy?: boolean; copyName?: string } = {}): StoryWall {
  const current = activeArrangement(wall);
  let next = wall;
  if (options.keepCopy) next = switchArrangement(addArrangement(wall, options.copyName ?? `${current.name} (before reset)`, true), current.id);
  return withArrangement(next, (arrangement) => ({ ...arrangement, placements: [] }));
}
/** How many cards and notes sit in episodes (current arrangement), and in how many episodes. */
export function placedCounts(wall: StoryWall): { cards: number; notes: number; containers: number } {
  const placements = activeArrangement(wall).placements;
  const notes = placements.filter((item) => wall.cards.find((card) => card.id === item.cardId)?.kind === "note").length;
  return { cards: placements.length - notes, notes, containers: new Set(placements.map((item) => item.containerId)).size };
}

export const switchArrangement = (wall: StoryWall, id: string): StoryWall => wall.arrangements.some((item) => item.id === id) ? { ...wall, activeArrangementId: id } : wall;
export const renameArrangement = (wall: StoryWall, id: string, name: string): StoryWall => ({ ...wall, arrangements: wall.arrangements.map((item) => item.id === id ? { ...item, name: name.trim() || item.name } : item) });
/** Deletes an arrangement (never the last one). Cards are untouched. */
export function deleteArrangement(wall: StoryWall, id: string): StoryWall {
  if (wall.arrangements.length < 2) return wall;
  const arrangements = wall.arrangements.filter((item) => item.id !== id);
  // Its own episodes go with it; shared episodes stay.
  return { ...wall, arrangements, containers: wall.containers.filter((item) => item.arrangementId !== id), activeArrangementId: wall.activeArrangementId === id ? arrangements[0].id : wall.activeArrangementId };
}
/** Where every scene card sits in two arrangements, for comparing them. */
export function compareArrangements(wall: StoryWall, leftId: string, rightId: string) {
  const at = (id: string) => { const arrangement = wall.arrangements.find((item) => item.id === id); const map = new Map<string, { containerId: string; index: number }>();
    arrangement?.placements.forEach((p, index) => map.set(p.cardId, { containerId: p.containerId, index })); return map; };
  const left = at(leftId), right = at(rightId);
  const view = (id: string) => containersFor(wall, id).map((container) => ({ container, cards: (wall.arrangements.find((item) => item.id === id)?.placements ?? []).filter((p) => p.containerId === container.id)
    .flatMap((p) => wall.cards.find((card) => card.id === p.cardId) ?? []).filter((card) => !isNote(card)) }));
  // Episodes are compared by position (EP-01, EP-02…), since two arrangements may have different episode sets.
  const code = (place?: { containerId: string }) => place ? containerCode(wall, place.containerId) : "";
  const moved = new Set(wall.cards.filter((card) => !isNote(card) && code(left.get(card.id)) !== code(right.get(card.id))).map((card) => card.id));
  return { left: view(leftId), right: view(rightId), moved };
}

// ── Backup and validation ─────────────────────────────────────────────────────────────────────

/** Checks a wall read from a file or an older project before it is used. Throws with a readable reason. */
export function validateWall(value: unknown): StoryWall {
  const wall = value as StoryWall;
  if (!wall || typeof wall !== "object" || wall.schemaVersion !== 1) throw new Error("This isn't a Story Wall backup Olukotan can read (unknown version).");
  if (!Array.isArray(wall.cards) || !Array.isArray(wall.characters) || !Array.isArray(wall.containers) || !Array.isArray(wall.arrangements) || !wall.arrangements.length) throw new Error("This Story Wall backup is missing its cards, characters, episodes or arrangement.");
  const ids = new Set(wall.cards.map((card) => card.id));
  if (ids.size !== wall.cards.length) throw new Error("This Story Wall backup has two cards with the same id.");
  // Episodes of an arrangement that no longer exists (e.g. deleted in an older version) are dropped: nothing can show them.
  const arrangementIds = new Set(wall.arrangements.map((item) => item.id));
  const containers = wall.containers.filter((item) => !item.arrangementId || arrangementIds.has(item.arrangementId));
  const checked = containers.length === wall.containers.length ? wall : { ...wall, containers };
  if (!wall.arrangements.some((item) => item.id === wall.activeArrangementId)) return { ...checked, activeArrangementId: wall.arrangements[0].id };
  return checked;
}

/** Reads a backup made by the standalone Story Wall prototype (placement stored on each card) into the integrated model. */
export function fromPrototype(value: Record<string, unknown>): StoryWall {
  const raw = value as { schemaVersion?: number; format?: string; runtimeTarget?: string; logline?: string; characters?: StoryWallCharacter[]; containers?: { id: string; name: string; kind?: string }[]; cards?: (StoryWallCard & { containerId?: string | null; position?: number })[]; arrangementName?: string };
  if (raw.schemaVersion !== 1 || !Array.isArray(raw.cards) || !Array.isArray(raw.characters)) throw new Error("This isn't a Story Wall backup Olukotan can read.");
  const containers = (raw.containers ?? []).map((item) => ({ id: String(item.id), name: item.name, kind: (item.kind === "act" ? "act" : "episode") as StoryWallContainer["kind"] }));
  const placements = [...raw.cards].filter((card) => card.containerId && containers.some((item) => item.id === card.containerId)).sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .sort((a, b) => containers.findIndex((c) => c.id === a.containerId) - containers.findIndex((c) => c.id === b.containerId)).map((card) => ({ cardId: String(card.id), containerId: String(card.containerId) }));
  const arrangement = { id: storyId("arr"), name: raw.arrangementName || "Main arrangement", placements };
  return {
    schemaVersion: 1, format: raw.format ?? "Series", runtimeTarget: raw.runtimeTarget, logline: raw.logline, containers,
    characters: raw.characters.map((item) => ({ ...item, id: String(item.id), movements: item.movements?.length ? item.movements : [...DEFAULT_MOVEMENTS] })),
    cards: raw.cards.map(({ containerId: _c, position: _p, ...card }) => ({ ...card, id: String(card.id), participants: (card.participants ?? []).map(String), status: STATUSES.includes(card.status) ? card.status : "Draft", source: card.source ? { ...card.source, mode: "B" as const } : { mode: "manual" as const } })),
    arrangements: [arrangement], activeArrangementId: arrangement.id,
  };
}

// ── Demo (never saved into a project) ─────────────────────────────────────────────────────────

/** A clearly fictional demo wall for exploring the workflow. The view keeps it in memory only. */
export function demoWall(): StoryWall {
  let wall = createWall({ format: "Series", count: 3, runtimeTarget: "45–55 min", logline: "A family navigates a changing city while holding onto one another." });
  const mara = addCharacter(wall, { name: "Mara", hierarchy: "Protagonist" }); wall = mara.wall;
  const jonah = addCharacter(wall, { name: "Jonah", hierarchy: "Main" }); wall = jonah.wall;
  const nia = addCharacter(wall, { name: "Nia", hierarchy: "Supporting" }); wall = nia.wall;
  const [e1, e2] = wall.containers;
  const cards: [StoryWallCharacter, string, string, string, string | null][] = [
    [mara.character, "The unopened letter", "Mara finds a letter tucked beneath the loose floorboard and recognises the handwriting before she reads it.", DEFAULT_MOVEMENTS[0], null],
    [jonah.character, "A light left on", "Jonah leaves the porch light burning through the night, hoping someone will find their way home.", DEFAULT_MOVEMENTS[0], null],
    [mara.character, "The new arrangement", "Mara asks Jonah to take the early shift. He hears the request as an accusation and walks out.", DEFAULT_MOVEMENTS[1], e1.id],
    [nia.character, "At the market", "Nia brings news from the market, but stops short of saying who sent her.", DEFAULT_MOVEMENTS[0], e1.id],
    [mara.character, "A name spoken aloud", "Mara finally says the name she has been avoiding. Jonah understands what the letter means.", DEFAULT_MOVEMENTS[2], e2.id],
  ];
  for (const [owner, shortTitle, description, movement, container] of cards) {
    const made = addCard(wall, { ownerId: owner.id, shortTitle, description, movement }); wall = made.wall;
    if (container) wall = placeCard(wall, made.card.id, container);
  }
  return wall;
}

// ── Undo / redo ───────────────────────────────────────────────────────────────────────────────

export interface WallHistory { past: StoryWall[]; future: StoryWall[] }
export const HISTORY_LIMIT = 40;
/** Records the wall before a change. */
export const pushHistory = (history: WallHistory, before: StoryWall): WallHistory => ({ past: [...history.past, before].slice(-HISTORY_LIMIT), future: [] });
export function undoWall(history: WallHistory, current: StoryWall): { history: WallHistory; wall: StoryWall } | null {
  const previous = history.past.at(-1); if (!previous) return null;
  return { history: { past: history.past.slice(0, -1), future: [...history.future, current] }, wall: previous };
}
export function redoWall(history: WallHistory, current: StoryWall): { history: WallHistory; wall: StoryWall } | null {
  const next = history.future.at(-1); if (!next) return null;
  return { history: { past: [...history.past, current], future: history.future.slice(0, -1) }, wall: next };
}

/**
 * Links cards to a character (sets the owner), so they appear in that character's story. The cards keep their reference
 * and their place on the wall. They join the end of the character's chronology in reference order (JOCHEBED-01, -02…),
 * keeping a movement the character has, otherwise taking the character's first movement.
 */
export function linkCardsToCharacter(wall: StoryWall, ids: string[], characterId: string): StoryWall {
  const character = wall.characters.find((item) => item.id === characterId); if (!character) return wall;
  const chosen = new Set(ids);
  const moving = wall.cards.filter((card) => chosen.has(card.id) && !isNote(card) && card.ownerId !== characterId)
    .sort((a, b) => a.ref.localeCompare(b.ref, "en", { numeric: true }));
  if (!moving.length) return wall;
  let next = Math.max(0, ...wall.cards.map((card) => card.chronology)) + 1;
  const updates = new Map(moving.map((card) => [card.id, {
    ownerId: characterId, participants: card.participants.filter((id) => id !== characterId),
    movement: character.movements.includes(card.movement) ? card.movement : character.movements[0] ?? card.movement, chronology: next++,
  }]));
  return { ...wall, cards: wall.cards.map((card) => updates.has(card.id) ? { ...card, ...updates.get(card.id)! } : card) };
}

/** Cards with no character whose reference uses this character's prefix (JOCHEBED-01 for JOCHEBED). */
export function unlinkedCardsFor(wall: StoryWall, characterId: string): StoryWallCard[] {
  const character = wall.characters.find((item) => item.id === characterId); if (!character?.prefix) return [];
  const prefix = `${character.prefix.toUpperCase()}-`;
  return wall.cards.filter((card) => !isNote(card) && !card.ownerId && card.ref.toUpperCase().startsWith(prefix));
}
