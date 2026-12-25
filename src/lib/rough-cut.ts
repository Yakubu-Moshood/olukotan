import type { ProjectData, StoryWall, StoryWallCard } from "../types";
import { plainText } from "./story-idea";
import { addArrangementWithEpisodes, addCard, addNote, cardsIn, isNote, NOTE_COLOURS, placeCard, updateCard } from "./story-wall";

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

// ── Large stories: plan the season, then each episode ────────────────────────────────────────────

/** Above this many cards (or this request size) one request would rush or drop cards, so it's done in steps. */
export const LARGE_CARDS = 120;
export const LARGE_TOKENS = 45000;
export function isLargeStory(wall: StoryWall, options: RoughCutOptions, material: string): boolean {
  const count = roughCutCards(wall, options.characterIds).length;
  return count > LARGE_CARDS || estimateTokens(roughCutRequest(wall, options, material)) > LARGE_TOKENS;
}

/** Step 1 for a large story: which events go in which episode, from short card lines, plus shared events. */
export function planSystem(options: RoughCutOptions): string {
  return [
    "You are a story editor helping a screenwriter plan a first rough cut of a series from character breakdowns.",
    "Each character's story is given as numbered scene cards (short form), in that character's own story order. This is step 1 of 2: plan the season.",
    "1. SHARED: find cards from different characters that are the same event or encounter seen from two sides.",
    `2. EPISODES: assign the cards to exactly ${options.episodes} episodes${options.scenesPerEpisode ? `, about ${options.scenesPerEpisode} cards each` : ""}. Interleave the characters' stories so each episode has its own shape and a strong ending. Give each episode a short working title (2-5 words) and a one-sentence summary. The order inside an episode will be refined in step 2.`,
    options.allowFlashbacks ? "Flashbacks are allowed but use them sparingly." : "Keep every character's cards in their story order across the season. No flashbacks.",
    "Use each card at most once; list both cards of a shared event in the same episode. Use only the c-ids given; never invent cards.",
    'Reply with JSON only: {"shared":[{"cards":["c1","c9"],"why":"..."}],"episodes":[{"title":"...","summary":"...","cards":["c1","c9","c2"]}]}',
  ].join("\n");
}
export function planRequest(wall: StoryWall, options: RoughCutOptions, material: string): string {
  const cards = roughCutCards(wall, options.characterIds);
  const { toShort } = shortIds(cards);
  const name = (id: string) => wall.characters.find((item) => item.id === id)?.name ?? "";
  const short = (card: StoryWallCard) => { const text = clean(card.shortTitle) || clean(card.description); return text.length > 110 ? `${text.slice(0, 107)}…` : text; };
  const blocks = options.characterIds.map((characterId) => {
    const own = cards.filter((card) => card.ownerId === characterId);
    return own.length ? `CHARACTER: ${name(characterId)}\n${own.map((card) => `${toShort.get(card.id)} [${card.ref}]: ${short(card)}`).join("\n")}` : "";
  }).filter(Boolean);
  return [
    `Series format: ${wall.format || "Series"}${wall.logline ? `\nLogline: ${clean(wall.logline)}` : ""}`,
    material ? `THE WRITER'S STORY MATERIAL\n${material}` : "",
    options.document?.text.trim() ? `STORY DOCUMENT (${options.document.name})\n${options.document.text.trim()}` : "",
    `SCENE CARDS (short form)\n${blocks.join("\n\n")}`,
  ].filter(Boolean).join("\n\n");
}

// ── One episode: refine its order, check it, find its gaps ───────────────────────────────────────

export interface EpisodeContext { number: number; total: number; title?: string; summary?: string; previous?: string; next?: string }
export interface EpisodePass { title: string; summary: string; cards: string[]; contradictions: RoughCutContradiction[]; gaps: { after: string | null; note: string }[]; reordered: number }

export function episodeSystem(allowFlashbacks: boolean): string {
  return [
    "You are a story editor working on one episode of a screenwriter's series rough cut. You get the episode's scene cards in full.",
    "1. ORDER: put the cards in the order that plays best as an episode, with rising tension and a strong ending.",
    allowFlashbacks ? "Flashbacks are allowed but use them sparingly." : "Keep every character's cards in their story order (same character: ascending c-number). No flashbacks.",
    "2. CONTRADICTIONS: find facts that disagree between cards (who, when, where, what happened, who knows what). For each, suggest the smallest fix to ONE card, as its full corrected text in the writer's words and voice.",
    "3. GAPS: find places inside this episode where the story jumps. Describe what is missing in one sentence; do not write the scene.",
    "4. Give the episode a short working title (2-5 words) and a one-sentence summary.",
    "Use every card exactly once and only the c-ids given.",
    'Reply with JSON only: {"title":"...","summary":"...","cards":["c2","c1","c3"],"contradictions":[{"cards":["c1","c3"],"problem":"...","fix":{"card":"c3","text":"..."}}],"gaps":[{"after":"c1","note":"..."}]}',
    'For a gap at the very start use "after":null.',
  ].join("\n");
}
export function episodeRequest(wall: StoryWall, cardIds: string[], context: EpisodeContext, material: string): string {
  const name = (id: string) => wall.characters.find((item) => item.id === id)?.name ?? "";
  const lines = cardIds.map((id, i) => {
    const card = wall.cards.find((item) => item.id === id)!;
    const others = card.participants.filter((p) => p !== card.ownerId).map(name).filter(Boolean);
    const text = clean(card.description) || clean(card.shortTitle);
    return `c${i + 1} [${card.ref}${name(card.ownerId) ? `, ${name(card.ownerId)}` : ""}]${others.length ? ` (with ${others.join(", ")})` : ""}: ${card.shortTitle && clean(card.description) ? `${clean(card.shortTitle)}. ` : ""}${text}`;
  });
  const capped = material.length > 6000 ? `${material.slice(0, 6000)}…` : material;
  return [
    `Episode ${context.number} of ${context.total}${context.title ? `: ${context.title}` : ""}${context.summary ? `\nPlanned summary: ${context.summary}` : ""}`,
    context.previous ? `Previous episode: ${context.previous}` : "",
    context.next ? `Next episode: ${context.next}` : "",
    wall.logline ? `Logline: ${clean(wall.logline)}` : "",
    capped ? `THE WRITER'S STORY MATERIAL\n${capped}` : "",
    `SCENE CARDS IN THIS EPISODE\n${lines.join("\n")}`,
  ].filter(Boolean).join("\n\n");
}

/** Reads one episode's reply. Every card of the episode stays in it (any the AI left out go at the end). */
export function parseEpisodePass(reply: string, wall: StoryWall, cardIds: string[], allowFlashbacks: boolean): EpisodePass {
  const raw = jsonIn(reply) as Record<string, unknown>;
  const local = (value: unknown) => { const m = str(value).toLowerCase().match(/^c(\d+)$/u); const i = m ? Number(m[1]) - 1 : -1; return i >= 0 && i < cardIds.length ? cardIds[i] : null; };
  const order: string[] = [];
  for (const value of list(raw.cards)) { const id = local(value); if (id && !order.includes(id)) order.push(id); }
  for (const id of cardIds) if (!order.includes(id)) order.push(id);
  let reordered = 0;
  if (!allowFlashbacks) {
    const byId = new Map(wall.cards.map((card) => [card.id, card]));
    for (const owner of new Set(order.map((id) => byId.get(id)?.ownerId ?? ""))) {
      const slots = order.map((id, i) => byId.get(id)?.ownerId === owner ? i : -1).filter((i) => i >= 0);
      const ids = slots.map((i) => order[i]);
      const sorted = [...ids].sort((a, b) => (byId.get(a)?.chronology ?? 0) - (byId.get(b)?.chronology ?? 0));
      sorted.forEach((id, k) => { if (ids[k] !== id) reordered++; order[slots[k]] = id; });
    }
  }
  const contradictions: RoughCutContradiction[] = [];
  for (const value of list(raw.contradictions)) {
    const item = value as Record<string, unknown>;
    const ids = [...new Set(list(item.cards).map(local).filter((v): v is string => Boolean(v)))];
    const problem = str(item.problem);
    if (!ids.length || !problem) continue;
    const fixRaw = (item.fix ?? {}) as Record<string, unknown>;
    const fixCard = local(fixRaw.card), fixText = str(fixRaw.text);
    const current = fixCard ? clean(wall.cards.find((c) => c.id === fixCard)?.description ?? "") : "";
    contradictions.push({ cards: ids, problem: problem.slice(0, 400), fix: fixCard && fixText && fixText !== current ? { card: fixCard, text: fixText } : undefined });
  }
  const gaps = list(raw.gaps).map((value) => { const item = value as Record<string, unknown>; return { after: local(item.after), note: str(item.note).slice(0, 300) }; }).filter((gap) => gap.note);
  return { title: str(raw.title).slice(0, 80), summary: str(raw.summary).slice(0, 300), cards: order, contradictions, gaps, reordered };
}

/** Puts a season plan and its episode passes together into one plan for the review screen. */
export function mergeEpisodePasses(plan: RoughCutPlan, passes: (EpisodePass | null)[]): RoughCutPlan {
  const episodes = plan.episodes.map((episode, i) => { const pass = passes[i]; return pass ? { title: pass.title || episode.title, summary: pass.summary || episode.summary, cards: pass.cards } : episode; });
  const contradictions = [...plan.contradictions, ...passes.flatMap((pass) => pass?.contradictions ?? [])];
  const gaps = [...plan.gaps, ...passes.flatMap((pass, i) => (pass?.gaps ?? []).map((gap) => ({ episode: i + 1, after: gap.after, note: gap.note })))];
  return { ...plan, episodes, contradictions, gaps, reordered: plan.reordered + passes.reduce((n, pass) => n + (pass?.reordered ?? 0), 0) };
}

const isGapNote = (card: StoryWallCard) => isNote(card) && /^\s*GAP:/iu.test(plainText(card.description));

/**
 * Applies a re-assembled episode in the current arrangement: its scene cards take the new order (sticky notes keep their
 * place before the card they were before), old GAP notes go, ticked new gaps come in, tapped fixes apply (original kept),
 * and, if chosen, the new title and summary replace the old.
 */
export function applyEpisodePass(wall: StoryWall, containerId: string, pass: EpisodePass, choices: { fixes: Set<number>; gaps: Set<number>; retitle: boolean }): StoryWall {
  let next = wall;
  pass.contradictions.forEach((item, i) => {
    if (!choices.fixes.has(i) || !item.fix) return;
    const card = next.cards.find((c) => c.id === item.fix!.card);
    if (card) next = updateCard(next, card.id, { description: item.fix.text, aiEdit: { original: card.aiEdit?.original ?? card.description, reason: item.problem } });
  });
  const arrangement = next.arrangements.find((a) => a.id === next.activeArrangementId)!;
  const old = arrangement.placements.filter((p) => p.containerId === containerId);
  const byId = new Map(next.cards.map((card) => [card.id, card]));
  // Each kept sticky note stays just before the scene card that followed it (or at the end).
  const anchored = new Map<string | null, string[]>();
  old.forEach((p, i) => {
    const card = byId.get(p.cardId);
    if (!card || !isNote(card) || isGapNote(card)) return;
    const after = old.slice(i + 1).find((q) => { const c = byId.get(q.cardId); return c && !isNote(c); })?.cardId ?? null;
    anchored.set(after, [...(anchored.get(after) ?? []), p.cardId]);
  });
  const removed = old.filter((p) => { const c = byId.get(p.cardId); return c && isGapNote(c); }).map((p) => p.cardId);
  const sequence = [...pass.cards.flatMap((id) => [...(anchored.get(id) ?? []), id]), ...(anchored.get(null) ?? [])];
  const scenes = new Map(old.map((p) => [p.cardId, p.scene]));
  next = { ...next, cards: next.cards.filter((c) => !removed.includes(c.id)), arrangements: next.arrangements.map((a) => {
    if (a.id !== arrangement.id) return a;
    const others = a.placements.filter((p) => p.containerId !== containerId);
    const start = a.placements.findIndex((p) => p.containerId === containerId);
    const mine = sequence.map((cardId) => ({ cardId, containerId, ...(scenes.get(cardId) ? { scene: scenes.get(cardId) } : {}) }));
    const at = start < 0 ? others.length : a.placements.slice(0, start).filter((p) => p.containerId !== containerId).length;
    return { ...a, placements: [...others.slice(0, at), ...mine, ...others.slice(at)] };
  }) };
  pass.gaps.forEach((gap, i) => {
    if (!choices.gaps.has(i)) return;
    const first = cardsIn(next, containerId)[0]?.id;
    next = addNote(next, `GAP: ${gap.note}`, gap.after ? { after: gap.after } : first ? { before: first } : { containerId }, NOTE_COLOURS[1]).wall;
  });
  if (choices.retitle) next = { ...next, containers: next.containers.map((c) => c.id === containerId ? { ...c, ...(pass.title ? { title: pass.title } : {}), ...(pass.summary ? { summary: pass.summary } : {}) } : c) };
  return next;
}

// ── GAP note → card ───────────────────────────────────────────────────────────────────────────────

export const gapText = (card: StoryWallCard) => isGapNote(card) ? plainText(card.description).replace(/^\s*GAP:\s*/iu, "").trim() : "";
export { isGapNote };

/** Replaces a GAP sticky note with a new scene card for a character, in the same place, with the gap kept in the card's notes. */
export function cardFromGap(wall: StoryWall, noteId: string, ownerId: string): { wall: StoryWall; cardId: string } | null {
  const note = wall.cards.find((card) => card.id === noteId);
  if (!note || !isGapNote(note)) return null;
  const placement = wall.arrangements.find((a) => a.id === wall.activeArrangementId)?.placements.find((p) => p.cardId === noteId);
  const owner = wall.characters.find((c) => c.id === ownerId);
  // Story order: just after the owner's previous card in this episode, if there is one.
  const siblings = placement ? cardsIn(wall, placement.containerId) : [];
  const at = siblings.findIndex((c) => c.id === noteId);
  const before = siblings.slice(0, Math.max(0, at)).reverse().find((c) => c.ownerId === ownerId && !isNote(c));
  const added = addCard(wall, { ownerId, shortTitle: "New scene", description: "", notes: `Gap to fill: ${gapText(note)}`, movement: before?.movement ?? owner?.movements[0], chronology: before ? before.chronology + 0.5 : undefined, source: { mode: "manual" } });
  let next = added.wall;
  if (placement) next = placeCard(next, added.card.id, placement.containerId, noteId);
  next = { ...next, cards: next.cards.filter((c) => c.id !== noteId), arrangements: next.arrangements.map((a) => ({ ...a, placements: a.placements.filter((p) => p.cardId !== noteId) })) };
  return { wall: next, cardId: added.card.id };
}
