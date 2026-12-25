import type { ProjectData, StoryWall, StoryWallCard } from "../types";
import { plainText } from "./story-idea";
import { addArrangementWithEpisodes, addCard, addNote, isNote, NOTE_COLOURS, placeCard, updateCard } from "./story-wall";

/**
 * Assemble rough cut: the AI reads the character breakdowns (and the writer's own story material), finds shared events,
 * flags contradictions with a suggested fix, marks gaps, and lays the cards out into N episodes as a first draft. Nothing
 * changes until the writer creates it, and then only as a new arrangement with its own episodes: Main is never touched.
 * The AI never writes scenes; card text changes only for a fix the writer taps, and the original is kept on the card.
 */

export type RoughCutSource = "idea" | "structure" | "world" | "profolio";
export const SOURCE_LABELS: Record<RoughCutSource, string> = { idea: "Story Idea", structure: "Structure", world: "World", profolio: "Profolio (Character Bible)" };

export interface RoughCutOptions {
  episodes: number;
  /** Target scenes per episode, or null when switched off. */
  scenesPerEpisode: number | null;
  allowFlashbacks: boolean;
  characterIds: string[];
  sources: RoughCutSource[];
  document?: { name: string; text: string };
}

export interface RoughCutShared { cards: string[]; why: string }
export interface RoughCutContradiction { cards: string[]; problem: string; fix?: { card: string; text: string } }
export interface RoughCutGap { episode: number; after: string | null; note: string }
export interface RoughCutEpisode { title: string; summary: string; cards: string[] }
export interface RoughCutPlan {
  shared: RoughCutShared[]; contradictions: RoughCutContradiction[]; gaps: RoughCutGap[]; episodes: RoughCutEpisode[];
  /** Cards of the chosen characters that the AI left out; they stay in Unassigned. */
  unplaced: string[];
  /** How many cards were moved back into their character's story order (flashbacks off). */
  reordered: number;
}

/** Scene cards of the chosen characters (owned by them), in each character's story order. */
export function roughCutCards(wall: StoryWall, characterIds: string[]): StoryWallCard[] {
  const chosen = new Set(characterIds);
  const order = new Map(characterIds.map((id, i) => [id, i]));
  return wall.cards.filter((card) => !isNote(card) && !card.sharedFrom?.length && chosen.has(card.ownerId))
    .sort((a, b) => (order.get(a.ownerId)! - order.get(b.ownerId)!) || a.chronology - b.chronology);
}

/** Short ids (c1, c2…) for the request, so the reply is small and every id can be checked. */
export function shortIds(cards: StoryWallCard[]): { toShort: Map<string, string>; toId: Map<string, string> } {
  const toShort = new Map<string, string>(), toId = new Map<string, string>();
  cards.forEach((card, i) => { toShort.set(card.id, `c${i + 1}`); toId.set(`c${i + 1}`, card.id); });
  return { toShort, toId };
}

const clean = (text: string) => plainText(text).replace(/\s+/gu, " ").trim();
const line = (label: string, value?: string) => value?.trim() ? `${label}: ${clean(value)}` : "";

/** The writer's own story material from the stages they ticked. Empty fields are left out. */
export function storyMaterial(data: Partial<ProjectData>, sources: RoughCutSource[], characterNames: string[]): string {
  const parts: string[] = [];
  if (sources.includes("idea") && data.idea) {
    const idea = data.idea;
    const text = [line("Working title", idea.workingTitle), line("Logline", idea.logline), line("Genre", idea.genre), line("Setting", idea.setting), line("Themes", idea.themes), line("Synopsis", idea.synopsis), line("Notes", idea.dump)].filter(Boolean);
    if (text.length) parts.push(`STORY IDEA\n${text.join("\n")}`);
  }
  if (sources.includes("structure") && data.structure) {
    const s = data.structure;
    const outline = s.mode === "series" ? s.season : s.film;
    const beats = outline.beats.filter((beat) => beat.text.trim()).map((beat) => `- ${beat.title}: ${clean(beat.text)}`);
    const episodes = s.mode === "series" ? s.episodes.map((episode) => {
      const text = episode.outline.beats.filter((beat) => beat.text.trim()).map((beat) => clean(beat.text)).join(" ");
      return text ? `- ${episode.label}: ${text}` : "";
    }).filter(Boolean) : [];
    if (beats.length || episodes.length) parts.push(`STRUCTURE (${s.mode === "series" ? "series" : "film"}, ${outline.templateName})\n${[...beats, ...(episodes.length ? ["Episode plans:", ...episodes] : [])].join("\n")}`);
  }
  if (sources.includes("world") && data.world) {
    const w = data.world;
    const text = [
      ...w.locations.filter((item) => item.name.trim()).map((item) => `- Place: ${item.name}${item.description.trim() ? ` — ${clean(item.description)}` : ""}`),
      ...w.rules.filter((item) => item.rule.trim()).map((item) => `- Rule: ${clean(item.rule)}${item.broken.trim() ? ` (if broken: ${clean(item.broken)})` : ""}`),
      line("History", w.history),
      ...w.timeline.filter((item) => item.what.trim()).map((item) => `- ${item.when.trim() || "Then"}: ${clean(item.what)}`),
    ].filter(Boolean);
    if (text.length) parts.push(`WORLD\n${text.join("\n")}`);
  }
  if (sources.includes("profolio") && data.profolio) {
    const wanted = new Set(characterNames.map((name) => name.trim().toUpperCase()));
    const people = data.profolio.characters.filter((item) => item.name.trim() && (wanted.has(item.name.trim().toUpperCase()) || item.importance === "Main"));
    const text = people.map((item) => [`- ${item.name}${item.role ? ` (${item.role})` : ""}`, line("goal", item.goal), line("obstacle", item.obstacle), line("need", item.need), line("flaw", item.flaw),
      line("secrets", item.secrets), line("arc", [item.arcStart, item.arcEnd].filter((v) => v.trim()).join(" → ")), line("history", item.history)].filter(Boolean).join("; "));
    if (text.length) parts.push(`CHARACTERS (PROFOLIO)\n${text.join("\n")}`);
  }
  return parts.join("\n\n");
}

export function roughCutSystem(options: RoughCutOptions): string {
  return [
    "You are a story editor helping a screenwriter assemble a first rough cut of a series from character breakdowns.",
    "Each character's story is told separately as numbered scene cards (in that character's own story order). Your job:",
    "1. SHARED: find cards from different characters that are the same event or encounter seen from two sides.",
    "2. CONTRADICTIONS: find facts that disagree between cards (who, when, where, what happened, who knows what). For each, suggest the smallest fix to ONE card, as its full corrected text keeping the writer's words and voice. Only change what the contradiction needs.",
    "3. GAPS: find places where the story jumps (a needed scene, setup or payoff is missing). Describe what is missing in one sentence; do not write the scene.",
    `4. EPISODES: arrange the cards into exactly ${options.episodes} episodes${options.scenesPerEpisode ? `, about ${options.scenesPerEpisode} cards each` : ""}. Interleave the characters' stories so each episode plays as one episode with rising tension and a strong ending. Give each episode a short working title (2-5 words) and a one-sentence summary.`,
    options.allowFlashbacks
      ? "Flashbacks are allowed: you may place a card earlier or later than its story order when it plays better, but do this sparingly."
      : "Keep every character's cards in their story order (c-numbers for the same character must stay in ascending order). No flashbacks.",
    "Use each card at most once. For a shared event, list both cards next to each other in the same episode. Leave out cards only if they truly don't belong.",
    "Never invent new scene cards. Use only the c-ids given.",
    'Reply with JSON only, no other text, in this shape: {"shared":[{"cards":["c1","c9"],"why":"..."}],"contradictions":[{"cards":["c3","c12"],"problem":"...","fix":{"card":"c12","text":"..."}}],"gaps":[{"episode":2,"after":"c5","note":"..."}],"episodes":[{"title":"...","summary":"...","cards":["c1","c9","c2"]}]}',
    'For a gap at the start of an episode use "after":null. Keep "why", "problem" and "note" to one sentence.',
  ].join("\n");
}

export function roughCutRequest(wall: StoryWall, options: RoughCutOptions, material: string): string {
  const cards = roughCutCards(wall, options.characterIds);
  const { toShort } = shortIds(cards);
  const name = (id: string) => wall.characters.find((item) => item.id === id)?.name ?? "";
  const blocks = options.characterIds.map((characterId) => {
    const own = cards.filter((card) => card.ownerId === characterId);
    if (!own.length) return "";
    return `CHARACTER: ${name(characterId)}\n${own.map((card) => {
      const others = card.participants.filter((id) => id !== characterId).map(name).filter(Boolean);
      const text = clean(card.description) || clean(card.shortTitle);
      return `${toShort.get(card.id)} [${card.ref}${card.movement ? `, ${card.movement}` : ""}]${others.length ? ` (with ${others.join(", ")})` : ""}: ${card.shortTitle && clean(card.description) ? `${clean(card.shortTitle)}. ` : ""}${text}`;
    }).join("\n")}`;
  }).filter(Boolean);
  return [
    `Series format: ${wall.format || "Series"}${wall.runtimeTarget ? `, ${wall.runtimeTarget}` : ""}${wall.logline ? `\nLogline: ${clean(wall.logline)}` : ""}`,
    material ? `THE WRITER'S STORY MATERIAL\n${material}` : "",
    options.document?.text.trim() ? `STORY DOCUMENT (${options.document.name})\n${options.document.text.trim()}` : "",
    `SCENE CARDS\n${blocks.join("\n\n")}`,
  ].filter(Boolean).join("\n\n");
}

export const estimateTokens = (text: string) => Math.ceil(text.length / 3.6);

function jsonIn(reply: string): unknown {
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/u)?.[1] ?? reply;
  const start = fenced.indexOf("{"), end = fenced.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The AI's reply wasn't in the expected format. Try again.");
  try { return JSON.parse(fenced.slice(start, end + 1)); } catch { throw new Error("The AI's reply wasn't in the expected format. Try again."); }
}
const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const list = (value: unknown) => Array.isArray(value) ? value : [];

/**
 * Reads the AI's reply into a plan that only uses real cards: unknown ids are dropped, each card is used once, the
 * episode count is exactly what the writer asked for, and (flashbacks off) every character's cards keep story order.
 */
export function parseRoughCut(reply: string, wall: StoryWall, options: RoughCutOptions): RoughCutPlan {
  const raw = jsonIn(reply) as Record<string, unknown>;
  const cards = roughCutCards(wall, options.characterIds);
  const { toId } = shortIds(cards);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const id = (value: unknown) => toId.get(str(value).toLowerCase()) ?? null;

  // Episodes: exactly N; extra episodes' cards go to the last one; a card is used once.
  const used = new Set<string>();
  const episodes: RoughCutEpisode[] = Array.from({ length: options.episodes }, () => ({ title: "", summary: "", cards: [] as string[] }));
  list(raw.episodes).forEach((value, i) => {
    const item = value as Record<string, unknown>;
    const target = episodes[Math.min(i, options.episodes - 1)];
    if (i < options.episodes) { target.title = str(item.title).slice(0, 80); target.summary = str(item.summary).slice(0, 300); }
    for (const card of list(item.cards)) { const cardId = id(card); if (cardId && !used.has(cardId)) { used.add(cardId); target.cards.push(cardId); } }
  });

  let reordered = 0;
  if (!options.allowFlashbacks) {
    // Each character's cards keep the slots they were given, but fill them in story order.
    const slots: { episode: number; index: number }[] = [];
    episodes.forEach((episode, e) => episode.cards.forEach((_, index) => slots.push({ episode: e, index })));
    for (const characterId of options.characterIds) {
      const mine = slots.filter((slot) => byId.get(episodes[slot.episode].cards[slot.index])?.ownerId === characterId);
      const ids = mine.map((slot) => episodes[slot.episode].cards[slot.index]);
      const sorted = [...ids].sort((a, b) => byId.get(a)!.chronology - byId.get(b)!.chronology);
      sorted.forEach((cardId, k) => { if (ids[k] !== cardId) reordered++; });
      mine.forEach((slot, k) => { episodes[slot.episode].cards[slot.index] = sorted[k]; });
    }
  }

  const shared: RoughCutShared[] = [];
  const inShared = new Set<string>();
  for (const value of list(raw.shared)) {
    const item = value as Record<string, unknown>;
    const ids = [...new Set(list(item.cards).map(id).filter((v): v is string => Boolean(v)))].filter((cardId) => !inShared.has(cardId));
    // A shared event joins different characters' cards.
    if (ids.length < 2 || new Set(ids.map((cardId) => byId.get(cardId)!.ownerId)).size < 2) continue;
    ids.forEach((cardId) => inShared.add(cardId));
    shared.push({ cards: ids, why: str(item.why).slice(0, 300) });
  }

  const contradictions: RoughCutContradiction[] = [];
  for (const value of list(raw.contradictions)) {
    const item = value as Record<string, unknown>;
    const ids = [...new Set(list(item.cards).map(id).filter((v): v is string => Boolean(v)))];
    const problem = str(item.problem);
    if (!ids.length || !problem) continue;
    const fixRaw = (item.fix ?? {}) as Record<string, unknown>;
    const fixCard = id(fixRaw.card), fixText = str(fixRaw.text);
    const fix = fixCard && fixText && fixText !== clean(byId.get(fixCard)!.description) ? { card: fixCard, text: fixText } : undefined;
    contradictions.push({ cards: ids, problem: problem.slice(0, 400), fix });
  }

  const gaps: RoughCutGap[] = [];
  for (const value of list(raw.gaps)) {
    const item = value as Record<string, unknown>;
    const note = str(item.note);
    const episode = Math.round(Number(item.episode));
    if (!note || !(episode >= 1 && episode <= options.episodes)) continue;
    const after = id(item.after);
    gaps.push({ episode, after: after && episodes[episode - 1].cards.includes(after) ? after : null, note: note.slice(0, 300) });
  }

  const unplaced = cards.map((card) => card.id).filter((cardId) => !used.has(cardId));
  return { shared, contradictions, gaps, episodes, unplaced, reordered };
}

export interface RoughCutChoices {
  /** Indexes of shared events to combine. */
  shared: Set<number>;
  /** Indexes of contradictions whose fix to apply. */
  fixes: Set<number>;
  /** Indexes of gaps to add as GAP sticky notes. */
  gaps: Set<number>;
}

/**
 * Makes the rough cut: a new arrangement (made active) with its own episodes, titles and summaries. Ticked shared events
 * become one new shared card (both originals are kept, untouched); tapped fixes change the card's text and keep the
 * original on the card; ticked gaps become GAP sticky notes. Main and every other arrangement are untouched.
 */
export function createRoughCut(wall: StoryWall, plan: RoughCutPlan, choices: RoughCutChoices, name: string, kindName = "Episode"): StoryWall {
  let next = wall;
  plan.contradictions.forEach((item, i) => {
    if (!choices.fixes.has(i) || !item.fix) return;
    const card = next.cards.find((c) => c.id === item.fix!.card);
    if (!card) return;
    next = updateCard(next, card.id, { description: item.fix.text, aiEdit: { original: card.aiEdit?.original ?? card.description, reason: item.problem } });
  });

  const made = addArrangementWithEpisodes(next, name, plan.episodes.map((episode, i) => ({ name: `${kindName} ${i + 1}`, title: episode.title, summary: episode.summary })));
  next = made.wall;

  // Shared events: the first card's place in the cut becomes the shared card; the others leave the cut.
  const replace = new Map<string, string>(), drop = new Set<string>();
  plan.shared.forEach((item, i) => {
    if (!choices.shared.has(i)) return;
    const sources = item.cards.map((cardId) => next.cards.find((c) => c.id === cardId)).filter((c): c is StoryWallCard => Boolean(c));
    if (sources.length < 2) return;
    const [first] = sources;
    const added = addCard(next, {
      ownerId: first.ownerId, shortTitle: `Shared: ${first.shortTitle}`, movement: first.movement, chronology: first.chronology,
      participants: [...new Set(sources.flatMap((c) => [c.ownerId, ...c.participants]).filter(Boolean))],
      description: sources.map((c) => `${c.ref}: ${c.description.trim() || c.shortTitle}`).join("\n\n"),
      sharedFrom: sources.map((c) => c.id), status: "Needs review", source: { mode: "manual", ai: true },
    });
    next = added.wall;
    const placedFirst = plan.episodes.some((episode) => episode.cards.includes(first.id)) ? first.id : sources.find((c) => plan.episodes.some((e) => e.cards.includes(c.id)))?.id;
    if (placedFirst) replace.set(placedFirst, added.card.id);
    sources.forEach((c) => { if (c.id !== placedFirst) drop.add(c.id); });
  });

  plan.episodes.forEach((episode, e) => {
    const containerId = made.containerIds[e];
    for (const cardId of episode.cards) {
      if (drop.has(cardId)) continue;
      next = placeCard(next, replace.get(cardId) ?? cardId, containerId);
    }
  });
  plan.gaps.forEach((gap, i) => {
    if (!choices.gaps.has(i)) return;
    const containerId = made.containerIds[gap.episode - 1];
    const after = gap.after ? replace.get(gap.after) ?? (drop.has(gap.after) ? null : gap.after) : null;
    const first = next.arrangements.find((a) => a.id === made.arrangementId)!.placements.find((p) => p.containerId === containerId)?.cardId;
    next = addNote(next, `GAP: ${gap.note}`, after ? { after } : first ? { before: first } : { containerId }, NOTE_COLOURS[1]).wall;
  });
  return next;
}

/** Puts back the card's text from before an AI fix. */
export function restoreOriginal(wall: StoryWall, cardId: string): StoryWall {
  const card = wall.cards.find((item) => item.id === cardId);
  if (!card?.aiEdit) return wall;
  return updateCard(wall, cardId, { description: card.aiEdit.original, aiEdit: undefined });
}
