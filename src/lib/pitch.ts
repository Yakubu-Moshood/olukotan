import { castOrder, displayName } from "./profolio";
import { plainText } from "./story-idea";
import { outlines } from "./structure";
import { asMain, cardsIn, containerLabel, containersFor } from "./story-wall";
import { zip } from "./exporters";
import type { PitchBible, PitchComp, PitchPack, ProfolioCharacter, ProjectData } from "../types";

/**
 * Pitch Pack: the documents a writer sends out (one-sheet, synopsis, treatment, pitch deck), filled from their own
 * words in the earlier stages and edited freely. Nothing is written for them; missing pieces are flagged, not filled.
 */
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function emptyContact() { return { name: "", company: "", email: "", phone: "", website: "" }; }

/** A new pitch, gathered from Story Idea, the Story Wall and Structure. */
export function startPitch(data: ProjectData, projectTitle: string, now = new Date().toISOString()): PitchPack {
  const synopsis = gather.synopsis(data);
  return {
    schemaVersion: 1, title: gather.title(data, projectTitle), logline: gather.logline(data), genre: gather.genre(data), formatLength: gather.formatLength(data),
    comps: [], compsLine: "", whyNow: "", audience: "", aboutWriter: "", contact: emptyContact(),
    oneSheetSynopsis: shortSynopsis(synopsis), synopsis, treatment: data.structure ? treatmentFromStructure(data) : treatmentFromWall(data),
    images: [], deckSkip: [], updatedAt: now,
  };
}

/** Where each pitch field can be refilled from (the writer's own words in an earlier stage). */
export const gather = {
  title: (data: ProjectData, projectTitle: string) => data.idea?.workingTitle.trim() || projectTitle,
  logline: (data: ProjectData) => data.idea?.logline.trim() || data.storyWall?.logline?.trim() || "",
  genre: (data: ProjectData) => data.idea?.genre.trim() || "",
  formatLength: (data: ProjectData) => {
    const wall = data.storyWall; if (!wall) return "";
    const episodes = containersFor(asMain(wall)).filter((item) => item.kind === "episode").length;
    return [wall.format, episodes ? `${episodes} episodes` : "", wall.runtimeTarget].filter(Boolean).join(", ");
  },
  synopsis: (data: ProjectData) => plainText(data.idea?.synopsis ?? "").trim(),
};

/** The first paragraph(s) of the synopsis, up to about 120 words, for the one-sheet. */
export function shortSynopsis(text: string, words = 120): string {
  const out: string[] = []; let count = 0;
  for (const paragraph of text.split(/\n\s*\n/u).map((item) => item.trim()).filter(Boolean)) {
    const n = paragraph.split(/\s+/u).length;
    if (out.length && count + n > words) break;
    out.push(paragraph); count += n;
    if (count >= words) break;
  }
  return out.join("\n\n");
}

/** A treatment draft from the writer's Structure beats, in order, under their act/section headings. */
export function treatmentFromStructure(data: ProjectData): string {
  const structure = data.structure; if (!structure) return "";
  const lines: string[] = [];
  for (const item of outlines(structure)) {
    const written = item.outline.beats.filter((beat) => beat.text.trim());
    if (!written.length) continue;
    if (structure.mode === "series") lines.push(`# ${item.label}`);
    let group: string | undefined;
    for (const beat of written) {
      if (structure.mode === "film" && beat.group && beat.group !== group) { group = beat.group; lines.push(`# ${group}`); }
      lines.push(beat.text.trim());
    }
  }
  return lines.join("\n\n");
}

/** A treatment draft from the Story Wall cards, episode by episode, in their order on the wall. */
export function treatmentFromWall(data: ProjectData): string {
  const wall = data.storyWall; if (!wall) return "";
  const lines: string[] = [];
  for (const container of containersFor(asMain(wall))) {
    const cards = cardsIn(asMain(wall), container.id).filter((card) => card.kind !== "note");
    if (!cards.length) continue;
    lines.push(`# ${containerLabel(container)}`);
    for (const card of cards) lines.push(plainText(card.description).trim() || card.shortTitle);
  }
  return lines.join("\n\n");
}

/** Characters in the pitch: the writer's choice, or the main characters. */
export function pitchCharacters(pitch: PitchPack, data: ProjectData): ProfolioCharacter[] {
  const profolio = data.profolio; if (!profolio) return [];
  const cast = castOrder(profolio).filter((item) => item.name.trim());
  return pitch.characterIds ? cast.filter((item) => pitch.characterIds!.includes(item.id)) : cast.filter((item) => item.importance === "Main");
}
/** One line about a character, from their own profile. */
export function characterLine(item: ProfolioCharacter): string {
  const bits = [item.concept.trim(), item.goal.trim() && `Wants: ${item.goal.trim()}`].filter(Boolean);
  return bits.length ? bits.join(" ") : [item.age.trim(), item.occupation.trim(), item.personality.trim()].filter(Boolean).join(", ");
}
export { displayName };

/** What the pitch still needs, said plainly. Nothing is filled in. */
export function missing(pitch: PitchPack, data: ProjectData, doc: "one-sheet" | "synopsis" | "treatment" | "deck"): string[] {
  const out: string[] = [];
  const need = (ok: unknown, text: string) => { if (!ok) out.push(text); };
  need(pitch.title.trim(), "No title yet.");
  if (doc !== "treatment") need(pitch.logline.trim(), "No logline yet. Add one in Story Idea or under Pitch details.");
  if (doc === "one-sheet" || doc === "deck") {
    need(pitch.genre.trim(), "No genre yet.");
    need(pitch.formatLength.trim(), "No format and length yet (e.g. \"Limited series, 6 × 50 min\").");
    need(pitch.oneSheetSynopsis.trim(), "No short synopsis yet.");
    need(pitchCharacters(pitch, data).length, "No characters yet. Build them in Profolio.");
    need(pitch.contact.name.trim() && (pitch.contact.email.trim() || pitch.contact.phone.trim()), "No contact details yet.");
  }
  if (doc === "synopsis") need(pitch.synopsis.trim(), "No synopsis yet. Write one in Story Idea's Synopsis tab or here.");
  if (doc === "treatment") need(pitch.treatment.trim(), "No treatment yet. Build a draft from your Structure beats or Story Wall cards, then write it up.");
  if (doc === "deck") {
    need(pitch.whyNow.trim(), "No \"Why this story, why now\" yet.");
    need(pitch.images.some((image) => image.kind === "tone"), "No tone and look images yet.");
    need(pitch.comps.length, "No comparable titles yet.");
    need(pitch.audience.trim(), "No audience and platform yet.");
    need(pitch.aboutWriter.trim(), "Nothing about the writer or team yet.");
  }
  return out;
}

// ——— Pitch deck slides ———
export type SlideId = "title" | "logline" | "why" | "tone" | "characters" | "story" | "episodes" | "comps" | "audience" | "team";
export const SLIDES: { id: SlideId; label: string }[] = [
  { id: "title", label: "Title" }, { id: "logline", label: "Logline" }, { id: "why", label: "Why this story, why now" }, { id: "tone", label: "Tone and look" },
  { id: "characters", label: "Characters" }, { id: "story", label: "The story" }, { id: "episodes", label: "Episodes" }, { id: "comps", label: "Comparable titles" },
  { id: "audience", label: "Audience and platform" }, { id: "team", label: "About the writer / team" },
];
/** Episode summaries for the deck: the writer's own episode beats, or nothing. */
export function episodeSummaries(data: ProjectData): { label: string; text: string }[] {
  const structure = data.structure;
  if (structure?.mode === "series") {
    return structure.episodes.map((episode) => ({ label: episode.label, text: episode.outline.beats.map((beat) => beat.text.trim()).filter(Boolean).join(" ") })).filter((item) => item.text);
  }
  return [];
}
/** Slides that have something to show and that the writer hasn't left out. */
export function deckSlides(pitch: PitchPack, data: ProjectData): SlideId[] {
  const has: Record<SlideId, boolean> = {
    title: true, logline: Boolean(pitch.logline.trim()), why: Boolean(pitch.whyNow.trim()), tone: pitch.images.some((image) => image.kind === "tone" || image.kind === "reference"),
    characters: pitchCharacters(pitch, data).length > 0, story: Boolean(pitch.oneSheetSynopsis.trim() || pitch.synopsis.trim()), episodes: episodeSummaries(data).length > 0,
    comps: pitch.comps.length > 0 || Boolean(pitch.compsLine.trim()), audience: Boolean(pitch.audience.trim()), team: Boolean(pitch.aboutWriter.trim() || pitch.contact.name.trim()),
  };
  return SLIDES.map((slide) => slide.id).filter((id) => has[id] && !pitch.deckSkip.includes(id));
}

// ——— Word export ———
const esc = (value: string) => value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
export type DocBlock = { kind: "title" | "subtitle" | "h" | "p" | "label" | "break"; text?: string };
/** A simple, clean Word document (Arial 11pt) from headings and paragraphs. */
export function docxFrom(blocks: DocBlock[]): Uint8Array {
  const run = (text: string, props = "") => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>${props}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  const body = blocks.map((block) => {
    const text = block.text ?? "";
    if (block.kind === "break") return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (block.kind === "title") return `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>${run(text, '<w:b/><w:sz w:val="44"/>')}</w:p>`;
    if (block.kind === "subtitle") return `<w:p><w:pPr><w:spacing w:after="240"/></w:pPr>${run(text, '<w:color w:val="666666"/><w:sz w:val="22"/>')}</w:p>`;
    if (block.kind === "h") return `<w:p><w:pPr><w:spacing w:before="280" w:after="100"/></w:pPr>${run(text.toUpperCase(), '<w:b/><w:color w:val="BD4D31"/><w:sz w:val="22"/>')}</w:p>`;
    if (block.kind === "label") return `<w:p><w:pPr><w:spacing w:after="60"/></w:pPr>${run(text, '<w:b/><w:sz w:val="22"/>')}</w:p>`;
    return text.split(/\n/u).map((line) => `<w:p><w:pPr><w:spacing w:after="160" w:line="300" w:lineRule="auto"/></w:pPr>${run(line, '<w:sz w:val="22"/>')}</w:p>`).join("");
  }).join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;
  return zip({
    "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": document,
  });
}
/** Treatment text into blocks: "# " lines are headings, blank lines separate paragraphs. */
export function textBlocks(text: string): DocBlock[] {
  return text.split(/\n\s*\n/u).map((part) => part.trim()).filter(Boolean).map((part) => part.startsWith("# ") ? { kind: "h" as const, text: part.slice(2).trim() } : { kind: "p" as const, text: part });
}
export function contactLine(pitch: PitchPack): string {
  const c = pitch.contact; return [c.name, c.company, c.email, c.phone, c.website].map((item) => item.trim()).filter(Boolean).join(" · ");
}
export function documentBlocks(pitch: PitchPack, data: ProjectData, doc: "one-sheet" | "synopsis" | "treatment"): DocBlock[] {
  const header: DocBlock[] = [{ kind: "title", text: pitch.title || "Untitled" }, { kind: "subtitle", text: [doc === "one-sheet" ? "" : doc === "synopsis" ? "Synopsis" : "Treatment", pitch.genre, pitch.formatLength].filter(Boolean).join(" · ") || " " }];
  const contact = contactLine(pitch);
  if (doc === "synopsis") return [...header, ...(pitch.logline ? [{ kind: "label" as const, text: pitch.logline }] : []), ...textBlocks(pitch.synopsis), ...(contact ? [{ kind: "h" as const, text: "Contact" }, { kind: "p" as const, text: contact }] : [])];
  if (doc === "treatment") return [...header, ...textBlocks(pitch.treatment), ...(contact ? [{ kind: "h" as const, text: "Contact" }, { kind: "p" as const, text: contact }] : [])];
  const cast = pitchCharacters(pitch, data);
  return [...header,
    ...(pitch.logline ? [{ kind: "h" as const, text: "Logline" }, { kind: "p" as const, text: pitch.logline }] : []),
    ...(pitch.oneSheetSynopsis ? [{ kind: "h" as const, text: "Synopsis" }, ...textBlocks(pitch.oneSheetSynopsis)] : []),
    ...(cast.length ? [{ kind: "h" as const, text: "Characters" }, ...cast.map((item) => ({ kind: "p" as const, text: `${displayName(item)}${item.role ? ` (${item.role})` : ""}${characterLine(item) ? `: ${characterLine(item)}` : ""}` }))] : []),
    ...(pitch.compsLine || pitch.comps.length ? [{ kind: "h" as const, text: "Comparable titles" }, { kind: "p" as const, text: pitch.compsLine || compsText(pitch.comps) }] : []),
    ...(contact ? [{ kind: "h" as const, text: "Contact" }, { kind: "p" as const, text: contact }] : []),
  ];
}
export function compsText(comps: PitchComp[]): string { return comps.map((comp) => `${comp.title}${comp.year ? ` (${comp.year})` : ""}`).join(", "); }

// ——— Comparable titles ———
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
interface WikiPage { title: string; description?: string; fullurl?: string; index?: number }
const kindOf = (description = "") => /\b(television|tv|web) (series|show|drama|miniseries)|\bseries\b|\bminiseries\b|\bsoap opera\b|\btelenovela\b/iu.test(description) ? "Series" : /\bfilm\b|\bmovie\b/iu.test(description) ? "Film" : undefined;
const yearOf = (text = "") => text.match(/\b(19[2-9]\d|20\d\d)\b/u)?.[1];
const bareTitle = (title: string) => title.replace(/\s*\([^)]*\)\s*$/u, "").trim();
const norm = (title: string) => bareTitle(title).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Films and series on Wikipedia matching the query (free, no key). Only film/TV pages are returned. */
export async function searchTitles(query: string, fetchImpl: FetchLike = fetch, limit = 10): Promise<PitchComp[]> {
  if (!query.trim()) return [];
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=${limit * 2}&gsrsearch=${encodeURIComponent(query.trim())}&prop=description%7Cinfo&inprop=url`;
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Wikipedia search failed (${response.status}).`);
  const json = await response.json() as { query?: { pages?: Record<string, WikiPage> } };
  const pages = Object.values(json.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return pages.filter((page) => kindOf(page.description) || /\((film|tv series|.*series|miniseries)\)$/iu.test(page.title)).slice(0, limit).map((page) => ({
    id: uid("comp"), title: bareTitle(page.title), year: yearOf(page.description) ?? yearOf(page.title), kind: kindOf(page.description) ?? (/series/iu.test(page.title) ? "Series" : "Film"),
    description: page.description, url: page.fullurl, source: "search" as const, confirmed: true,
  }));
}

/** Check an AI suggestion against Wikipedia: confirmed only when a film/series page has the same title (and year, if given). */
export async function confirmTitle(comp: PitchComp, fetchImpl: FetchLike = fetch): Promise<PitchComp> {
  try {
    const found = await searchTitles(`${comp.title} ${comp.year ?? ""}`, fetchImpl, 8);
    const match = found.find((item) => norm(item.title) === norm(comp.title) && (!comp.year || !item.year || item.year === comp.year));
    return match ? { ...comp, confirmed: true, url: match.url, description: match.description ?? comp.description, kind: comp.kind ?? match.kind, year: comp.year ?? match.year } : { ...comp, confirmed: false };
  } catch { return { ...comp, confirmed: false }; }
}

export type CompsRegion = "nollywood" | "international" | "both";
export function compsPrompt(region: CompsRegion, recent: boolean): string {
  return [
    "You help a screenwriter find real, existing comparable titles (\"comps\") for their pitch. Never invent a title: only name films or series you are sure exist, with their correct release year.",
    region === "nollywood" ? "Suggest Nollywood and other African films and series." : region === "international" ? "Suggest international (non-African) films and series." : "Suggest a mix of Nollywood/African and international films and series.",
    recent ? "Prefer titles released in the last 10 years." : "Any period is fine, but prefer well-known titles.",
    "Prefer successful titles with a similar audience, tone or premise; avoid huge outliers. Give 6 to 10.",
    'Reply with JSON only: {"titles":[{"title":"…","year":"YYYY","type":"Film|Series","why":"one short line on what is similar"}]}',
  ].join("\n");
}
export function compsRequest(pitch: PitchPack): string {
  return [pitch.title && `Title: ${pitch.title}`, pitch.logline && `Logline: ${pitch.logline}`, pitch.genre && `Genre and tone: ${pitch.genre}`, pitch.formatLength && `Format: ${pitch.formatLength}`,
    (pitch.oneSheetSynopsis || pitch.synopsis) && `Synopsis: ${(pitch.oneSheetSynopsis || pitch.synopsis).slice(0, 3000)}`].filter(Boolean).join("\n");
}
export function parseComps(reply: string): PitchComp[] {
  let parsed: unknown;
  try { parsed = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)); } catch { throw new Error("The AI's reply couldn't be read. Try again."); }
  const titles = (parsed as { titles?: unknown }).titles;
  const list = Array.isArray(titles) ? titles.filter((item): item is { title: string; year?: unknown; type?: unknown; why?: unknown } => Boolean(item) && typeof (item as { title?: unknown }).title === "string" && Boolean((item as { title: string }).title.trim())) : [];
  if (!list.length) throw new Error("The AI didn't suggest any titles. Try again.");
  return list.slice(0, 10).map((item) => ({ id: uid("comp"), title: item.title.trim(), year: typeof item.year === "string" || typeof item.year === "number" ? String(item.year).match(/\d{4}/u)?.[0] : undefined,
    kind: item.type === "Series" ? "Series" : item.type === "Film" ? "Film" : undefined, why: typeof item.why === "string" ? item.why.trim() : undefined, source: "ai" as const }));
}
export function newComp(title: string): PitchComp { return { id: uid("comp"), title: title.trim(), source: "manual" }; }

/** "What's missing?" for the pitch: questions only. */
export function pitchGapsPrompt(): string {
  return [
    "You help a screenwriter prepare their own pitch. You never write or rewrite any of it.",
    "Read the pitch and ask up to 6 short, specific questions about what a producer would find unclear or missing: the hook, the stakes, why now, the audience, the comps, the ending.",
    "Use British English. Reply with JSON only: {\"questions\":[\"…\"]}",
  ].join("\n");
}
export function pitchGapsRequest(pitch: PitchPack): string {
  return [compsRequest(pitch), pitch.whyNow && `Why now: ${pitch.whyNow}`, pitch.audience && `Audience and platform: ${pitch.audience}`, (pitch.compsLine || pitch.comps.length) && `Comps: ${pitch.compsLine || compsText(pitch.comps)}`,
    pitch.treatment && `Treatment: ${pitch.treatment.slice(0, 12000)}`].filter(Boolean).join("\n\n");
}
export const newImageId = () => uid("img");

// ——— Series / story bible ———

export function isSeriesProject(data: ProjectData): boolean {
  return data.structure?.mode === "series" || Boolean(data.storyWall && containersFor(asMain(data.storyWall)).some((item) => item.kind === "episode"));
}
export function emptyBible(): PitchBible { return { storyEngine: "", tone: "", themes: "", futureSeasons: "", seasonArc: "", episodes: [], skip: [] }; }

/** The season as one story, from the writer's Structure season beats (series only). */
export function seasonArcFromStructure(data: ProjectData): string {
  const structure = data.structure; if (!structure || structure.mode !== "series") return "";
  return structure.season.beats.filter((beat) => beat.text.trim()).map((beat) => beat.text.trim()).join("\n\n");
}
/** Episode summaries to start from: each episode's Structure beats in order, or its Story Wall cards. */
export function episodesFromStages(data: ProjectData): { id: string; label: string; text: string }[] {
  const structure = data.structure;
  if (structure?.mode === "series" && structure.episodes.length) {
    return structure.episodes.map((episode) => ({ id: episode.id, label: episode.label, text: episode.outline.beats.map((beat) => beat.text.trim()).filter(Boolean).join(" ") }));
  }
  const wall = data.storyWall;
  if (wall) return containersFor(asMain(wall)).filter((item) => item.kind === "episode").map((container) => ({ id: container.id, label: containerLabel(container),
    text: cardsIn(asMain(wall), container.id).filter((card) => card.kind !== "note").map((card) => card.shortTitle.trim() || plainText(card.description).trim()).filter(Boolean).join(". ") }));
  return [];
}

export type BibleSection = "overview" | "engine" | "tone" | "world" | "characters" | "season" | "so-far" | "future" | "themes" | "glossary";
export function bibleSections(series: boolean): { id: BibleSection; label: string }[] {
  return [
    { id: "overview", label: "Overview" }, ...(series ? [{ id: "engine" as const, label: "Story engine" }] : []), { id: "tone", label: "Tone and style" },
    { id: "world", label: "The world" }, { id: "characters", label: "Characters" },
    { id: "season", label: series ? "Season one" : "The story" },
    ...(series ? [{ id: "so-far" as const, label: "Story so far" }, { id: "future" as const, label: "Future seasons" }] : []),
    { id: "themes", label: "Themes" }, { id: "glossary", label: "Glossary" },
  ];
}

/** What each bible section has to show; empty sections are left out of the document. */
export function bibleContent(pitch: PitchPack, data: ProjectData) {
  const bible = pitch.bible ?? emptyBible();
  const world = data.world;
  const series = isSeriesProject(data);
  return {
    series, bible,
    locations: (world?.locations ?? []).filter((item) => item.name.trim()),
    rules: (world?.rules ?? []).filter((item) => item.rule.trim()),
    history: world?.history.trim() ?? "", timeline: (world?.timeline ?? []).filter((item) => item.when.trim() || item.what.trim()),
    glossary: [...(world?.glossary ?? [])].filter((item) => item.term.trim()).sort((a, b) => a.term.localeCompare(b.term)),
    storySoFar: (world?.storySoFar ?? []).filter((item) => item.text.trim()),
    cast: pitchCharacters(pitch, data),
    tone: pitch.images.filter((image) => image.kind === "tone" || image.kind === "reference"),
    episodes: bible.episodes.filter((item) => item.text.trim()),
  };
}

export function bibleHas(pitch: PitchPack, data: ProjectData): Record<BibleSection, boolean> {
  const c = bibleContent(pitch, data);
  return {
    overview: true, engine: Boolean(c.bible.storyEngine.trim()), tone: Boolean(c.bible.tone.trim() || c.tone.length),
    world: Boolean(c.locations.length || c.rules.length || c.history || c.timeline.length), characters: c.cast.length > 0,
    season: Boolean(c.series ? c.bible.seasonArc.trim() || c.episodes.length : pitch.synopsis.trim() || pitch.oneSheetSynopsis.trim()),
    "so-far": c.storySoFar.length > 0, future: Boolean(c.bible.futureSeasons.trim()), themes: Boolean(c.bible.themes.trim()), glossary: c.glossary.length > 0,
  };
}

export function bibleMissing(pitch: PitchPack, data: ProjectData): string[] {
  const has = bibleHas(pitch, data); const series = isSeriesProject(data); const out: string[] = [];
  if (!pitch.logline.trim()) out.push("No logline yet.");
  if (series && !has.engine) out.push("No story engine yet: what keeps producing episodes?");
  if (!has.tone) out.push("No tone and style yet (words or images).");
  if (!has.world) out.push("Nothing from World yet: add locations, rules or history there.");
  if (!has.characters) out.push("No characters yet. Build them in Profolio.");
  if (series && !has.season) out.push("No season arc or episode summaries yet.");
  if (!series && !has.season) out.push("No synopsis yet.");
  if (series && !has.future) out.push("No future seasons yet.");
  if (!has.themes) out.push("No themes yet.");
  return out;
}

/** A character's fuller bible entry, from their Profolio profile (filled fields only). */
export function characterBibleLines(item: ProfolioCharacter): { label: string; value: string }[] {
  const pick: [string, string][] = [["Who they are", item.concept], ["Age", item.age], ["Occupation", item.occupation], ["Personality", item.personality], ["Wants", item.goal],
    ["In the way", item.obstacle], ["Needs", item.need], ["Secret", item.secrets], ["Starts as", item.arcStart], ["Ends as", item.arcEnd]];
  return pick.map(([label, value]) => ({ label, value: value.trim() })).filter((line) => line.value);
}

/** The bible for Word (pictures aren't included in the Word file). */
export function bibleBlocks(pitch: PitchPack, data: ProjectData): DocBlock[] {
  const c = bibleContent(pitch, data); const has = bibleHas(pitch, data);
  const sections = bibleSections(c.series).filter((section) => has[section.id] && !c.bible.skip.includes(section.id));
  const out: DocBlock[] = [{ kind: "title", text: pitch.title || "Untitled" }, { kind: "subtitle", text: [c.series ? "Series bible" : "Story bible", pitch.genre, pitch.formatLength].filter(Boolean).join(" · ") }];
  for (const section of sections) {
    out.push({ kind: "h", text: section.label });
    if (section.id === "overview") { if (pitch.logline) out.push({ kind: "label", text: pitch.logline }); out.push(...textBlocks(pitch.oneSheetSynopsis)); if (pitch.compsLine) out.push({ kind: "p", text: `Comparable titles: ${pitch.compsLine}` }); }
    if (section.id === "engine") out.push(...textBlocks(c.bible.storyEngine));
    if (section.id === "tone") out.push(...textBlocks(c.bible.tone), ...c.tone.filter((image) => image.caption).map((image) => ({ kind: "p" as const, text: `Image: ${image.caption}` })));
    if (section.id === "world") {
      for (const location of c.locations) out.push({ kind: "label", text: `${location.setting ? `${location.setting}. ` : ""}${location.name}` }, ...(location.description ? [{ kind: "p" as const, text: location.description }] : []));
      if (c.rules.length) { out.push({ kind: "label", text: "Rules of the world" }); for (const rule of c.rules) out.push({ kind: "p", text: `${rule.rule}${rule.broken ? ` Broken: ${rule.broken}` : ""}` }); }
      if (c.history) out.push({ kind: "label", text: "History" }, ...textBlocks(c.history));
      for (const event of c.timeline) out.push({ kind: "p", text: `${event.when}: ${event.what}` });
    }
    if (section.id === "characters") for (const item of c.cast) { out.push({ kind: "label", text: `${displayName(item)}${item.role ? ` (${item.role})` : ""}` }); for (const line of characterBibleLines(item)) out.push({ kind: "p", text: `${line.label}: ${line.value}` }); }
    if (section.id === "season") {
      if (c.series) { out.push(...textBlocks(c.bible.seasonArc)); for (const episode of c.episodes) out.push({ kind: "label", text: episode.label }, ...textBlocks(episode.text)); }
      else out.push(...textBlocks(pitch.synopsis || pitch.oneSheetSynopsis));
    }
    if (section.id === "so-far") for (const entry of c.storySoFar) out.push({ kind: "label", text: entry.season }, ...textBlocks(entry.text));
    if (section.id === "future") out.push(...textBlocks(c.bible.futureSeasons));
    if (section.id === "themes") out.push(...textBlocks(c.bible.themes));
    if (section.id === "glossary") for (const term of c.glossary) out.push({ kind: "p", text: `${term.term}${term.language ? ` (${term.language})` : ""}: ${term.meaning}${term.pronunciation ? `. Say: ${term.pronunciation}` : ""}` });
  }
  const contact = contactLine(pitch);
  if (contact) out.push({ kind: "h", text: "Contact" }, { kind: "p", text: contact });
  return out;
}
