import type { SceneRow } from "./scene-index";
import { castOrder } from "./profolio";
import { outlines } from "./structure";
import type { CoverageArea, CoverageGrade, CoverageIssue, CoverageReport, ProjectData, ScriptReview } from "../types";

/**
 * Review: see your script as a reader does. Two layers: script numbers (instant facts, no AI) and an optional AI
 * reader's coverage on the writer's own key. The reader identifies and asks; it never rewrites. Every scene it refers to
 * is checked against the script, and anything that doesn't match is dropped.
 */
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const AREAS: CoverageArea[] = ["Premise", "Story", "Structure", "Characters", "Dialogue", "Pacing"];
export const GRADES: CoverageGrade[] = ["Excellent", "Good", "Fair", "Poor"];
export const gradeScore = (grade?: CoverageGrade) => grade ? 4 - GRADES.indexOf(grade) : 0;

export function emptyReview(): ScriptReview { return { schemaVersion: 1, reports: [], showVerdict: true }; }

export type ReviewFormat = "short" | "feature" | "tv-hour" | "tv-half" | "vertical";
export const FORMATS: { id: ReviewFormat; label: string; pages: [number, number]; checks: string[] }[] = [
  { id: "short", label: "Short film", pages: [1, 40], checks: ["One clear idea, told economically", "A strong opening image", "An ending that lands (a turn or reveal)", "Few characters and locations for the length"] },
  { id: "feature", label: "Feature film", pages: [85, 120], checks: ["A clear inciting incident early", "Act breaks around 25% and 75%", "A midpoint that changes the game", "An ending earned by the protagonist's choices", "Both an outer goal and an inner change"] },
  { id: "tv-hour", label: "TV episode / pilot (one hour)", pages: [50, 65], checks: ["A clear story engine that can produce many episodes", "The world and main characters set up without heavy exposition", "Act-outs that make you keep watching", "A, B and C stories balanced and connected", "A hook into the next episode"] },
  { id: "tv-half", label: "TV episode (half hour)", pages: [25, 38], checks: ["A quick cold open", "A, B (and C) stories woven together", "A turn at the act break", "A button or hook at the end"] },
  { id: "vertical", label: "Short-form / vertical episode", pages: [1, 6], checks: ["A hook in the first seconds", "Constant escalation", "A cliffhanger that demands the next episode"] },
];

export function guessFormat(data: ProjectData, pages: number): ReviewFormat {
  const wall = data.storyWall?.format?.toLowerCase() ?? "";
  if (/vertical|short-form|micro/u.test(wall)) return "vertical";
  if (/short/u.test(wall) || (!wall && pages > 0 && pages < 40 && data.structure?.mode !== "series")) return pages <= 6 && /vertical/u.test(wall) ? "vertical" : "short";
  if (data.structure?.mode === "series" || /series|tv|episode/u.test(wall)) return pages && pages < 40 ? "tv-half" : "tv-hour";
  return "feature";
}

// ——— Layer 1: script numbers (no AI) ———
export interface ScriptNumbers {
  pages: number; scenes: number; lengthNote: string; lengthOk: boolean;
  carriers: { name: string; scenes: number; share: number; words: number }[];
  flags: { text: string; scene?: number }[];
}
const pageOf = (row: SceneRow) => Number.parseInt(row.page ?? "", 10) || 0;

export function scriptNumbers(rows: SceneRow[], pages: number, format: ReviewFormat): ScriptNumbers {
  const spec = FORMATS.find((item) => item.id === format)!;
  const live = rows.filter((row) => !row.omitted);
  const lengthOk = pages >= spec.pages[0] && pages <= spec.pages[1];
  const lengthNote = `${pages} ${pages === 1 ? "page" : "pages"}: ${lengthOk ? "within" : pages < spec.pages[0] ? "short for" : "long for"} a ${spec.label.toLowerCase()} (usually ${spec.pages[0]}–${spec.pages[1]})`;
  const tally = new Map<string, { scenes: number; words: number; pages: number[] }>();
  for (const row of live) for (const name of row.characters) {
    const entry = tally.get(name) ?? { scenes: 0, words: 0, pages: [] };
    entry.scenes += 1; entry.words += row.words; entry.pages.push(pageOf(row)); tally.set(name, entry);
  }
  const carriers = [...tally.entries()].map(([name, entry]) => ({ name, scenes: entry.scenes, share: live.length ? Math.round((entry.scenes / live.length) * 100) : 0, words: entry.words }))
    .sort((a, b) => b.scenes - a.scenes || b.words - a.words).slice(0, 6);
  const flags: { text: string; scene?: number }[] = [];
  // A main character missing for a long stretch of the story.
  const gapLimit = Math.max(format === "feature" ? 25 : format === "tv-hour" ? 15 : 8, Math.round(pages * 0.25));
  for (const carrier of carriers.slice(0, 3)) {
    const seen = tally.get(carrier.name)!.pages.filter(Boolean).sort((a, b) => a - b);
    let worst: [number, number] | null = null;
    for (let i = 1; i < seen.length; i++) if (seen[i] - seen[i - 1] > (worst ? worst[1] - worst[0] : 0)) worst = [seen[i - 1], seen[i]];
    if (pages && seen.length && pages - seen.at(-1)! > (worst ? worst[1] - worst[0] : 0)) worst = [seen.at(-1)!, pages];
    if (worst && worst[1] - worst[0] >= gapLimit) flags.push({ text: `${carrier.name} is absent from p.${worst[0]} to p.${worst[1]}.` });
  }
  // Long scenes.
  const longScene = format === "feature" || format === "tv-hour" ? 32 : format === "vertical" ? 8 : 20; // eighths of a page
  for (const row of live) if (row.eighths > longScene) flags.push({ text: `Scene ${row.ordinal} (${row.heading}) runs ${row.length} pages.`, scene: row.ordinal });
  // Many characters arriving in the opening pages.
  const opening = new Set(live.filter((row) => pageOf(row) && pageOf(row) <= Math.max(3, Math.round(pages * 0.1))).flatMap((row) => row.characters));
  if (opening.size >= 8) flags.push({ text: `${opening.size} speaking characters arrive in the first ${Math.max(3, Math.round(pages * 0.1))} pages: readers may lose track.` });
  if (!lengthOk && pages) flags.unshift({ text: lengthNote });
  return { pages, scenes: live.length, lengthNote, lengthOk, carriers, flags: flags.slice(0, 12) };
}

// ——— Layer 2: the AI reader ———
/** What the writer meant (from the earlier stages), so the reader can compare intent with the page. */
export function writerIntent(data: ProjectData): string {
  const parts: string[] = [];
  if (data.idea?.logline.trim()) parts.push(`Writer's logline: ${data.idea.logline.trim()}`);
  if (data.idea?.genre.trim()) parts.push(`Genre and tone: ${data.idea.genre.trim()}`);
  const cast = data.profolio ? castOrder(data.profolio).filter((item) => item.importance === "Main" && item.name.trim()).slice(0, 5) : [];
  for (const item of cast) { const bits = [item.goal.trim() && `wants ${item.goal.trim()}`, item.obstacle.trim() && `obstacle: ${item.obstacle.trim()}`, item.need.trim() && `needs ${item.need.trim()}`].filter(Boolean); if (bits.length) parts.push(`${item.name}: ${bits.join("; ")}`); }
  if (data.structure) for (const item of outlines(data.structure)) {
    const beats = item.outline.beats.filter((beat) => beat.text.trim()); if (!beats.length) continue;
    parts.push(`Planned structure (${item.label}, ${item.outline.templateName}):\n${beats.map((beat) => `- ${beat.title}: ${beat.text.trim()}`).join("\n")}`);
  }
  return parts.join("\n");
}

export function coveragePrompt(format: ReviewFormat, verdict: boolean): string {
  const spec = FORMATS.find((item) => item.id === format)!;
  return [
    `You are an experienced professional script reader writing coverage of a ${spec.label.toLowerCase()} for the writer themselves.`,
    "Rules: be honest and specific. Never rewrite, never write dialogue or scenes, never suggest plot. Identify problems, explain the likely cause (the note behind the note) and ask the writer a question.",
    "Refer to scenes ONLY by their SCENE numbers as given. Keep every item to one or two sentences. Use British English.",
    "If the writer's intent is given, compare it with what is actually on the page and point out where they differ.",
    `Format checks to answer: ${spec.checks.join("; ")}.`,
    "Reply with JSON only, in this shape:",
    `{"readerLogline":"the story in one or two sentences as you understood it","grid":[{"area":"Premise|Story|Structure|Characters|Dialogue|Pacing","grade":"Excellent|Good|Fair|Poor","why":"one sentence"}],"strengths":["…" (3)],"issues":[{"title":"…","scenes":[12,13],"cause":"…","question":"…"}] (up to 5, most important first),"threads":[{"text":"a setup with no payoff, or a question never answered","scenes":[4]}],"formatChecks":[{"check":"…","ok":true,"note":"…"}]${verdict ? ',"verdict":"Recommend|Consider|Pass","verdictWhy":"one sentence"' : ""}}`,
  ].join("\n");
}

/** The script as numbered scenes, the way the reader sees it. */
export function scriptForReader(rows: SceneRow[], elements: { type: string; text: string }[]): string {
  return rows.filter((row) => !row.omitted).map((row) => {
    const body = elements.slice(row.elementIndex + 1, row.endIndex).map((element) => element.type === "character" ? `\n${element.text.trim().toUpperCase()}` : element.text.trim()).filter(Boolean).join("\n");
    return `SCENE ${row.ordinal}${row.page ? ` (p.${row.page})` : ""}: ${row.heading}\n${body}`;
  }).join("\n\n");
}

export function coverageRequest(script: string, intent: string, focus: string): string {
  return [intent && `WHAT THE WRITER INTENDED\n${intent}`, focus.trim() && `THE WRITER ASKS YOU TO FOCUS ON\n${focus.trim()}`, `THE SCRIPT\n${script}`].filter(Boolean).join("\n\n");
}

/** Rough size of a read, so the writer knows before sending (about 4 characters per token). */
export function estimateTokens(text: string): number { return Math.round(text.length / 4); }

const isGrade = (value: unknown): value is CoverageGrade => typeof value === "string" && (GRADES as string[]).includes(value);
const isArea = (value: unknown): value is CoverageArea => typeof value === "string" && (AREAS as string[]).includes(value);
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const sceneList = (value: unknown, max: number) => Array.isArray(value) ? [...new Set(value.map((item) => Number(item)).filter((n) => Number.isInteger(n) && n >= 1 && n <= max))].sort((a, b) => a - b) : [];

/** Reads the AI's reply, keeping only well-formed items and scene numbers that exist. */
export function parseCoverage(reply: string, maxScene: number): Omit<CoverageReport, "id" | "createdAt" | "provider" | "format" | "focus" | "pages" | "scenes" | "writerLogline"> {
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)); } catch { throw new Error("The reader's reply couldn't be read. Try again."); }
  const grid = (Array.isArray(raw.grid) ? raw.grid : []).filter((item): item is Record<string, unknown> => Boolean(item) && isArea((item as Record<string, unknown>).area) && isGrade((item as Record<string, unknown>).grade))
    .map((item) => ({ area: item.area as CoverageArea, grade: item.grade as CoverageGrade, why: text(item.why) }));
  const issues: CoverageIssue[] = (Array.isArray(raw.issues) ? raw.issues : []).filter((item): item is Record<string, unknown> => Boolean(item) && Boolean(text((item as Record<string, unknown>).title)))
    .slice(0, 5).map((item) => ({ id: uid("issue"), title: text(item.title), scenes: sceneList(item.scenes, maxScene), cause: text(item.cause), question: text(item.question) }));
  if (!grid.length && !issues.length) throw new Error("The reader didn't return any coverage. Try again.");
  const verdict = raw.verdict === "Recommend" || raw.verdict === "Consider" || raw.verdict === "Pass" ? raw.verdict : undefined;
  return {
    readerLogline: text(raw.readerLogline),
    grid: AREAS.map((area) => grid.find((item) => item.area === area)).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    strengths: (Array.isArray(raw.strengths) ? raw.strengths : []).map(text).filter(Boolean).slice(0, 3),
    issues,
    threads: (Array.isArray(raw.threads) ? raw.threads : []).filter((item): item is Record<string, unknown> => Boolean(item) && Boolean(text((item as Record<string, unknown>).text)))
      .slice(0, 6).map((item) => ({ text: text(item.text), scenes: sceneList(item.scenes, maxScene) })),
    formatChecks: (Array.isArray(raw.formatChecks) ? raw.formatChecks : []).filter((item): item is Record<string, unknown> => Boolean(item) && Boolean(text((item as Record<string, unknown>).check)))
      .slice(0, 6).map((item) => ({ check: text(item.check), ok: item.ok === true, note: text(item.note) })),
    ...(verdict ? { verdict, verdictWhy: text(raw.verdictWhy) } : {}),
  };
}

export function newReportId() { return uid("cov"); }

/** How each area moved since the previous report (for the history). */
export function gridChange(report: CoverageReport, previous?: CoverageReport): Partial<Record<CoverageArea, number>> {
  if (!previous) return {};
  const out: Partial<Record<CoverageArea, number>> = {};
  for (const item of report.grid) { const before = previous.grid.find((entry) => entry.area === item.area); if (before) out[item.area] = gradeScore(item.grade) - gradeScore(before.grade); }
  return out;
}
