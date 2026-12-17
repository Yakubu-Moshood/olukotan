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

/** Which AI service to use. Each has its own key, kept on this device only. */
export type AiProvider = "anthropic" | "openai";
/** The active service, its key and model: what every AI feature calls with. */
export interface AiSettings { provider?: AiProvider; apiKey: string; model: string }
/** Everything in AI Settings: the chosen service and a key (and model) for each. */
export interface AiConfig { provider: AiProvider; anthropic?: { apiKey: string; model: string }; openai?: { apiKey: string; model: string } }

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const DEFAULT_MODELS: Record<AiProvider, string> = { anthropic: DEFAULT_MODEL, openai: "gpt-6.2-sol" };
export const PROVIDER_NAMES: Record<AiProvider, string> = { anthropic: "Anthropic (Claude)", openai: "OpenAI (ChatGPT)" };
const STORAGE_KEY = "olukotan-ai-settings";

/** Reads AI Settings. The older format ({ apiKey, model }, Anthropic only) is read as an Anthropic key. */
export function loadAiConfig(storage: Pick<Storage, "getItem"> = localStorage): AiConfig {
  try {
    const value = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as (Partial<AiConfig> & { apiKey?: string; model?: string }) | null;
    if (!value) return { provider: "anthropic" };
    if (typeof value.apiKey === "string") return value.apiKey ? { provider: "anthropic", anthropic: { apiKey: value.apiKey, model: value.model || DEFAULT_MODELS.anthropic } } : { provider: "anthropic" };
    const config: AiConfig = { provider: value.provider === "openai" ? "openai" : "anthropic" };
    for (const provider of ["anthropic", "openai"] as AiProvider[]) {
      const entry = value[provider];
      if (entry?.apiKey) config[provider] = { apiKey: entry.apiKey, model: entry.model || DEFAULT_MODELS[provider] };
    }
    return config;
  } catch { return { provider: "anthropic" }; }
}
/** The chosen service's settings, or null when it has no key. */
export function activeSettings(config: AiConfig): AiSettings | null {
  const entry = config[config.provider];
  return entry?.apiKey ? { provider: config.provider, apiKey: entry.apiKey, model: entry.model || DEFAULT_MODELS[config.provider] } : null;
}
export const loadAiSettings = (storage: Pick<Storage, "getItem"> = localStorage) => activeSettings(loadAiConfig(storage));

export function saveAiConfig(config: AiConfig | null, storage: Pick<Storage, "setItem" | "removeItem"> = localStorage) {
  const out: AiConfig = { provider: config?.provider ?? "anthropic" };
  for (const provider of ["anthropic", "openai"] as AiProvider[]) {
    const entry = config?.[provider];
    if (entry?.apiKey.trim()) out[provider] = { apiKey: entry.apiKey.trim(), model: entry.model.trim() || DEFAULT_MODELS[provider] };
  }
  if (out.anthropic || out.openai) storage.setItem(STORAGE_KEY, JSON.stringify(out)); else storage.removeItem(STORAGE_KEY);
}
/** Saves one Anthropic key as the active service (kept for older callers and tests). */
export function saveAiSettings(settings: AiSettings | null, storage: Pick<Storage, "setItem" | "removeItem"> = localStorage) {
  const provider = settings?.provider ?? "anthropic";
  saveAiConfig(settings ? { provider, [provider]: { apiKey: settings.apiKey, model: settings.model } } : null, storage);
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

const noCredit = (provider: AiProvider) => new AiError(`Your ${provider === "openai" ? "OpenAI" : "Anthropic"} account has no credit left. Add credit in its billing page, or switch to your other AI service in AI Settings.`);

/** Calls the chosen AI service directly from the app with the user's key, and returns the reply's text. */
export async function askAi(settings: AiSettings, prompt: string, fetchImpl: typeof fetch = fetch, options: { system?: string; maxTokens?: number } = {}): Promise<string> {
  const provider = settings.provider ?? "anthropic";
  const model = settings.model || DEFAULT_MODELS[provider];
  const system = options.system ?? SYSTEM, maxTokens = options.maxTokens ?? 4000;
  let response: Response;
  try {
    response = provider === "openai"
      ? await fetchImpl("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${settings.apiKey}` },
        // Reasoning models spend part of the token budget thinking, so allow room beyond the answer itself.
        body: JSON.stringify({ model, max_completion_tokens: Math.max(maxTokens * 2, 8000), messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }),
      })
      : await fetchImpl("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": settings.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: "user", content: prompt }] }),
      });
  } catch {
    throw new AiError(provider === "openai"
      ? "Couldn't reach OpenAI. Check your internet connection and try again. If it keeps failing while other sites work, OpenAI may be refusing requests from apps like this one; switch to Anthropic in AI Settings."
      : "Couldn't reach the AI service. Check your internet connection and try again.");
  }
  type Reply = { content?: { type: string; text?: string }[]; choices?: { message?: { content?: string | null }; finish_reason?: string }[]; error?: { message?: string; code?: string; type?: string } };
  const body = await response.json().catch(() => null) as Reply | null;
  if (!response.ok) {
    const detail = body?.error?.message ?? `HTTP ${response.status}`;
    if (response.status === 401) throw new AiError(`The ${provider === "openai" ? "OpenAI" : "Anthropic"} API key wasn't accepted. Check it in AI Settings.`);
    if (body?.error?.code === "insufficient_quota" || /credit balance|insufficient.?quota|billing/iu.test(detail)) throw noCredit(provider);
    if (response.status === 429) throw new AiError("The AI service is busy or your usage limit was reached. Try again in a minute.");
    if (response.status === 404 || /model/iu.test(detail) && response.status === 400) throw new AiError(`The model "${model}" isn't available on your account. Change it in AI Settings. (${detail})`);
    throw new AiError(`The AI service returned an error: ${detail}`);
  }
  if (provider === "openai") {
    const choice = body?.choices?.[0];
    const text = choice?.message?.content ?? "";
    if (!text.trim() && choice?.finish_reason === "length") throw new AiError("The AI ran out of room before answering. Try a shorter text, or a different model in AI Settings.");
    return text;
  }
  return (body?.content ?? []).filter((block) => block.type === "text").map((block) => block.text ?? "").join("\n");
}
/** The earlier name, from when only Claude was supported. */
export const askClaude = askAi;

export const suggestionLabel = (suggestion: Suggestion) => `${categoryOf(suggestion.category).label}: ${suggestion.name}`;
