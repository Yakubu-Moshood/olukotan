import { allTemplates, BLANK_TEMPLATE, SEASON_TEMPLATE, STRUCTURE_TEMPLATES, type StructureTemplate } from "./structure-templates";
import { addNewCard, asMain, containersFor } from "./story-wall";
import type { StoryStructure, StoryWall, StructureBeat, StructureEpisode, StructureOutline } from "../types";

/**
 * Structure: the story's shape, between Profolio and the Story Wall. The writer picks (or makes) a structure and writes
 * each beat. Olukotan explains each beat and asks questions; it never writes beats, assigns scenes or moves cards.
 */
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const CUSTOM_KEY = "olukotan-structure-templates";

export function outlineFrom(template: StructureTemplate): StructureOutline {
  return {
    templateId: template.id, templateName: template.name, leftovers: [],
    beats: template.beats.map((beat) => ({ id: uid("beat"), key: beat.key, title: beat.title, what: beat.what, questions: beat.questions, group: beat.group, at: beat.at, text: "" })),
  };
}

export function findTemplate(id: string, custom: StructureTemplate[] = loadCustomTemplates()): StructureTemplate {
  return [...allTemplates(), ...custom].find((template) => template.id === id) ?? STRUCTURE_TEMPLATES[0];
}

export function emptyStructure(mode: "film" | "series" = "film", now = new Date().toISOString()): StoryStructure {
  return {
    schemaVersion: 1, mode, film: outlineFrom(STRUCTURE_TEMPLATES[0]), season: outlineFrom(SEASON_TEMPLATE),
    episodeTemplateId: "three-act-2ab", episodes: [], showTargets: false, targetUnit: "pages", length: 110, episodeLength: 60, updatedAt: now,
  };
}

/** Series when the Story Wall is laid out in episodes; a film otherwise. */
export function startingMode(wall?: StoryWall): "film" | "series" {
  return wall && containersFor(asMain(wall)).some((container) => container.kind === "episode") ? "series" : "film";
}

/**
 * Switch an outline to another structure. Beats that mean the same thing (same key) keep the writer's text and their
 * id (so Story Wall tags still point at them); written beats with no match go to `leftovers`. Nothing is lost.
 */
export function switchOutline(outline: StructureOutline, template: StructureTemplate): StructureOutline {
  const next = outlineFrom(template);
  const used = new Set<string>();
  const pool = [...outline.beats, ...outline.leftovers];
  next.beats = next.beats.map((beat) => {
    const match = beat.key ? pool.find((old) => old.key === beat.key && !used.has(old.id)) : undefined;
    if (!match) return beat;
    used.add(match.id);
    return { ...beat, id: match.id, text: match.text };
  });
  next.leftovers = pool.filter((old) => !used.has(old.id) && old.text.trim());
  return next;
}

export function updateBeat(outline: StructureOutline, id: string, patch: Partial<StructureBeat>): StructureOutline {
  return { ...outline, beats: outline.beats.map((beat) => beat.id === id ? { ...beat, ...patch } : beat), leftovers: outline.leftovers.map((beat) => beat.id === id ? { ...beat, ...patch } : beat) };
}
export function addBeatAfter(outline: StructureOutline, afterId: string | null): { outline: StructureOutline; id: string } {
  const index = afterId ? outline.beats.findIndex((beat) => beat.id === afterId) : outline.beats.length - 1;
  const near = outline.beats[index];
  const beat: StructureBeat = { id: uid("beat"), title: "New beat", what: "", questions: [], group: near?.group, text: "" };
  const beats = [...outline.beats]; beats.splice(index + 1, 0, beat);
  return { outline: { ...outline, beats, templateName: customName(outline.templateName) }, id: beat.id };
}
export function removeBeat(outline: StructureOutline, id: string): StructureOutline {
  const beat = outline.beats.find((item) => item.id === id);
  return { ...outline, templateName: customName(outline.templateName), beats: outline.beats.filter((item) => item.id !== id),
    // A beat with writing in it is kept with the leftovers rather than thrown away.
    leftovers: beat && beat.text.trim() ? [...outline.leftovers, beat] : outline.leftovers };
}
export function moveBeat(outline: StructureOutline, id: string, by: -1 | 1): StructureOutline {
  const index = outline.beats.findIndex((beat) => beat.id === id); const to = index + by;
  if (index < 0 || to < 0 || to >= outline.beats.length) return outline;
  const beats = [...outline.beats]; [beats[index], beats[to]] = [beats[to], beats[index]];
  return { ...outline, beats, templateName: customName(outline.templateName) };
}
export function restoreLeftover(outline: StructureOutline, id: string): StructureOutline {
  const beat = outline.leftovers.find((item) => item.id === id);
  return beat ? { ...outline, beats: [...outline.beats, beat], leftovers: outline.leftovers.filter((item) => item.id !== id) } : outline;
}
export function dropLeftover(outline: StructureOutline, id: string): StructureOutline { return { ...outline, leftovers: outline.leftovers.filter((item) => item.id !== id) }; }
function customName(name: string) { return name.endsWith("(edited)") ? name : `${name} (edited)`; }

export function addEpisode(structure: StoryStructure, label?: string, custom?: StructureTemplate[]): { structure: StoryStructure; episode: StructureEpisode } {
  const episode: StructureEpisode = { id: uid("ep"), label: label ?? `Episode ${structure.episodes.length + 1}`, outline: outlineFrom(findTemplate(structure.episodeTemplateId, custom)) };
  return { structure: { ...structure, episodes: [...structure.episodes, episode] }, episode };
}
/** Episodes matching the Story Wall's episodes, added once when Series starts with none. */
export function episodesFromWall(structure: StoryStructure, wall?: StoryWall, custom?: StructureTemplate[]): StoryStructure {
  if (structure.episodes.length) return structure;
  const names = wall ? containersFor(asMain(wall)).filter((container) => container.kind === "episode").map((container) => container.name) : [];
  let next = structure;
  for (const name of names.length ? names : ["Episode 1"]) next = addEpisode(next, name, custom).structure;
  return next;
}

/** Every outline in the structure, labelled, for pickers and counts. */
export function outlines(structure: StoryStructure): { id: string; label: string; outline: StructureOutline }[] {
  return structure.mode === "film" ? [{ id: "film", label: "Film", outline: structure.film }]
    : [{ id: "season", label: "Season", outline: structure.season }, ...structure.episodes.map((episode) => ({ id: episode.id, label: episode.label, outline: episode.outline }))];
}

/** Beats a Story Wall card can be tagged with, grouped by outline. */
export function beatChoices(structure?: StoryStructure): { label: string; beats: { id: string; title: string }[] }[] {
  if (!structure) return [];
  return outlines(structure).map((item) => ({ label: item.label, beats: item.outline.beats.map((beat) => ({ id: beat.id, title: beat.title })) })).filter((group) => group.beats.length);
}
export function beatTitle(structure: StoryStructure | undefined, id: string | undefined): string | undefined {
  if (!structure || !id) return undefined;
  for (const item of outlines(structure)) { const beat = [...item.outline.beats, ...item.outline.leftovers].find((entry) => entry.id === id); if (beat) return structure.mode === "series" ? `${item.label}: ${beat.title}` : beat.title; }
  return undefined;
}

/** Story Wall cards tagged with each beat. */
export function cardsByBeat(wall?: StoryWall): Map<string, { id: string; ref: string; title: string }[]> {
  const map = new Map<string, { id: string; ref: string; title: string }[]>();
  for (const card of wall?.cards ?? []) if (card.beatId) map.set(card.beatId, [...(map.get(card.beatId) ?? []), { id: card.id, ref: card.ref, title: card.shortTitle || card.description.slice(0, 60) }]);
  return map;
}

/** A new hand-made card (NCC) in Unassigned carrying the beat's text and tag. Only when the writer asks. */
export function addCardForBeat(wall: StoryWall, beat: StructureBeat): StoryWall {
  const made = addNewCard(wall, "");
  return { ...made.wall, cards: made.wall.cards.map((card) => card.id === made.card.id ? { ...card, shortTitle: beat.title, description: beat.text.trim(), beatId: beat.id } : card) };
}

/** "≈ p.12" or "≈ 12 min" for a beat, from its share of the running length. */
export function targetLabel(beat: StructureBeat, length: number, unit: "pages" | "minutes"): string | null {
  if (beat.at === undefined || !length) return null;
  const value = Math.max(1, Math.round(beat.at * length));
  return unit === "pages" ? `≈ p.${value}` : `≈ ${value} min`;
}

export function filledCount(outline: StructureOutline): { filled: number; total: number } {
  return { filled: outline.beats.filter((beat) => beat.text.trim()).length, total: outline.beats.length };
}

// Custom templates ("My structures") live on this device and can be used in any project.
export function loadCustomTemplates(): StructureTemplate[] {
  try { const value = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "[]"); return Array.isArray(value) ? value.filter((item) => item && Array.isArray(item.beats)) : []; } catch { return []; }
}
export function saveCustomTemplate(outline: StructureOutline, name: string): StructureTemplate[] {
  const template: StructureTemplate = {
    id: uid("mine"), name: name.trim() || "My structure", by: "Your own", use: "any", summary: `${outline.beats.length} beats`, oftenFor: "Your own house style", genres: [],
    beats: outline.beats.map((beat) => ({ key: beat.key, title: beat.title, what: beat.what, questions: beat.questions, group: beat.group, at: beat.at })),
  };
  const list = [...loadCustomTemplates().filter((item) => item.name !== template.name), template];
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch { /* storage full or blocked: kept for this session */ }
  return list;
}
export function deleteCustomTemplate(id: string): StructureTemplate[] {
  const list = loadCustomTemplates().filter((item) => item.id !== id);
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  return list;
}
export { BLANK_TEMPLATE };

/** "What's missing?": the AI may only ask about empty or thin beats. */
export function structureGapsPrompt(): string {
  return [
    "You help a screenwriter develop the structure of their own story. You never write, rewrite or suggest beats, scenes or plot.",
    "Read their beats and ask up to 6 short, specific questions about the beats that are empty, thin or don't connect.",
    "Do not invent events or characters. Use British English.",
    'Reply with JSON only: {"questions":["…"]}',
  ].join("\n");
}
export function structureGapsRequest(structure: StoryStructure, logline = ""): string {
  const parts = [logline && `Logline: ${logline}`];
  for (const item of outlines(structure)) parts.push(`${item.label} (${item.outline.templateName}):\n${item.outline.beats.map((beat) => `- ${beat.title}: ${beat.text.trim() || "(empty)"}`).join("\n")}`);
  return parts.filter(Boolean).join("\n\n").slice(0, 24000);
}
