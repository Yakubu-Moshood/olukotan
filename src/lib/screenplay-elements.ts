import { splitFormatted, visibleText } from "./rich-text";

export type ScreenplayElementType =
  | "scene-heading" | "action" | "character" | "parenthetical" | "dialogue"
  | "transition" | "shot" | "general" | "section" | "synopsis" | "note" | "page-break";

export interface ScreenplayElement {
  id: string;
  type: ScreenplayElementType;
  text: string;
  metadata?: {
    sceneId?: string;
    sceneNumber?: string;
    characterName?: string;
    characterExtension?: string;
    characterExtensions?: string[];
    revisionSet?: string;
    /**
     * Revision marks on parts of the paragraph, as [start, end, revisionSetId] ranges of visible
     * characters (Final Draft marks individual text runs). Characters outside every range are unmarked.
     */
    revisionRuns?: [number, number, string][];
    /** Breakdown tags: [start, end, breakdownItemId] ranges of visible characters. */
    tags?: [number, number, string][];
    omitted?: boolean;
    dualDialogueGroupId?: string;
    /** Paragraph-level overrides from Format → Alignment / Spacing / Space Before. */
    format?: { align?: "left" | "center" | "right"; spacing?: 1 | 1.5 | 2; spaceBefore?: number };
    /** Bookmark id pointing at this element. */
    bookmark?: string;
    /** Keep this element's id across save/reopen (page-lock starts, bookmarks). */
    anchor?: boolean;
  };
}

export interface ScreenplayDocument {
  preamble: string;
  elements: ScreenplayElement[];
}

export interface TransitionContext {
  currentType: ScreenplayElementType;
  currentText: string;
  previousType?: ScreenplayElementType;
  previousText?: string;
  nextType?: ScreenplayElementType;
  knownCharacters: string[];
  cursorPosition: number;
  isElementEmpty: boolean;
}

export interface EditResult {
  elements: ScreenplayElement[];
  activeIndex: number;
  cursorPosition: number;
}

export const ELEMENT_LABELS: Record<ScreenplayElementType, string> = {
  "scene-heading": "Scene Heading", action: "Action", character: "Character",
  parenthetical: "Parenthetical", dialogue: "Dialogue", transition: "Transition",
  shot: "Shot", general: "General Text", section: "Section", synopsis: "Synopsis",
  note: "Note", "page-break": "Page Break",
};

export const ELEMENT_CYCLE: ScreenplayElementType[] = ["action", "character", "scene-heading", "transition", "shot"];
export const SCENE_PREFIXES = ["INT.", "EXT.", "INT./EXT.", "EXT./INT.", "I/E.", "EST."];
export const TIMES_OF_DAY = ["DAY", "NIGHT", "MORNING", "AFTERNOON", "EVENING", "DAWN", "DUSK", "CONTINUOUS", "LATER", "MOMENTS LATER", "SAME"];
export const COMMON_TRANSITIONS = ["CUT TO:", "SMASH CUT TO:", "MATCH CUT TO:", "DISSOLVE TO:", "FADE IN:", "FADE OUT.", "FADE TO BLACK.", "INTERCUT:", "BACK TO:"];
export const COMMON_SHOTS = ["CLOSE ON:", "ANGLE ON", "INSERT:", "POV:", "WIDE SHOT:", "ESTABLISHING SHOT:"];
const COMMITTED_SCENE_PREFIX = /^(?:INT\.\/EXT\.|EXT\.\/INT\.|INT\.|EXT\.|I\/E\.|EST\.)(?:\s|$)/iu;

const SCENE_PATTERN = /^(?:INT\.|EXT\.|INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.|I\/E\.|EST\.)\s*/iu;
const CHARACTER_EXTENSION_PATTERN = /\(([^)]*)\)/gu;
const STRUCTURAL_MARKER = /^\/\*\s*OLUKOTAN:([a-z-]+)\s*\*\/$/i;
const SCENE_ID_MARKER = /^\/\*\s*OLUKOTAN:SCENE-ID:([^*]+)\*\/$/i;
const REVISION_MARKER = /^\/\*\s*OLUKOTAN:REV:([^*]+)\*\/$/i;
const TAGS_MARKER = /^\/\*\s*OLUKOTAN:TAGS:(\[.*\])\s*\*\/$/i;
const REVISION_RUNS_MARKER = /^\/\*\s*OLUKOTAN:REVRUNS:(\[.*\])\s*\*\/$/i;
const FORMAT_MARKER = /^\/\*\s*OLUKOTAN:FMT:(\{[^*]*\})\s*\*\/$/i;
const ANCHOR_MARKER = /^\/\*\s*OLUKOTAN:ID:([\w-]+)(?::BM:([\w-]+))?\s*\*\/$/i;

function id() {
  return globalThis.crypto?.randomUUID?.() ?? `element-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function createElement(type: ScreenplayElementType, text = "", metadata?: ScreenplayElement["metadata"]): ScreenplayElement {
  return { id: id(), type, text: normalizeElementText(type, text), ...(metadata ? { metadata } : {}) };
}

export function normalizeElementText(type: ScreenplayElementType, text: string): string {
  const clean = text.replace(/\r?\n/g, " ");
  if (["scene-heading", "character", "transition", "shot"].includes(type)) return clean.toLocaleUpperCase("en-GB");
  if (type === "parenthetical") {
    if (!clean) return "";
    const inner = clean.replace(/^\(/, "").replace(/\)$/, "");
    return `(${inner})`;
  }
  return clean;
}

export function normalizedCursorPosition(type: ScreenplayElementType, rawText: string, cursor: number): number {
  if (["scene-heading", "character", "transition", "shot"].includes(type)) {
    return rawText.slice(0, cursor).toLocaleUpperCase("en-GB").length;
  }
  if (type === "parenthetical") return Math.max(1, Math.min(normalizeElementText(type, rawText).length - 1, cursor + (rawText.startsWith("(") ? 0 : 1)));
  return cursor;
}

export function parseCharacter(text: string) {
  const normalized = normalizeElementText("character", text);
  const firstExtension = normalized.indexOf("(");
  const name = (firstExtension >= 0 ? normalized.slice(0, firstExtension) : normalized).trim();
  const extensions = [...normalized.matchAll(CHARACTER_EXTENSION_PATTERN)].map((match) => match[1].trim()).filter(Boolean);
  return { name, extensions, extension: extensions[0] };
}

export function characterCueText(name: string, extensions: string[]) {
  return [name.trim().toLocaleUpperCase("en-GB"), ...extensions.map((extension) => `(${extension.trim().toLocaleUpperCase("en-GB")})`)].filter(Boolean).join(" ");
}

// Bold/italic/underline markers never change what an element is.
export function isSceneHeading(text: string) { return SCENE_PATTERN.test(visibleText(text).trim()); }
export function isTransition(text: string) { return COMMON_TRANSITIONS.includes(visibleText(text).trim().toLocaleUpperCase("en-GB")); }
export function isShot(text: string) {
  const upper = text.trim().toLocaleUpperCase("en-GB");
  return COMMON_SHOTS.some((shot) => upper === shot || upper.startsWith(`${shot} `));
}

export function isLikelyCharacter(text: string, knownCharacters: string[] = [], explicit = false): boolean {
  const upper = text.trim().toLocaleUpperCase("en-GB");
  if (!upper || upper.length > 42 || /[.!?:]$/.test(upper)) return false;
  const parsed = parseCharacter(upper);
  if (knownCharacters.some((name) => name === parsed.name)) return true;
  if (explicit) return /^[\p{L}\p{M}' -]{1,32}(?:\s+\([^)]+\))*$/u.test(upper);
  return text === upper && parseCharacter(upper).name.split(/\s+/u).length <= 3 && /^[\p{Lu}\p{M}' -]+(?:\s+\([^)]+\))*$/u.test(upper);
}

export function detectElementType(text: string, options: { knownCharacters?: string[]; afterAction?: boolean; explicitCharacter?: boolean } = {}): ScreenplayElementType {
  const trimmed = text.trim();
  if (isSceneHeading(trimmed)) return "scene-heading";
  if (isTransition(trimmed)) return "transition";
  if (/^\(.*\)$/u.test(trimmed)) return "parenthetical";
  if (isShot(trimmed)) return "shot";
  if (options.afterAction && isLikelyCharacter(trimmed, options.knownCharacters, options.explicitCharacter)) return "character";
  return "action";
}

export function getNextElementType(context: TransitionContext): ScreenplayElementType {
  if (context.isElementEmpty) {
    if (context.currentType === "action") return "character";
    if (["character", "dialogue", "scene-heading"].includes(context.currentType)) return "action";
    if (context.currentType === "parenthetical") return "dialogue";
  }
  switch (context.currentType) {
    case "scene-heading": return "action";
    case "character": return "dialogue";
    case "parenthetical": return "dialogue";
    case "dialogue": return "action";
    case "transition": return "scene-heading";
    case "shot": return "action";
    default: return "action";
  }
}

export function getTabElementType(current: ScreenplayElement, previous?: ScreenplayElement, shift = false): ScreenplayElementType {
  if (!current.text && current.type === "dialogue") return previous?.type === "character" ? "parenthetical" : "action";
  if (current.type === "character" && current.text && !shift) return "parenthetical";
  const cycleIndex = ELEMENT_CYCLE.indexOf(current.type);
  const index = cycleIndex < 0 ? 0 : (cycleIndex + (shift ? -1 : 1) + ELEMENT_CYCLE.length) % ELEMENT_CYCLE.length;
  return ELEMENT_CYCLE[index];
}

export function collectKnownCharacters(elements: ScreenplayElement[]): string[] {
  return [...new Set(elements.filter((element) => element.type === "character").map((element) => parseCharacter(element.text).name).filter(Boolean))];
}

export function collectSceneLocations(elements: ScreenplayElement[]): string[] {
  return [...new Set(elements.filter((element) => element.type === "scene-heading").map((element) => element.text.replace(SCENE_PATTERN, "").split(/\s+-\s+/u)[0]?.trim()).filter(Boolean))];
}

export function updateElementText(elements: ScreenplayElement[], index: number, rawText: string, _explicitCharacter = false): EditResult {
  const current = elements[index];
  let type = current.type;
  // Typing edits text only. Action-to-Character (or any other structural
  // transition) belongs to an explicit commit event such as Enter, Tab,
  // autocomplete acceptance, a shortcut, or the element selector.
  if (type === "action" && COMMITTED_SCENE_PREFIX.test(visibleText(rawText).trimStart())) type = "scene-heading";
  else if (type === "dialogue" && rawText.trimStart().startsWith("(")) type = "parenthetical";
  const text = normalizeElementText(type, rawText);
  const metadata = type === "character" ? (() => { const value = parseCharacter(text); return { ...current.metadata, characterName: value.name, characterExtension: value.extension, characterExtensions: value.extensions }; })() : current.metadata;
  const next = elements.map((element, position) => position === index ? { ...element, type, text, metadata } : element);
  return { elements: next, activeIndex: index, cursorPosition: normalizedCursorPosition(type, rawText, rawText.length) };
}

export function applyEnter(elements: ScreenplayElement[], index: number, cursorPosition: number): EditResult {
  const current = elements[index];
  const knownCharacters = collectKnownCharacters(elements);
  const characterName = parseCharacter(current.text).name;
  const exactStandaloneKnownCharacter = current.text.trim().toLocaleUpperCase("en-GB") === characterName && knownCharacters.includes(characterName);
  if (current.type === "action" && exactStandaloneKnownCharacter) {
    const parsed = parseCharacter(current.text);
    const character = { ...current, type: "character" as const, text: normalizeElementText("character", current.text), metadata: { ...current.metadata, characterName: parsed.name, characterExtension: parsed.extension, characterExtensions: parsed.extensions } };
    const dialogue = createElement("dialogue");
    const next = [...elements]; next.splice(index, 1, character, dialogue);
    return { elements: next, activeIndex: index + 1, cursorPosition: 0 };
  }
  // cursorPosition is a visible-text offset; split without breaking emphasis markers.
  const [before, after] = splitFormatted(current.text, cursorPosition);
  const semanticallyEmpty = current.type === "parenthetical" ? !current.text.replace(/[()]/g, "").trim() : !current.text.trim();
  const nextType = getNextElementType({ currentType: current.type, currentText: current.text,
    previousType: elements[index - 1]?.type, previousText: elements[index - 1]?.text,
    nextType: elements[index + 1]?.type, knownCharacters, cursorPosition, isElementEmpty: semanticallyEmpty });
  if (semanticallyEmpty) {
    const replacement = { ...current, type: nextType, text: "", metadata: undefined };
    const next = [...elements]; next[index] = replacement;
    return { elements: next, activeIndex: index, cursorPosition: 0 };
  }
  const next = [...elements];
  next[index] = { ...current, text: before };
  next.splice(index + 1, 0, createElement(after ? current.type : nextType, after));
  return { elements: next, activeIndex: index + 1, cursorPosition: 0 };
}

export function applyTab(elements: ScreenplayElement[], index: number, shift = false): EditResult {
  const current = elements[index];
  const type = getTabElementType(current, elements[index - 1], shift);
  if (current.type === "character" && current.text && !shift) {
    const next = [...elements]; next.splice(index + 1, 0, createElement("parenthetical", "()"));
    return { elements: next, activeIndex: index + 1, cursorPosition: 1 };
  }
  const next = [...elements]; next[index] = { ...current, type, text: normalizeElementText(type, current.text) };
  return { elements: next, activeIndex: index, cursorPosition: type === "parenthetical" ? 1 : next[index].text.length };
}

function elementFromLine(type: ScreenplayElementType, text: string): ScreenplayElement {
  const sceneNumber = type === "scene-heading" ? text.match(/\s+#([^#]+)#\s*$/u)?.[1] : undefined;
  const cleanText = sceneNumber ? text.replace(/\s+#[^#]+#\s*$/u, "") : text;
  const element = createElement(type, cleanText);
  if (type === "character") {
    const parsed = parseCharacter(element.text);
    element.metadata = { characterName: parsed.name, characterExtension: parsed.extension, characterExtensions: parsed.extensions };
  }
  if (type === "scene-heading") {
    if (sceneNumber) element.metadata = { sceneNumber };
  }
  return element;
}

export function parseFountain(source: string): ScreenplayDocument {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const preamble: string[] = [];
  // Fountain title page: key/value lines (with indented continuations) up to the first blank line.
  if (lines.length && /^[A-Za-z][A-Za-z ]*:/u.test(lines[0]) && !isTransition(lines[0].trim())) {
    while (lines.length && lines[0].trim()) preamble.push(lines.shift()!);
    while (lines.length && !lines[0].trim()) lines.shift();
  }
  const elements: ScreenplayElement[] = [];
  let marker: ScreenplayElementType | undefined;
  let pendingSceneId: string | undefined;
  let expectingDialogue = false;
  let pendingRevision: string | undefined;
  let pendingRevisionRuns: [number, number, string][] | undefined;
  let pendingTags: [number, number, string][] | undefined;
  let pendingFormat: NonNullable<ScreenplayElement["metadata"]>["format"] | undefined;
  let pendingAnchor: { id: string; bookmark?: string } | undefined;
  let dualGroup: string | undefined;
  const push = (element: ScreenplayElement) => {
    if (pendingRevision) { element.metadata = { ...element.metadata, revisionSet: pendingRevision }; pendingRevision = undefined; }
    if (pendingRevisionRuns) { element.metadata = { ...element.metadata, revisionRuns: pendingRevisionRuns }; pendingRevisionRuns = undefined; }
    if (pendingTags) { element.metadata = { ...element.metadata, tags: pendingTags }; pendingTags = undefined; }
    if (pendingFormat) { element.metadata = { ...element.metadata, format: pendingFormat }; pendingFormat = undefined; }
    if (pendingAnchor) { element.id = pendingAnchor.id; element.metadata = { ...element.metadata, anchor: true, ...(pendingAnchor.bookmark ? { bookmark: pendingAnchor.bookmark } : {}) }; pendingAnchor = undefined; }
    if (dualGroup && ["character", "parenthetical", "dialogue"].includes(element.type)) element.metadata = { ...element.metadata, dualDialogueGroupId: dualGroup };
    elements.push(element);
  };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]; const line = raw.trim();
    if (!line) { expectingDialogue = false; dualGroup = undefined; continue; }
    const tagsMarker = line.match(TAGS_MARKER);
    if (tagsMarker) {
      try {
        const parsed = JSON.parse(tagsMarker[1]) as unknown;
        if (Array.isArray(parsed)) pendingTags = parsed.filter((tag): tag is [number, number, string] => Array.isArray(tag) && typeof tag[0] === "number" && typeof tag[1] === "number" && typeof tag[2] === "string");
      } catch { /* ignore a damaged marker */ }
      continue;
    }
    const runsMarker = line.match(REVISION_RUNS_MARKER);
    if (runsMarker) {
      try {
        const parsed = JSON.parse(runsMarker[1]) as unknown;
        if (Array.isArray(parsed)) pendingRevisionRuns = parsed.filter((run): run is [number, number, string] => Array.isArray(run) && typeof run[0] === "number" && typeof run[1] === "number" && typeof run[2] === "string");
      } catch { /* ignore a damaged marker */ }
      continue;
    }
    const revisionMarker = line.match(REVISION_MARKER);
    if (revisionMarker) { pendingRevision = revisionMarker[1].trim(); continue; }
    const anchorMarker = line.match(ANCHOR_MARKER);
    if (anchorMarker) { pendingAnchor = { id: anchorMarker[1], bookmark: anchorMarker[2] }; continue; }
    const formatMarker = line.match(FORMAT_MARKER);
    if (formatMarker) { try { pendingFormat = JSON.parse(formatMarker[1]); } catch { /* ignore a damaged marker */ } continue; }
    const sceneIdMarker = line.match(SCENE_ID_MARKER);
    if (sceneIdMarker) { pendingSceneId = sceneIdMarker[1].trim(); continue; }
    const marked = line.match(STRUCTURAL_MARKER);
    if (marked) { marker = marked[1] as ScreenplayElementType; continue; }
    if (marker) { push(elementFromLine(marker, line.replace(/^!/u, ""))); marker = undefined; expectingDialogue = false; continue; }
    if (line === "===") { push(createElement("page-break")); expectingDialogue = false; continue; }
    if (line.startsWith("[[") && line.endsWith("]]")) { push(createElement("note", line.slice(2, -2))); continue; }
    if (line.startsWith("#")) { push(createElement("section", line.replace(/^#+\s*/u, ""))); continue; }
    if (line.startsWith("=")) { push(createElement("synopsis", line.replace(/^=\s*/u, ""))); continue; }
    if (line.startsWith("!")) { push(createElement("action", line.slice(1))); expectingDialogue = false; continue; }
    if (isSceneHeading(line.replace(/^\./u, ""))) {
      const scene = elementFromLine("scene-heading", line.replace(/^\./u, ""));
      scene.metadata = { ...scene.metadata, sceneId: pendingSceneId }; pendingSceneId = undefined;
      push(scene); expectingDialogue = false; continue;
    }
    if (line.startsWith(">") || isTransition(line)) { push(createElement("transition", line.replace(/^>\s*/u, ""))); expectingDialogue = false; continue; }
    if (expectingDialogue) {
      if (/^\(.*\)$/u.test(line)) push(createElement("parenthetical", line));
      else push(createElement("dialogue", line));
      continue;
    }
    const next = lines[i + 1]?.trim();
    const dualCue = /\s*\^$/u.test(line);
    const cueLine = line.replace(/\s*\^$/u, "");
    if ((isLikelyCharacter(cueLine, [], false) || line.startsWith("@")) && next && !isSceneHeading(cueLine) && !isTransition(cueLine)) {
      if (dualCue) {
        // Fountain dual dialogue: "^" on the second cue pairs it with the previous speech.
        let start = elements.length - 1;
        while (start >= 0 && ["parenthetical", "dialogue"].includes(elements[start].type)) start--;
        const group = (start >= 0 && elements[start].type === "character" && elements[start].metadata?.dualDialogueGroupId) || `dual-${id()}`;
        for (let k = Math.max(start, 0); k < elements.length; k++) if (["character", "parenthetical", "dialogue"].includes(elements[k].type)) elements[k].metadata = { ...elements[k].metadata, dualDialogueGroupId: group };
        dualGroup = group;
      }
      push(elementFromLine("character", cueLine.replace(/^@/u, ""))); expectingDialogue = true; continue;
    }
    push(createElement("action", line));
  }
  if (!elements.length) push(createElement("scene-heading"));
  return { preamble: preamble.join("\n").trimEnd(), elements };
}

function fountainText(element: ScreenplayElement, dualSecond = false): string {
  const revision = (element.metadata?.revisionSet ? `/* OLUKOTAN:REV:${element.metadata.revisionSet} */\n` : "")
    + (element.metadata?.revisionRuns?.length ? `/* OLUKOTAN:REVRUNS:${JSON.stringify(element.metadata.revisionRuns).replace(/\*\//gu, "* /")} */\n` : "")
    + (element.metadata?.tags?.length ? `/* OLUKOTAN:TAGS:${JSON.stringify(element.metadata.tags).replace(/\*\//gu, "* /")} */\n` : "");
  const format = element.metadata?.format && Object.keys(element.metadata.format).length ? `/* OLUKOTAN:FMT:${JSON.stringify(element.metadata.format)} */\n` : "";
  const anchor = element.metadata?.anchor || element.metadata?.bookmark ? `/* OLUKOTAN:ID:${element.id}${element.metadata.bookmark ? `:BM:${element.metadata.bookmark}` : ""} */\n` : "";
  return anchor + revision + format + fountainBody(element, dualSecond);
}

function fountainBody(element: ScreenplayElement, dualSecond: boolean): string {
  switch (element.type) {
    case "scene-heading": return `${element.metadata?.sceneId ? `/* OLUKOTAN:SCENE-ID:${element.metadata.sceneId} */\n` : ""}${normalizeElementText(element.type, element.text)}${element.metadata?.sceneNumber ? ` #${element.metadata.sceneNumber}#` : ""}`;
    case "character": {
      // Cues Fountain wouldn't recognise on its own (e.g. "EMPLOYEE 1") are forced with "@" so they stay characters.
      const cue = normalizeElementText(element.type, element.text);
      return `${isLikelyCharacter(cue) ? "" : "@"}${cue}${dualSecond ? " ^" : ""}`;
    }
    case "parenthetical": return normalizeElementText(element.type, element.text);
    case "transition": return `>${normalizeElementText(element.type, element.text)}`;
    case "action": return (isSceneHeading(element.text) || isTransition(element.text) || isLikelyCharacter(element.text)) ? `!${element.text}` : element.text;
    case "section": return `# ${element.text}`;
    case "synopsis": return `= ${element.text}`;
    case "note": return `[[${element.text}]]`;
    case "page-break": return "===";
    case "shot": return `/* OLUKOTAN:shot */\n${normalizeElementText(element.type, element.text)}`;
    case "general": return `/* OLUKOTAN:general */\n${element.text}`;
    default: return element.text;
  }
}

export function serializeFountain(document: ScreenplayDocument): string {
  const body = document.elements.filter((element) => element.text || element.type === "page-break").map((element, index, all) => {
    const previous = all[index - 1];
    const closeDialogue = ["parenthetical", "dialogue"].includes(element.type) && previous && ["character", "parenthetical", "dialogue"].includes(previous.type);
    const group = element.type === "character" ? element.metadata?.dualDialogueGroupId : undefined;
    const dualSecond = !!group && all.slice(0, index).some((other) => other.type === "character" && other.metadata?.dualDialogueGroupId === group);
    return `${index && !closeDialogue ? "\n" : ""}${fountainText(element, dualSecond)}`;
  }).join("\n");
  return `${document.preamble ? `${document.preamble}\n\n` : ""}${body}${body ? "\n" : ""}`;
}

export function screenplayPasteElements(text: string): ScreenplayElement[] {
  const parsed = parseFountain(text);
  return parsed.elements.length ? parsed.elements : [createElement("action", text)];
}
