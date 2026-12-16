import type { ProjectData } from "../types";
import { BREAKDOWN_CATEGORIES, breakdownItems, categoryOf, tagText, type BreakdownCategoryId } from "./breakdown";
import { visibleText } from "./rich-text";
import type { SceneRow } from "./scene-index";
import type { ScreenplayDocument } from "./screenplay-elements";

/**
 * AI tag suggestions for the breakdown. One scene at a time, only when asked, with the user's own
 * Anthropic API key. Suggestions are never applied until the user ticks them, and a suggestion is
 * only kept when its words are really in the scene.
 *
 * The key lives on this device only (localStorage). It is never written to the project, Drive,
 * backups, exports or co-writing messages.
 */

export interface AiSettings { apiKey: string; model: string }
export const DEFAULT_MODEL = "claude-sonnet-5-5";
const STORAGE_KEY = "olukotan-ai-settings";

export function loadAiSettings(storage: Pick<Storage, "getItem"> = localStorage): AiSettings | null {
  try { const value = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as Partial<AiSettings> | null; return value?.apiKey ? { apiKey: value.apiKey, model: value.model || DEFAULT_MODEL } : null; }
  catch { return null; }
}
export function saveAiSettings(settings: AiSettings | null, storage: Pick<Storage, "setItem" | "removeItem"> = localStorage) {
  if (settings?.apiKey.trim()) storage.setItem(STORAGE_KEY, JSON.stringify({ apiKey: settings.apiKey.trim(), model: settings.model.trim() || DEFAULT_MODEL }));
  else storage.removeItem(STORAGE_KEY);
}
/** For display only: sk-ant-…a1b2 */
export const maskKey = (key: string) => key.length > 12 ? `${key.slice(0, 7)}…${key.slice(-4)}` : "••••";

export interface Suggestion { id: string; index: number; start: number; end: number; quote: string; category: BreakdownCategoryId; name: string; reason?: string }

const SYSTEM = `You are an experienced first assistant director doing a script breakdown for a film or TV shoot (often Nollywood productions in Lagos and Abuja).
From the scene you are given, list everything a department must prepare that is written in the scene text.
Categories (use these ids exactly): ${BREAKDOWN_CATEGORIES.map((category) => `${category.id} (${category.label})`).join(", ")}.
Rules:
- Only list things written in the scene. "quote" must be copied exactly from the numbered line, a word or short phrase (not a whole sentence).
- Skip characters who have dialogue; they are added as cast automatically. Do list non-speaking named characters as cast, and crowds or unnamed people as extras.
- Give each item a short production name in "name" (e.g. "Ambulance", "Segilola's wedding gown"). Reuse a name from the existing items list when it is the same thing.
- Prefer fewer, clearly needed items over guesses. Do not list locations or sets.
Reply with JSON only, no other text: {"suggestions":[{"line":<line number>,"quote":"...","category":"...","name":"...","reason":"<a few words>"}]}`;

/** The scene as numbered lines, plus the items already in the breakdown so names stay consistent. */
export function scenePrompt(document: ScreenplayDocument, scene: SceneRow, projectData: ProjectData): string {
  const lines = document.elements.slice(scene.elementIndex, scene.endIndex).map((element, offset) => {
    const text = visibleText(element.text).trim();
    return text ? `[${scene.elementIndex + offset}] ${element.type.toUpperCase()}: ${text}` : "";
  }).filter(Boolean);
  const items = breakdownItems(projectData).map((item) => `${item.category}: ${item.name}`);
  return `Existing breakdown items (reuse these names when it's the same thing):\n${items.length ? items.join("\n") : "(none yet)"}\n\nScene ${scene.number ?? scene.ordinal}:\n${lines.join("\n")}`;
}

/** Reads the model's reply and keeps only suggestions whose words are in the scene and not already tagged. */
export function parseSuggestions(reply: string, document: ScreenplayDocument, scene: SceneRow): Suggestion[] {
  const json = reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error("The AI's answer couldn't be read. Try again."); }
  const list = Array.isArray((raw as { suggestions?: unknown })?.suggestions) ? (raw as { suggestions: unknown[] }).suggestions : [];
  const ids = new Set<string>(BREAKDOWN_CATEGORIES.map((category) => category.id));
  const taken = new Map<number, [number, number][]>();
  const out: Suggestion[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const { line, quote, category, name, reason } = entry as Record<string, unknown>;
    if (typeof quote !== "string" || !quote.trim() || typeof category !== "string" || !ids.has(category)) continue;
    const index = Number(line);
    // The quoted words must be in that line (or, failing that, somewhere in the scene).
    const candidates = Number.isInteger(index) && index >= scene.elementIndex && index < scene.endIndex ? [index] : [];
    for (let i = scene.elementIndex; i < scene.endIndex; i++) if (!candidates.includes(i)) candidates.push(i);
    for (const at of candidates) {
      const element = document.elements[at]; if (!element || element.type === "scene-heading" || element.type === "character") continue;
      const text = visibleText(element.text), lower = text.toLocaleLowerCase("en-GB"), needle = quote.trim().toLocaleLowerCase("en-GB");
      let start = lower.indexOf(needle), found = false;
      while (start >= 0) {
        const end = start + needle.length;
        const busy = [...(element.metadata?.tags ?? []).map(([s, e]) => [s, e] as [number, number]), ...(taken.get(at) ?? [])].some(([s, e]) => start < e && end > s);
        if (!busy) {
          out.push({ id: `${at}:${start}`, index: at, start, end, quote: text.slice(start, end), category: category as BreakdownCategoryId, name: (typeof name === "string" && name.trim()) || text.slice(start, end), reason: typeof reason === "string" ? reason : undefined });
          taken.set(at, [...(taken.get(at) ?? []), [start, end]]); found = true; break;
        }
        start = lower.indexOf(needle, start + 1);
      }
      if (found) break;
    }
  }
  return out.sort((a, b) => BREAKDOWN_CATEGORIES.findIndex((c) => c.id === a.category) - BREAKDOWN_CATEGORIES.findIndex((c) => c.id === b.category) || a.index - b.index || a.start - b.start);
}

export function applySuggestions(document: ScreenplayDocument, projectData: ProjectData, accepted: Suggestion[]) {
  let next = { document, projectData };
  for (const suggestion of accepted) { const result = tagText(next.document, next.projectData, suggestion.index, suggestion.start, suggestion.end, suggestion.category, suggestion.name); next = { document: result.document, projectData: result.projectData }; }
  return next;
}

export class AiError extends Error {}

/** Calls the Anthropic Messages API directly from the app with the user's key. */
export async function askClaude(settings: AiSettings, prompt: string, fetchImpl: typeof fetch = fetch, options: { system?: string; maxTokens?: number } = {}): Promise<string> {
  let response: Response;
  try {
    response = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": settings.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: settings.model || DEFAULT_MODEL, max_tokens: options.maxTokens ?? 4000, system: options.system ?? SYSTEM, messages: [{ role: "user", content: prompt }] }),
    });
  } catch { throw new AiError("Couldn't reach the AI service. Check your internet connection and try again."); }
  const body = await response.json().catch(() => null) as { content?: { type: string; text?: string }[]; error?: { message?: string } } | null;
  if (!response.ok) {
    const detail = body?.error?.message ?? `HTTP ${response.status}`;
    if (response.status === 401) throw new AiError("The API key wasn't accepted. Check it in AI Settings.");
    if (response.status === 429) throw new AiError("The AI service is busy or your usage limit was reached. Try again in a minute.");
    if (response.status === 404 || /model/iu.test(detail) && response.status === 400) throw new AiError(`The model "${settings.model}" isn't available on your account. Change it in AI Settings. (${detail})`);
    throw new AiError(`The AI service returned an error: ${detail}`);
  }
  return (body?.content ?? []).filter((block) => block.type === "text").map((block) => block.text ?? "").join("\n");
}

export const suggestionLabel = (suggestion: Suggestion) => `${categoryOf(suggestion.category).label}: ${suggestion.name}`;
