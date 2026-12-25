import type { ProjectData, StoryWall, StoryWallCard } from "../types";
import { plainText } from "./story-idea";
import { addArrangementWithEpisodes, addCard, addNote, cardsIn, isNote, NOTE_COLOURS, placeCard, updateCard } from "./story-wall";

/**
 * Assemble rough cut, story first. The writer's story document leads; the cards follow it.
 *  1. Season outline: the AI reads the whole story document and plans the episodes to a proper episode structure
 *     (cold open, act turns, midpoint, climax, cliffhanger). The writer reads and edits it before any card moves.
 *  2. Sorting: one character at a time, every card is placed in the episode it belongs to, or left out of this cut.
 *  3. Building: one episode at a time, its cards become scenes in beat order. Cards telling the same moment are merged
 *     into one scene; a beat no card covers becomes a GAP note where the beat falls.
 * Nothing changes until the writer creates it, and then only as a new arrangement with its own episodes: Main is never
 * touched. The AI never writes scenes; card text changes only for a fix the writer taps, and the original is kept.
 */

export type RoughCutSource = "idea" | "structure" | "world" | "profolio";
export const SOURCE_LABELS: Record<RoughCutSource, string> = { idea: "Story Idea", structure: "Structure", world: "World", profolio: "Profolio (Character Bible)" };

export type Runtime = 30 | 60;
/** How a half-hour and an hour episode are built, beat by beat. */
export const BEATS: Record<Runtime, string[]> = {
  30: ["Cold open", "Act 1", "Act 1 turn", "Act 2", "Midpoint", "Act 3", "Climax", "Cliffhanger"],
  60: ["Teaser", "Act 1", "Act 1 out", "Act 2", "Act 2 out", "Act 3", "Midpoint", "Act 4", "Climax", "Cliffhanger"],
};
/** Scenes that fit an episode: about a page a minute, a page or so a scene. */
export const SCENE_RANGE: Record<Runtime, [number, number]> = { 30: [18, 25], 60: [35, 50] };
const STRUCTURE: Record<Runtime, string> = {
  30: "A 30-minute episode is about 25-30 script pages and 18-25 scenes: a COLD OPEN that hooks in 1-3 pages; ACT 1 sets the episode's problem and ends on the ACT 1 TURN (about a third in) that spins the story in a new direction; ACT 2 rises to the MIDPOINT, a reversal or revelation; ACT 3 drives to the CLIMAX at about 75-85% of the episode, where the episode's main conflict peaks; the last scene is the CLIFFHANGER, a new question or danger that makes the next episode unmissable.",
  60: "A 60-minute episode is about 50-60 script pages and 35-50 scenes: a TEASER that hooks; ACT 1 sets the problem and ends on the ACT 1 OUT; ACT 2 complicates it to the ACT 2 OUT; ACT 3 brings the MIDPOINT reversal or revelation; ACT 4 drives to the CLIMAX at about 75-85% of the episode; the last scene is the CLIFFHANGER that hooks the next episode.",
};
export const runtimeOf = (target?: string): Runtime => /\b(6\d|5\d|4[5-9])\b|hour|1\s*h/iu.test(target ?? "") ? 60 : 30;

export interface RoughCutOptions {
  episodes: number;
  runtime: Runtime;
  /** Target scenes per episode, or null when switched off. */
  scenesPerEpisode: number | null;
  allowFlashbacks: boolean;
  characterIds: string[];
  sources: RoughCutSource[];
  document?: { name: string; text: string };
}

export interface OutlineBeat { beat: string; text: string }
export interface OutlineEpisode { title: string; summary: string; beats: OutlineBeat[] }
export interface SeasonOutline { episodes: OutlineEpisode[] }
export interface RoughCutContradiction { cards: string[]; problem: string; fix?: { card: string; text: string } }
export interface RoughCutScene { beat: string; cards: string[]; why: string }
export interface EpisodeBuild {
  title: string; summary: string; scenes: RoughCutScene[]; gaps: { beat: string; note: string }[];
  unused: string[]; contradictions: RoughCutContradiction[]; outOfOrder: number;
}
export interface RoughCutPlan {
  outline: SeasonOutline;
  episodes: EpisodeBuild[];
  /** Cards of the chosen characters not in this cut; they stay in Unassigned. */
  unused: string[];
  /** Characters or episodes the AI couldn't finish, said plainly on the review screen. */
  warnings: string[];
}

/** Scene cards of the chosen characters (owned by them), in each character's story order. */
export function roughCutCards(wall: StoryWall, characterIds: string[]): StoryWallCard[] {
  const chosen = new Set(characterIds);
  const order = new Map(characterIds.map((id, i) => [id, i]));
  return wall.cards.filter((card) => !isNote(card) && !card.sharedFrom?.length && chosen.has(card.ownerId))
    .sort((a, b) => (order.get(a.ownerId)! - order.get(b.ownerId)!) || a.chronology - b.chronology);
}

const clean = (text: string) => plainText(text).replace(/\s+/gu, " ").trim();
const line = (label: string, value?: string) => value?.trim() ? `${label}: ${clean(value)}` : "";
const nameOf = (wall: StoryWall, id: string) => wall.characters.find((item) => item.id === id)?.name ?? "";
export const estimateTokens = (text: string) => Math.ceil(text.length / 3.6);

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


function jsonIn(reply: string): unknown {
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/u)?.[1] ?? reply;
  const start = fenced.indexOf("{"), end = fenced.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The AI's reply wasn't in the expected format. Try again.");
  try { return JSON.parse(fenced.slice(start, end + 1)); } catch { throw new Error("The AI's reply wasn't in the expected format. Try again."); }
}
const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const list = (value: unknown) => Array.isArray(value) ? value : [];
/** c1, c2… for the cards of one request; the reply is checked against them. */
const localId = (ids: string[]) => (value: unknown) => { const m = str(value).toLowerCase().match(/^c(\d+)$/u); const i = m ? Number(m[1]) - 1 : -1; return i >= 0 && i < ids.length ? ids[i] : null; };
const header = (wall: StoryWall) => `Series format: ${wall.format || "Series"}${wall.logline ? `\nLogline: ${clean(wall.logline)}` : ""}`;
const documentBlock = (options: RoughCutOptions) => options.document?.text.trim() ? `STORY DOCUMENT (${options.document.name}), the writer's story. Follow it.\n${options.document.text.trim()}` : "";
const cardText = (wall: StoryWall, card: StoryWallCard) => {
  const others = card.participants.filter((id) => id !== card.ownerId).map((id) => nameOf(wall, id)).filter(Boolean);
  const text = clean(card.description) || clean(card.shortTitle);
  return `[${card.ref}, ${nameOf(wall, card.ownerId)}${card.movement ? `, ${card.movement}` : ""}]${others.length ? ` (with ${others.join(", ")})` : ""}: ${card.shortTitle && clean(card.description) ? `${clean(card.shortTitle)}. ` : ""}${text}`;
};

// ── Step 1: the season outline ──────────────────────────────────────────────────────────────────

export function outlineSystem(options: RoughCutOptions): string {
  const beats = BEATS[options.runtime];
  return [
    "You are a senior TV story editor. A screenwriter has broken a series down into each character's scene cards, and written the story in a story document. Plan the season the way a writers' room would, before any card is placed.",
    `The season has exactly ${options.episodes} episodes of ${options.runtime} minutes.`,
    STRUCTURE[options.runtime],
    `Season shape: episode 1 establishes the world, the main characters and the central question, and ends on a hook; the middle episode (about episode ${Math.ceil(options.episodes / 2)}) holds the season's midpoint turn; the stakes escalate episode by episode; the final episode delivers the season climax and either resolves the central question or opens the next season.`,
    "The story document is the authority: follow its order of events, its turning points and its ending. Where it is silent, use the scene cards; never invent major events that neither contains. Each character's cards are listed in that character's own story order.",
    `For every episode give a working title (2-5 words), a one-sentence summary, and for each beat (${beats.join(", ")}) one or two sentences of what happens there, taken from the document and cards. If the story genuinely has nothing for a beat, leave its text empty: it will be shown to the writer as a gap.`,
    `Reply with JSON only: {"episodes":[{"title":"...","summary":"...","beats":[${beats.map((b) => `{"beat":"${b}","text":"..."}`).join(",")}]}]}`,
  ].join("\n");
}

export function outlineRequest(wall: StoryWall, options: RoughCutOptions, material: string): string {
  const cards = roughCutCards(wall, options.characterIds);
  const short = (card: StoryWallCard) => { const text = clean(card.shortTitle) || clean(card.description); return text.length > 120 ? `${text.slice(0, 117)}…` : text; };
  const blocks = options.characterIds.map((id) => {
    const own = cards.filter((card) => card.ownerId === id);
    return own.length ? `CHARACTER: ${nameOf(wall, id)} (${own.length} cards)\n${own.map((card) => `${card.ref}: ${short(card)}`).join("\n")}` : "";
  }).filter(Boolean);
  return [header(wall), documentBlock(options), material ? `THE WRITER'S STORY MATERIAL\n${material}` : "", `SCENE CARDS (short form, each character in story order)\n${blocks.join("\n\n")}`].filter(Boolean).join("\n\n");
}

/** Exactly the episodes asked for, each with every beat of the structure in order (a missing beat is empty: a gap). */
export function parseOutline(reply: string, options: RoughCutOptions): SeasonOutline {
  const raw = jsonIn(reply) as Record<string, unknown>;
  const beats = BEATS[options.runtime];
  const given = list(raw.episodes);
  if (!given.length) throw new Error("The AI didn't return a season outline. Try again.");
  const episodes = Array.from({ length: options.episodes }, (_, i) => {
    const item = (given[i] ?? {}) as Record<string, unknown>;
    const said = new Map(list(item.beats).map((b) => [str((b as Record<string, unknown>).beat).toLowerCase(), str((b as Record<string, unknown>).text)]));
    return { title: str(item.title).slice(0, 80), summary: str(item.summary).slice(0, 400), beats: beats.map((beat) => ({ beat, text: (said.get(beat.toLowerCase()) ?? "").slice(0, 600) })) };
  });
  return { episodes };
}

export const outlineText = (outline: SeasonOutline) => outline.episodes.map((e, i) =>
  `EPISODE ${i + 1}: ${e.title}\n${e.summary}\n${e.beats.map((b) => `- ${b.beat}: ${b.text || "(nothing yet)"}`).join("\n")}`).join("\n\n");

// ── Step 2: sort each character's cards into episodes ───────────────────────────────────────────

export function sortSystem(options: RoughCutOptions): string {
  return [
    "You are a TV story editor sorting one character's scene cards into the episodes of an agreed season outline.",
    `For every card, give the number of the episode (1-${options.episodes}) whose events it belongs to, following the outline. A card belongs where its event happens in the story, not where it would be convenient.`,
    `Give 0 for a card that this cut doesn't need: background, a repeat of an event already told, or detail too small for a ${options.runtime}-minute episode. Each episode holds only about ${SCENE_RANGE[options.runtime].join("-")} scenes across all characters, so keep what drives the story.`,
    options.allowFlashbacks ? "Flashbacks are allowed sparingly." : "Keep the character's story order: episode numbers never go down from one card to the next.",
    'Reply with JSON only: {"cards":[{"id":"c1","episode":1}]} with every card listed once.',
  ].join("\n");
}

export function sortRequest(wall: StoryWall, characterId: string, cardIds: string[], outline: SeasonOutline): string {
  const lines = cardIds.map((id, i) => `c${i + 1} ${cardText(wall, wall.cards.find((c) => c.id === id)!)}`);
  return [header(wall), `SEASON OUTLINE\n${outlineText(outline)}`, `CARDS OF ${nameOf(wall, characterId).toUpperCase()}, in story order\n${lines.join("\n")}`].join("\n\n");
}

/** Episode number for each card (0 = not in this cut). A card the AI left out is not in this cut. */
export function parseSort(reply: string, cardIds: string[], episodes: number, allowFlashbacks = true): Map<string, number> {
  const raw = jsonIn(reply) as Record<string, unknown>;
  const local = localId(cardIds);
  const out = new Map<string, number>(cardIds.map((id) => [id, 0]));
  for (const value of list(raw.cards)) {
    const item = value as Record<string, unknown>;
    const id = local(item.id);
    const n = Math.round(Number(item.episode));
    if (id && n >= 0 && n <= episodes) out.set(id, n);
  }
  if (!allowFlashbacks) {
    // Story order: a card never lands in an earlier episode than the card before it.
    let floor = 0;
    for (const id of cardIds) { const n = out.get(id)!; if (n === 0) continue; if (n < floor) out.set(id, floor); else floor = n; }
  }
  return out;
}

// ── Step 3: build each episode ──────────────────────────────────────────────────────────────────

export function buildSystem(options: RoughCutOptions): string {
  const beats = BEATS[options.runtime];
  const [low, high] = SCENE_RANGE[options.runtime];
  const target = options.scenesPerEpisode ? `about ${options.scenesPerEpisode} scenes` : `${low}-${high} scenes`;
  return [
    "You are a TV story editor assembling one episode of a series from scene cards, as a first rough cut. Make it play as an episode: follow the story document and the episode's outline, beat by beat.",
    STRUCTURE[options.runtime],
    `Build ${target}. Each scene is one card, or several cards that tell the SAME moment from different characters (they will be merged into one scene). Put each scene under its beat (${beats.join(", ")}), in the order the episode plays.`,
    options.allowFlashbacks ? "Flashbacks are allowed sparingly." : "Within each character, keep story order: a character's later card never plays before an earlier one.",
    "Leave out cards this episode doesn't need (list them as unused); never force a card in.",
    "GAPS: for every beat the cards don't cover, or a jump the story needs filled, add a gap: one sentence on what is missing, quoting the story document where it says what happens. Never write the scene.",
    "CONTRADICTIONS: facts that disagree between cards (who, when, where, what happened, who knows what). Suggest the smallest fix to ONE card, as its full corrected text in the writer's words.",
    "Use only the c-ids given, each card at most once. Give the episode a working title (2-5 words) and a one-sentence summary.",
    `Reply with JSON only: {"title":"...","summary":"...","scenes":[{"beat":"${beats[0]}","cards":["c3","c7"],"why":"one short reason"}],"gaps":[{"beat":"${beats[beats.length - 2]}","note":"..."}],"unused":["c9"],"contradictions":[{"cards":["c1","c3"],"problem":"...","fix":{"card":"c3","text":"..."}}]}`,
  ].join("\n");
}

export function buildRequest(wall: StoryWall, options: RoughCutOptions, outline: SeasonOutline, index: number, cardIds: string[], material: string): string {
  const episode = outline.episodes[index];
  const near = (i: number) => outline.episodes[i] ? `${outline.episodes[i].title}: ${outline.episodes[i].summary}` : "";
  return [
    header(wall),
    documentBlock(options),
    material ? `THE WRITER'S STORY MATERIAL\n${material.length > 8000 ? `${material.slice(0, 8000)}…` : material}` : "",
    `EPISODE ${index + 1} OF ${outline.episodes.length}: ${episode.title}\n${episode.summary}\n${episode.beats.map((b) => `- ${b.beat}: ${b.text || "(nothing planned yet)"}`).join("\n")}`,
    index > 0 ? `Previous episode: ${near(index - 1)}` : "",
    index < outline.episodes.length - 1 ? `Next episode: ${near(index + 1)}` : "",
    `CARDS FOR THIS EPISODE (each character in story order)\n${cardIds.map((id, i) => `c${i + 1} ${cardText(wall, wall.cards.find((c) => c.id === id)!)}`).join("\n") || "(none)"}`,
  ].filter(Boolean).join("\n\n");
}

/** Reads one episode: scenes in beat order, each card once; cards it didn't place are unused. */
export function parseBuild(reply: string, wall: StoryWall, cardIds: string[], options: RoughCutOptions): EpisodeBuild {
  const raw = jsonIn(reply) as Record<string, unknown>;
  const beats = BEATS[options.runtime];
  const local = localId(cardIds);
  const beatOf = (value: unknown, fallback: string) => beats.find((b) => b.toLowerCase() === str(value).toLowerCase()) ?? fallback;
  const used = new Set<string>();
  const scenes: RoughCutScene[] = [];
  let last = beats[0];
  for (const value of list(raw.scenes)) {
    const item = value as Record<string, unknown>;
    const ids = list(item.cards).map(local).filter((id): id is string => Boolean(id) && !used.has(id!));
    if (!ids.length) continue;
    ids.forEach((id) => used.add(id));
    last = beatOf(item.beat, last);
    scenes.push({ beat: last, cards: [...new Set(ids)], why: str(item.why).slice(0, 200) });
  }
  // Beat order is the structure's order; scenes keep their order within a beat.
  scenes.sort((a, b) => beats.indexOf(a.beat) - beats.indexOf(b.beat));
  const gaps = list(raw.gaps).map((value) => { const item = value as Record<string, unknown>; return { beat: beatOf(item.beat, beats[beats.length - 1]), note: str(item.note).slice(0, 400) }; })
    .filter((gap) => gap.note).sort((a, b) => beats.indexOf(a.beat) - beats.indexOf(b.beat));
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
  // Story order is checked, not forced: the writer sees how many scenes play out of a character's order.
  let outOfOrder = 0;
  const seen = new Map<string, number>();
  for (const scene of scenes) for (const id of scene.cards) {
    const card = wall.cards.find((c) => c.id === id);
    if (!card) continue;
    if ((seen.get(card.ownerId) ?? -Infinity) > card.chronology) outOfOrder++;
    seen.set(card.ownerId, Math.max(seen.get(card.ownerId) ?? -Infinity, card.chronology));
  }
  return { title: str(raw.title).slice(0, 80), summary: str(raw.summary).slice(0, 400), scenes, gaps, contradictions,
    unused: cardIds.filter((id) => !used.has(id)), outOfOrder: options.allowFlashbacks ? 0 : outOfOrder };
}

/**
 * Every beat is either told by a scene or marked as a gap: a beat with no scene and no gap from the AI gets one, quoting
 * the outline. The structure decides where gaps go, so none is ever lost or bunched at the top.
 */
export function fillBeatGaps(build: EpisodeBuild, episode: OutlineEpisode): EpisodeBuild {
  const gaps = [...build.gaps];
  for (const { beat, text } of episode.beats) {
    if (build.scenes.some((s) => s.beat === beat) || gaps.some((g) => g.beat === beat)) continue;
    gaps.push({ beat, note: text.trim() ? `The outline says: ${text.trim()} No card shows this yet.` : "Nothing in the outline or the cards for this beat yet." });
  }
  const order = episode.beats.map((b) => b.beat);
  return { ...build, gaps: gaps.sort((a, b) => order.indexOf(a.beat) - order.indexOf(b.beat)) };
}

/** Puts the outline and every episode together; a failed episode keeps its outline and its cards go unused. */
export function mergePlan(outline: SeasonOutline, builds: (EpisodeBuild | null)[], notInCut: string[], warnings: string[] = []): RoughCutPlan {
  const episodes = outline.episodes.map((e, i) => builds[i] ? fillBeatGaps(builds[i]!, e) : { title: e.title, summary: e.summary, scenes: [], gaps: [], unused: [], contradictions: [], outOfOrder: 0 });
  // The outline is what the writer approved (and may have edited): its title and summary win.
  episodes.forEach((e, i) => { e.title = outline.episodes[i].title || e.title; e.summary = outline.episodes[i].summary || e.summary; });
  return { outline, episodes, unused: [...notInCut, ...episodes.flatMap((e) => e.unused)], warnings };
}

/** A rough size of the whole run, shown before anything is sent. */
export function roughCutSize(wall: StoryWall, options: RoughCutOptions, material: string): { requests: number; tokens: number } {
  const cards = roughCutCards(wall, options.characterIds);
  const chars = options.characterIds.filter((id) => cards.some((c) => c.ownerId === id)).length;
  const full = estimateTokens(cards.map((c) => cardText(wall, c)).join("\n"));
  const outline = options.episodes * BEATS[options.runtime].length * 40;
  const doc = estimateTokens(documentBlock(options)) + Math.min(estimateTokens(material), 2300);
  const tokens = estimateTokens(outlineSystem(options) + outlineRequest(wall, options, material)) + outline
    + chars * (outline + 600) + full + cards.length * 12
    + options.episodes * (doc + outline / options.episodes + 1500) + full + options.episodes * 2500;
  return { requests: 1 + chars + options.episodes, tokens };
}

export interface RoughCutChoices {
  /** Merge cards that tell the same moment into one scene. */
  merge: boolean;
  /** "e:i" keys of contradictions (episode index, contradiction index) whose fix to apply. */
  fixes: Set<string>;
  /** "e:i" keys of gaps to add as GAP sticky notes. */
  gaps: Set<string>;
}

/** One new scene card for cards that tell the same moment; the originals are kept unchanged. */
function mergedCard(wall: StoryWall, sources: StoryWallCard[]): { wall: StoryWall; id: string } {
  const [first] = sources;
  const added = addCard(wall, {
    ownerId: first.ownerId, shortTitle: `Shared: ${first.shortTitle}`, movement: first.movement, chronology: first.chronology,
    participants: [...new Set(sources.flatMap((c) => [c.ownerId, ...c.participants]).filter(Boolean))],
    description: sources.map((c) => `${c.ref}: ${c.description.trim() || c.shortTitle}`).join("\n\n"),
    sharedFrom: sources.map((c) => c.id), status: "Needs review", source: { mode: "manual", ai: true },
  });
  return { wall: added.wall, id: added.card.id };
}

function applyFix(wall: StoryWall, item: RoughCutContradiction): StoryWall {
  const card = item.fix && wall.cards.find((c) => c.id === item.fix!.card);
  return card ? updateCard(wall, card.id, { description: item.fix!.text, aiEdit: { original: card.aiEdit?.original ?? card.description, reason: item.problem } }) : wall;
}

/** Places one episode's scenes beat by beat, with each ticked gap where its beat falls. */
function placeEpisode(wall: StoryWall, containerId: string, build: EpisodeBuild, beats: string[], merge: boolean, gapOn: (i: number) => boolean): StoryWall {
  let next = wall;
  for (const beat of beats) {
    for (const scene of build.scenes.filter((s) => s.beat === beat)) {
      const sources = scene.cards.map((id) => next.cards.find((c) => c.id === id)).filter((c): c is StoryWallCard => Boolean(c));
      if (merge && sources.length > 1) { const made = mergedCard(next, sources); next = placeCard(made.wall, made.id, containerId); }
      else for (const card of sources) next = placeCard(next, card.id, containerId);
    }
    build.gaps.forEach((gap, i) => { if (gap.beat === beat && gapOn(i)) next = addNote(next, `GAP: ${gap.beat}. ${gap.note}`, { containerId }, NOTE_COLOURS[1]).wall; });
  }
  return next;
}

/**
 * Makes the rough cut: a new arrangement (made active) with its own episodes, titles, summaries and outline beats.
 * Scenes go in beat order; merged scenes become one new shared card (originals kept, untouched); tapped fixes change
 * the card's text and keep the original; ticked gaps become GAP sticky notes where their beat falls. Cards not in the
 * cut stay in Unassigned. Main and every other arrangement are untouched.
 */
export function createRoughCut(wall: StoryWall, plan: RoughCutPlan, choices: RoughCutChoices, name: string, runtime: Runtime, kindName = "Episode"): StoryWall {
  let next = wall;
  plan.episodes.forEach((e, ei) => e.contradictions.forEach((item, i) => { if (choices.fixes.has(`${ei}:${i}`)) next = applyFix(next, item); }));
  const made = addArrangementWithEpisodes(next, name, plan.episodes.map((episode, i) => ({ name: `${kindName} ${i + 1}`, title: episode.title, summary: episode.summary, beats: plan.outline.episodes[i]?.beats })));
  next = made.wall;
  plan.episodes.forEach((episode, ei) => { next = placeEpisode(next, made.containerIds[ei], episode, BEATS[runtime], choices.merge, (i) => choices.gaps.has(`${ei}:${i}`)); });
  return next;
}

/** Puts back the card's text from before an AI fix. */
export function restoreOriginal(wall: StoryWall, cardId: string): StoryWall {
  const card = wall.cards.find((item) => item.id === cardId);
  if (!card?.aiEdit) return wall;
  return updateCard(wall, cardId, { description: card.aiEdit.original, aiEdit: undefined });
}

const isGapNote = (card: StoryWallCard) => isNote(card) && /^\s*GAP:/iu.test(plainText(card.description));

// ── Re-assemble one episode ───────────────────────────────────────────────────────────────────────

/** The outline an existing episode is rebuilt to: its saved beats, or the structure's beats with its title and summary. */
export function episodeOutline(wall: StoryWall, containerId: string, runtime: Runtime): { outline: SeasonOutline; index: number } {
  const list = wall.containers.filter((c) => c.arrangementId === wall.containers.find((x) => x.id === containerId)?.arrangementId);
  const index = Math.max(0, list.findIndex((c) => c.id === containerId));
  const episodes = list.map((c) => ({ title: c.title ?? c.name, summary: c.summary ?? "", beats: BEATS[runtime].map((beat) => ({ beat, text: c.beats?.find((b) => b.beat === beat)?.text ?? "" })) }));
  return { outline: { episodes }, index };
}

/**
 * Applies a re-assembled episode in the current arrangement: its scenes take the new beat order (sticky notes keep their
 * place before the card they followed), old GAP notes go and ticked new gaps come in where their beat falls, tapped fixes
 * apply (original kept), cards the AI left out stay at the end unless moved out, and the new title can replace the old.
 */
export function applyEpisodeBuild(wall: StoryWall, containerId: string, build: EpisodeBuild, runtime: Runtime,
  choices: { merge: boolean; fixes: Set<number>; gaps: Set<number>; retitle: boolean; moveUnused: boolean }): StoryWall {
  let next = wall;
  build.contradictions.forEach((item, i) => { if (choices.fixes.has(i)) next = applyFix(next, item); });
  const arrangement = next.arrangements.find((a) => a.id === next.activeArrangementId)!;
  const old = arrangement.placements.filter((p) => p.containerId === containerId);
  const byId = new Map(next.cards.map((card) => [card.id, card]));
  // Each kept sticky note goes back just before the scene card that followed it (or at the end).
  const keptNotes = old.map((p, i) => ({ p, i })).filter(({ p }) => { const c = byId.get(p.cardId); return c && isNote(c) && !isGapNote(c); })
    .map(({ p, i }) => ({ id: p.cardId, before: old.slice(i + 1).find((q) => { const c = byId.get(q.cardId); return c && !isNote(c); })?.cardId ?? null }));
  const gapNotes = old.filter((p) => { const c = byId.get(p.cardId); return c && isGapNote(c); }).map((p) => p.cardId);
  // Empty the episode in this arrangement, then place it again beat by beat.
  next = { ...next, cards: next.cards.filter((c) => !gapNotes.includes(c.id)),
    arrangements: next.arrangements.map((a) => a.id === arrangement.id ? { ...a, placements: a.placements.filter((p) => p.containerId !== containerId) } : a) };
  next = placeEpisode(next, containerId, build, BEATS[runtime], choices.merge, (i) => choices.gaps.has(i));
  if (!choices.moveUnused) for (const id of build.unused) next = placeCard(next, id, containerId);
  for (const note of keptNotes) {
    const there = note.before && cardsIn(next, containerId).some((c) => c.id === note.before);
    next = placeCard(next, note.id, containerId, there ? note.before : null);
  }
  if (choices.retitle) next = { ...next, containers: next.containers.map((c) => c.id === containerId ? { ...c, ...(build.title ? { title: build.title } : {}), ...(build.summary ? { summary: build.summary } : {}) } : c) };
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
