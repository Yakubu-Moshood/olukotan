import type { BreakdownItem, ProjectData } from "../types";
import type { Layout } from "./pagination";
import { visibleText } from "./rich-text";
import { sceneIndex, type SceneRow } from "./scene-index";
import { assignStoryDays, type StoryDay } from "./story-days";
import type { ScreenplayDocument, ScreenplayElement } from "./screenplay-elements";

/**
 * Script breakdown: the people, objects and services each scene needs. Items are tagged on the
 * script text itself (metadata.tags on an element: [start, end, itemId] ranges of visible characters),
 * so a breakdown always follows the current draft. Cast also comes straight from character cues.
 */
export const BREAKDOWN_CATEGORIES = [
  { id: "cast", label: "Cast", colour: "#e3484b" },
  { id: "extras", label: "Extras / Background", colour: "#2e9b55" },
  { id: "stunts", label: "Stunts", colour: "#e07b25" },
  { id: "props", label: "Props", colour: "#8a55c9" },
  { id: "wardrobe", label: "Wardrobe", colour: "#d6439a" },
  { id: "makeup", label: "Make-up & Hair", colour: "#c98a12" },
  { id: "set-dressing", label: "Set Dressing", colour: "#8c6a3a" },
  { id: "vehicles", label: "Vehicles", colour: "#2f6db5" },
  { id: "animals", label: "Animals", colour: "#b3541e" },
  { id: "special-effects", label: "Special Effects", colour: "#1b8f8f" },
  { id: "visual-effects", label: "Visual Effects", colour: "#4b4bd1" },
  { id: "sound", label: "Sound", colour: "#5d7d2a" },
  { id: "music", label: "Music", colour: "#7a3b8f" },
  { id: "special-equipment", label: "Special Equipment", colour: "#606b78" },
  { id: "security", label: "Security", colour: "#3b4a5a" },
  { id: "power", label: "Power / Generator", colour: "#a3a31f" },
  { id: "notes", label: "Production Notes", colour: "#7a7a7a" },
] as const;
export type BreakdownCategoryId = typeof BREAKDOWN_CATEGORIES[number]["id"];
export const categoryOf = (id: string) => BREAKDOWN_CATEGORIES.find((category) => category.id === id) ?? BREAKDOWN_CATEGORIES.at(-1)!;

export type Tag = [number, number, string];

export function breakdownItems(projectData: ProjectData): BreakdownItem[] { return projectData.breakdown?.items ?? []; }

/** Adds (or reuses) an item and tags [start, end) of element `index` with it. */
export function tagText(document: ScreenplayDocument, projectData: ProjectData, index: number, start: number, end: number, category: BreakdownCategoryId, name: string): { document: ScreenplayDocument; projectData: ProjectData; item: BreakdownItem } {
  const items = breakdownItems(projectData);
  const clean = name.replace(/\s+/gu, " ").trim();
  let item = items.find((existing) => existing.category === category && existing.name.toLocaleUpperCase("en-GB") === clean.toLocaleUpperCase("en-GB"));
  const nextItems = item ? items : [...items, item = { id: `bd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, category, name: clean }];
  const element = document.elements[index];
  const length = visibleText(element.text).length;
  const a = Math.max(0, Math.min(start, end)), b = Math.min(length, Math.max(start, end));
  // A new tag replaces any tag it overlaps, so one word never belongs to two items by accident.
  const kept = (element.metadata?.tags ?? []).filter(([s, e]) => e <= a || s >= b);
  const tags = [...kept, [a, b, item.id] as Tag].sort((x, y) => x[0] - y[0]);
  const elements = document.elements.map((current, i) => i === index ? { ...current, metadata: { ...current.metadata, tags } } : current);
  return { document: { ...document, elements }, projectData: { ...projectData, breakdown: { ...projectData.breakdown, items: nextItems } }, item };
}

/** Removes the tag covering `offset` in element `index` (the item stays in the list). */
export function untagAt(document: ScreenplayDocument, index: number, offset: number): ScreenplayDocument {
  const element = document.elements[index];
  const tags = element.metadata?.tags ?? [];
  const next = tags.filter(([s, e]) => !(offset >= s && offset <= e));
  if (next.length === tags.length) return document;
  const { tags: _old, ...rest } = element.metadata ?? {};
  const metadata: ScreenplayElement["metadata"] = next.length ? { ...rest, tags: next } : rest;
  return { ...document, elements: document.elements.map((current, i) => i === index ? { ...current, metadata: Object.keys(metadata).length ? metadata : undefined } : current) };
}

export const tagAt = (element: ScreenplayElement | undefined, offset: number) => element?.metadata?.tags?.find(([s, e]) => offset >= s && offset <= e);

/** Deletes an item and every tag pointing at it. */
export function deleteItem(document: ScreenplayDocument, projectData: ProjectData, itemId: string) {
  const elements = document.elements.map((element) => {
    const tags = element.metadata?.tags; if (!tags?.some((tag) => tag[2] === itemId)) return element;
    const next = tags.filter((tag) => tag[2] !== itemId);
    const { tags: _old, ...rest } = element.metadata!;
    const metadata: ScreenplayElement["metadata"] = next.length ? { ...rest, tags: next } : (Object.keys(rest).length ? rest : undefined);
    return { ...element, metadata };
  });
  return { document: { ...document, elements }, projectData: { ...projectData, breakdown: { ...projectData.breakdown, items: breakdownItems(projectData).filter((item) => item.id !== itemId) } } };
}

export interface SceneBreakdownEntry { item: BreakdownItem; mentions: number; auto?: boolean }
export interface SceneBreakdown {
  scene: SceneRow;
  dayNight: string;
  storyDay?: StoryDay;
  /** Entries by category id, in category order; cast includes speaking characters from cues. */
  categories: { id: BreakdownCategoryId; label: string; colour: string; entries: SceneBreakdownEntry[] }[];
}

const dayNightOf = (time?: string) => {
  const t = (time ?? "").toUpperCase();
  if (/NIGHT|EVENING|DUSK|MIDNIGHT/u.test(t)) return "Night";
  if (/DAWN|SUNRISE|MORNING|DAY|AFTERNOON|NOON|SUNSET|LATER|CONTINUOUS/u.test(t)) return t.includes("CONTINUOUS") || t.includes("LATER") ? "Day*" : "Day";
  return t ? t.charAt(0) + t.slice(1).toLowerCase() : "";
};

/** One breakdown sheet per scene. */
export function sceneBreakdowns(document: ScreenplayDocument, projectData: ProjectData, layout?: Layout): SceneBreakdown[] {
  const items = new Map(breakdownItems(projectData).map((item) => [item.id, item]));
  const rows = sceneIndex(document, projectData, layout);
  const days = assignStoryDays(rows, projectData.scenes);
  return rows.map((scene) => {
    const counts = new Map<string, number>();
    for (const element of document.elements.slice(scene.elementIndex, scene.endIndex)) for (const [, , id] of element.metadata?.tags ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
    const byCategory = new Map<string, SceneBreakdownEntry[]>();
    for (const [id, mentions] of counts) { const item = items.get(id); if (item) byCategory.set(item.category, [...(byCategory.get(item.category) ?? []), { item, mentions }]); }
    // Speaking characters are cast even when nobody tagged them.
    const cast = byCategory.get("cast") ?? [];
    for (const name of scene.characters) if (!cast.some((entry) => entry.item.name.toLocaleUpperCase("en-GB") === name.toLocaleUpperCase("en-GB"))) cast.push({ item: { id: `cue:${name}`, category: "cast", name }, mentions: 0, auto: true });
    if (cast.length) byCategory.set("cast", cast);
    return {
      scene, dayNight: dayNightOf(scene.timeOfDay), storyDay: days.get(scene.sceneId),
      categories: BREAKDOWN_CATEGORIES.map((category) => ({ id: category.id, label: category.label, colour: category.colour, entries: (byCategory.get(category.id) ?? []).sort((a, b) => a.item.name.localeCompare(b.item.name)) })).filter((category) => category.entries.length),
    };
  });
}

/** Every item with the scenes it appears in (the "elements list"). */
export function elementsList(sheets: SceneBreakdown[]) {
  const out = new Map<string, { item: BreakdownItem; scenes: string[] }>();
  for (const sheet of sheets) for (const category of sheet.categories) for (const entry of category.entries) {
    const key = entry.auto ? `cast:${entry.item.name.toUpperCase()}` : entry.item.id;
    const row = out.get(key) ?? { item: entry.item, scenes: [] };
    row.scenes.push(sheet.scene.number ?? String(sheet.scene.ordinal)); out.set(key, row);
  }
  return [...out.values()].sort((a, b) => BREAKDOWN_CATEGORIES.findIndex((c) => c.id === a.item.category) - BREAKDOWN_CATEGORIES.findIndex((c) => c.id === b.item.category) || a.item.name.localeCompare(b.item.name));
}

const csvCell = (value: unknown) => { const text = String(value ?? ""); return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text; };

/** Breakdown sheets as a spreadsheet: one row per scene, one column per category. */
export function breakdownCsv(sheets: SceneBreakdown[]): string {
  const header = ["Scene", "Heading", "INT/EXT", "Day/Night", "Story Day", "Page", "Length", ...BREAKDOWN_CATEGORIES.map((category) => category.label)];
  const rows = sheets.map((sheet) => [sheet.scene.number ?? sheet.scene.ordinal, sheet.scene.heading, sheet.scene.intExt ?? "", sheet.dayNight, sheet.storyDay?.label ?? "", sheet.scene.page ?? "", sheet.scene.length,
    ...BREAKDOWN_CATEGORIES.map((category) => sheet.categories.find((entry) => entry.id === category.id)?.entries.map((entry) => entry.item.name).join("; ") ?? "")]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}
