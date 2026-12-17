import { blankCharacter } from "./profolio";
import { toFountain, charsOf } from "./rich-text";
import type { Profolio, StoryIdea } from "../types";

/**
 * Story Idea: the stage before Profolio. The writer gets the idea down in prose, however messy; Olukotan only asks
 * questions, spots likely character names to offer to Profolio, and (with the writer's own AI key) points out gaps.
 * It never writes or rewrites the idea.
 */
export function emptyIdea(now = new Date().toISOString()): StoryIdea {
  return { schemaVersion: 1, dump: "", synopsis: "", workingTitle: "", logline: "", genre: "", setting: "", themes: "", updatedAt: now };
}

export type IdeaExtra = "workingTitle" | "logline" | "genre" | "setting" | "themes";
export const IDEA_EXTRAS: { key: IdeaExtra; label: string; placeholder: string; long?: boolean }[] = [
  { key: "workingTitle", label: "Working title", placeholder: "Even a rough one" },
  { key: "logline", label: "Logline", placeholder: "One or two sentences: who, what they want, what stands in the way", long: true },
  { key: "genre", label: "Genre and tone", placeholder: "Family drama, thriller, dark comedy…" },
  { key: "setting", label: "Setting", placeholder: "Where and when it happens" },
  { key: "themes", label: "Themes", placeholder: "What it's really about underneath" },
];

/** Questions that get a stuck writer thinking. Shown as prompts; the writer answers in their own words, if at all. */
export const IDEA_QUESTIONS: { heading: string; questions: string[] }[] = [
  { heading: "The heart of it", questions: ["Whose story is this?", "What do they want, and why now?", "What happens if they don't get it?"] },
  { heading: "The trouble", questions: ["Who or what stands in their way?", "What is the worst thing that could happen to them here?", "What secret would change everything if it came out?"] },
  { heading: "The shape", questions: ["Where does it start, and what has just changed?", "What is the turning point in the middle?", "How is the main character different by the end?"] },
  { heading: "The world", questions: ["Where and when does it happen, and why there?", "Who else is caught up in it?", "What is it really about underneath?"] },
];

/** Plain words of a rich-text value (markers removed). */
export function plainText(value: string): string { return charsOf(value).map((item) => item.ch).join(""); }
export function wordCount(value: string): number { return plainText(value).split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word)).length; }

/** Text from a file goes under what's already there, never over it. */
export function appendToDump(dump: string, text: string, filename: string): string {
  const clean = toFountain(charsOf(text.replace(/\r\n?/gu, "\n").trim()));
  if (!dump.trim()) return clean;
  return `${dump.replace(/\s+$/u, "")}\n\n— From ${filename} —\n${clean}`;
}

const NOT_NAMES = new Set(`i a an the and but or so if then when while after before because though although as at by for from in into of on onto to with without
he she they we you it his her their our your its him them us me my mine this that these those there here what who whom whose which why how where
yes no not never always maybe one two three four five first second third last next later soon now today tonight tomorrow yesterday
monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december
god lord mr mrs ms miss dr sir madam mum mom dad mama papa baba iya aunty auntie uncle chief pastor prince princess king queen
int ext cut fade scene act episode chapter part ep sc end story idea synopsis logline note notes
lagos abuja ibadan london nigeria africa england america ghana accra kano enugu`.split(/\s+/u));

/** A name the way people write it: JOCHEBED → Jochebed, keeps Ngozi and McKenzie as written. */
function tidyName(name: string): string {
  return name.split(" ").map((part) => part === part.toUpperCase() && part.length > 1 ? part[0] + part.slice(1).toLowerCase() : part).join(" ");
}

/**
 * Likely character names in the idea, most mentioned first. A capitalised word counts when it sits mid-sentence, or
 * when it starts a sentence but also turns up mid-sentence elsewhere. Common words and a few places are left out.
 * These are only offered: the writer chooses who goes into Profolio.
 */
export function spotNames(text: string, exclude: string[] = [], limit = 12): { name: string; count: number }[] {
  const plain = plainText(text);
  const counts = new Map<string, { name: string; count: number; mid: boolean }>();
  const token = /[\p{Lu}][\p{L}'’-]*(?:\s+[\p{Lu}][\p{L}'’-]*){0,2}/gu;
  for (const sentence of plain.split(/(?<=[.!?…:;])\s+|\n+/u)) {
    for (const match of sentence.matchAll(token)) {
      const start = match.index === 0 || /^[\s"'“‘(—–-]*$/u.test(sentence.slice(0, match.index));
      // Strip leading/trailing common words from a run like "When Amran" or "Amran And".
      let words = match[0].split(/\s+/u).map((word) => word.replace(/['’]s$/u, "").replace(/['’-]+$/u, ""));
      let atStart = start;
      while (words.length && NOT_NAMES.has(words[0].toLowerCase())) { words = words.slice(1); atStart = false; }
      while (words.length && NOT_NAMES.has(words.at(-1)!.toLowerCase())) words = words.slice(0, -1);
      if (!words.length || words.some((word) => word.length < 2 || NOT_NAMES.has(word.toLowerCase()))) continue;
      const name = tidyName(words.join(" "));
      const key = name.toLocaleLowerCase("en-GB");
      const entry = counts.get(key) ?? { name, count: 0, mid: false };
      entry.count += 1; entry.mid ||= !atStart;
      counts.set(key, entry);
    }
  }
  const skip = new Set(exclude.map((item) => item.trim().toLocaleLowerCase("en-GB")).filter(Boolean));
  // Names already in Profolio are not offered again, nor a first name of one of them ("Amran" once "Amran Bello" is there).
  const skipParts = new Set([...skip].flatMap((name) => name.split(/\s+/u).length > 1 ? name.split(/\s+/u) : []));
  const found = [...counts.entries()].filter(([key, entry]) => entry.mid && !skip.has(key) && !skipParts.has(key)).map(([, entry]) => entry);
  // A one-word name that is part of a longer name found here ("Amran" and "Amran Bello") folds into the longer one.
  const kept = found.filter((entry) => !(!entry.name.includes(" ") && found.some((other) => other !== entry && other.name.split(" ").includes(entry.name) && other.count >= 1)));
  for (const entry of kept) entry.count += found.filter((other) => other !== entry && !other.name.includes(" ") && entry.name.split(" ").includes(other.name)).reduce((sum, other) => sum + other.count, 0);
  return kept.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit).map(({ name, count }) => ({ name, count }));
}

/** Adds the chosen names to Profolio as new characters; names already there are skipped. Returns the new ids. */
export function addNamesToProfolio(profolio: Profolio, names: string[], now = new Date().toISOString()): { profolio: Profolio; added: string[] } {
  const have = new Set(profolio.characters.map((item) => item.name.trim().toLocaleLowerCase("en-GB")));
  const fresh = [...new Set(names.map((name) => name.trim()).filter((name) => name && !have.has(name.toLocaleLowerCase("en-GB"))))];
  const characters = fresh.map((name, index) => ({ ...blankCharacter(profolio, "Main", now, index), name, notes: "", importedFrom: undefined }));
  return { profolio: { ...profolio, characters: [...profolio.characters, ...characters] }, added: characters.map((item) => item.id) };
}

/** "What's missing?": the AI may only ask questions about the writer's idea. */
export function gapsPrompt(): string {
  return [
    "You help a screenwriter develop their own story idea. You never write, rewrite, summarise or suggest plot for them.",
    "Read their idea and ask up to 6 short, specific questions about what is unclear or missing: whose story it is, what they want, what stands in the way, what is at stake, how it ends, the world.",
    "Ask only about gaps in what they wrote. Do not invent events, characters or answers. Use British English.",
    'Reply with JSON only: {"questions":["…"]}',
  ].join("\n");
}

export function gapsRequest(idea: StoryIdea): string {
  const parts = [
    idea.workingTitle && `Working title: ${idea.workingTitle}`, idea.logline && `Logline: ${idea.logline}`, idea.genre && `Genre and tone: ${idea.genre}`,
    idea.setting && `Setting: ${idea.setting}`, idea.themes && `Themes: ${idea.themes}`,
    plainText(idea.dump).trim() && `Idea:\n${plainText(idea.dump).trim()}`, plainText(idea.synopsis).trim() && `Synopsis:\n${plainText(idea.synopsis).trim()}`,
  ].filter(Boolean);
  return parts.join("\n\n").slice(0, 24000);
}

export function parseQuestions(reply: string): string[] {
  const json = reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1);
  let parsed: unknown;
  try { parsed = JSON.parse(json); } catch { throw new Error("The AI's reply couldn't be read. Try again."); }
  const questions = (parsed as { questions?: unknown }).questions;
  const list = Array.isArray(questions) ? questions.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim()).slice(0, 8) : [];
  if (!list.length) throw new Error("The AI didn't ask any questions. Try again.");
  return list;
}
