import { sceneHeadingParts } from "./screenplay-production";
import type { ScreenplayElement } from "./screenplay-elements";
import type { StoryWall, StoryWorld, WorldLocation } from "../types";

/**
 * World: the places, rules, history and words the story lives in. A working reference for writing, which guides new
 * writers (why each part matters, questions, a worked example, common mistakes) and never fills anything in for them.
 */
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const newId = uid;

export function emptyWorld(now = new Date().toISOString()): StoryWorld {
  return { schemaVersion: 1, locations: [], rules: [], history: "", timeline: [], glossary: [], storySoFar: [], updatedAt: now };
}
export function blankLocation(name = ""): WorldLocation { return { id: uid("loc"), name, setting: "", description: "", notes: "" }; }

/** A location name in a comparable form: "Mama Ngozi's Shop" = "MAMA NGOZI'S SHOP". */
export function locationKey(name: string): string { return name.toLocaleUpperCase("en-GB").replace(/[’']/gu, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/gu, " ").trim(); }
const tokens = (name: string) => locationKey(name).replace(/'S\b/gu, "").split(" ").filter((word) => word.length > 1 && !["THE", "OF", "AND"].includes(word));

/** Where a location is used: script scenes (by heading) and Story Wall cards (by their location / heading field). */
export interface LocationUse { scenes: { index: number; heading: string }[]; cards: { id: string; ref: string; title: string }[] }

function headingLocation(text: string): string | undefined {
  const parts = sceneHeadingParts(text);
  const location = parts.location ?? (parts.intExt ? undefined : text.split(/\s+-\s+/u)[0]);
  return location?.trim() || undefined;
}

export function locationUses(world: StoryWorld, elements: ScreenplayElement[], wall?: StoryWall): Map<string, LocationUse> {
  const byKey = new Map(world.locations.map((location) => [locationKey(location.name), location.id]));
  const uses = new Map<string, LocationUse>(world.locations.map((location) => [location.id, { scenes: [], cards: [] }]));
  elements.forEach((element, index) => {
    if (element.type !== "scene-heading") return;
    const location = headingLocation(element.text); if (!location) return;
    const id = byKey.get(locationKey(location)); if (id) uses.get(id)!.scenes.push({ index, heading: element.text });
  });
  for (const card of wall?.cards ?? []) {
    if (!card.heading) continue;
    const location = headingLocation(card.heading); if (!location) continue;
    const id = byKey.get(locationKey(location)); if (id) uses.get(id)!.cards.push({ id: card.id, ref: card.ref, title: card.shortTitle });
  }
  return uses;
}

/** Locations used in the script or on the Story Wall that aren't in World yet, with any World place that may be the same one. */
export function unlistedLocations(world: StoryWorld, elements: ScreenplayElement[], wall?: StoryWall): { name: string; count: number; maybe?: string }[] {
  const have = new Set(world.locations.map((location) => locationKey(location.name)));
  const found = new Map<string, { name: string; count: number }>();
  const add = (text: string | undefined) => {
    const location = text && headingLocation(text); if (!location) return;
    const key = locationKey(location); if (!key || have.has(key)) return;
    const entry = found.get(key) ?? { name: location.trim(), count: 0 }; entry.count += 1; found.set(key, entry);
  };
  for (const element of elements) if (element.type === "scene-heading") add(element.text);
  for (const card of wall?.cards ?? []) add(card.heading);
  return [...found.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((entry) => ({ ...entry, maybe: similarPlace(entry.name, world.locations)?.name }));
}

/** A World location that looks like the same place ("NGOZI SHOP" ~ "Mama Ngozi's Shop"): most of the words match. */
export function similarPlace(name: string, locations: WorldLocation[]): WorldLocation | undefined {
  const words = tokens(name); if (!words.length) return undefined;
  let best: { location: WorldLocation; score: number } | undefined;
  for (const location of locations) {
    const other = tokens(location.name); if (!other.length) continue;
    const shared = words.filter((word) => other.includes(word)).length;
    const score = shared / Math.min(words.length, other.length);
    if (shared && score >= 0.75 && (!best || score > best.score)) best = { location, score };
  }
  return best?.location;
}

/** World location names for scene-heading suggestions, in screenplay capitals. */
export function headingSuggestions(world?: StoryWorld): string[] {
  return (world?.locations ?? []).map((location) => location.name.trim().toLocaleUpperCase("en-GB")).filter(Boolean);
}

/** The Start here checklist. */
export function startHere(world: StoryWorld): { label: string; done: boolean }[] {
  return [
    { label: "Add your three most important locations", done: world.locations.filter((location) => location.name.trim()).length >= 3 },
    { label: "Write two or three rules of your world", done: world.rules.filter((rule) => rule.rule.trim()).length >= 2 },
    { label: "Write one paragraph of history (what happened before page one)", done: world.history.trim().split(/\s+/u).length >= 25 },
  ];
}

/** Gentle notes, never pop-ups: places that are used but not yet described, rules with no consequence. */
export function worldFlags(world: StoryWorld, uses: Map<string, LocationUse>): string[] {
  const out: string[] = [];
  for (const location of world.locations) {
    const use = uses.get(location.id); const count = (use?.scenes.length ?? 0) + (use?.cards.length ?? 0);
    if (count && !location.description.trim()) out.push(`${location.name || "A location"} is used in ${count} ${count === 1 ? "scene or card" : "scenes and cards"} but has no description yet.`);
  }
  for (const rule of world.rules) if (rule.rule.trim() && !rule.broken.trim()) out.push(`The rule "${rule.rule.trim().slice(0, 60)}" doesn't say what happens when it's broken.`);
  return out;
}

export type WorldSection = "locations" | "rules" | "history" | "glossary" | "story-so-far";
export interface SectionGuide { why: string; questions: string[]; mistakes: string[]; example: { title: string; lines: string[] } }

/** Guidance for each section, written for writers new to world-building. The example world is invented. */
export const GUIDE: Record<WorldSection, SectionGuide> = {
  locations: {
    why: "Places that come back again and again shape your scenes. Knowing them well makes every scene set there richer and keeps it consistent.",
    questions: ["What do you see, hear and smell here?", "Who owns it or runs it, and who isn't welcome?", "What happens here that can't happen anywhere else?", "How does this place change over the story?"],
    mistakes: ["Describing what a place looks like but not what it means to the characters.", "Listing every location: only the ones that come back, or matter, need an entry."],
    example: { title: "Example: Ọja Oba Market (invented)", lines: [
      "EXT. Ọja Oba Market — a crowded Ibadan market of zinc-roofed stalls, smoke from suya grills, generators humming, traders calling over each other.",
      "Run by the market women's association; Iya Ọja settles every dispute here before the police ever hear of it.",
      "It's where secrets travel fastest: anything said at noon is known across town by dusk.",
      "Changes: after the fire in Act 2, half the stalls are ash and the women are split over who to blame."] },
  },
  rules: {
    why: "Rules stop your story contradicting itself and keep the audience trusting it. A rule matters most when someone breaks it and pays for it.",
    questions: ["What can and can't happen in this world?", "Who makes the rules, and who enforces them?", "What happens to someone who breaks this rule?", "Which rule will your main character be forced to break?"],
    mistakes: ["A rule nobody ever breaks or pays for usually isn't needed.", "Changing a rule halfway through to get a character out of trouble."],
    example: { title: "Example rules (invented)", lines: [
      "Nothing is sold in Ọja Oba without Iya Ọja's blessing. Broken: the trader's stall is boycotted until she kneels and apologises in public.",
      "A debt to Chief Adisa passes to the family when the debtor dies or disappears. Broken: Adisa's boys take what they want from the house."] },
  },
  history: {
    why: "What happened before page one explains why people act as they do now. Audiences feel history even when it's never spoken.",
    questions: ["What happened before the story starts that still matters today?", "Which old wound or old promise is about to surface?", "Who remembers it differently from everyone else?"],
    mistakes: ["Writing pages of history that never touch the characters' choices.", "Explaining all the history in dialogue: keep most of it underneath."],
    example: { title: "Example history (invented)", lines: [
      "Twenty years ago, the first Ọja Oba fire killed three traders. The market women believe Chief Adisa paid for it to buy the land cheaply; nothing was ever proven.",
      "Jochebed's mother was one of the women who refused to sell. She died poor, and proud of it."] },
  },
  glossary: {
    why: "Words in Yoruba, Igbo, Hausa, pidgin or any language give your world its voice. A glossary helps international readers, producers and translators.",
    questions: ["Which words do your characters use that an outsider wouldn't know?", "How is it pronounced?", "Does the meaning change depending on who says it?"],
    mistakes: ["Translating in the dialogue instead: let the glossary do that work for readers.", "Leaving out tone: say if a word is respectful, rude or playful."],
    example: { title: "Example entries", lines: ["Iya Ọja (Yoruba) — head of the market women; \"mother of the market\". Pronounced ee-YAH aw-JAH. Said with respect.", "Wahala (pidgin) — trouble, problems. \"No wahala\": no problem."] },
  },
  "story-so-far": {
    why: "For season two onwards: a short recap that lets a new reader, director or writer join the show quickly.",
    questions: ["Where did each main character end the last season?", "Which questions were left open?", "What does the audience know that the characters don't?"],
    mistakes: ["Retelling every episode: a recap is a page at most."],
    example: { title: "Example recap (invented)", lines: ["Season one ended with the market in ashes, Jochebed holding Adisa's ledger, and Amran's body found in the lagoon. Nobody yet knows Jochebed has the ledger."] },
  },
};

/** Extra questions for the rules, matched to the writer's Genre and tone in Story Idea. */
export function genreRuleQuestions(genre: string): { genre: string; questions: string[] }[] {
  const text = genre.toLowerCase();
  const sets: { match: RegExp; genre: string; questions: string[] }[] = [
    { match: /supernatural|horror|fantasy|spirit|juju|magic|occult|witch|myth/u, genre: "Supernatural", questions: ["What powers or forces exist, and what do they cost the person who uses them?", "Who can see or use them, and who can't?", "What protects people from them?"] },
    { match: /crime|thriller|gang|heist|detective|mafia|cult/u, genre: "Crime", questions: ["Who really holds power here?", "Who are the police loyal to?", "What is the price of talking?"] },
    { match: /faith|christian|church|islam|muslim|spiritual|religio|pastor/u, genre: "Faith", questions: ["What do the characters believe happens when the rules are broken?", "Who speaks for God here, and who doubts them?", "What does faith cost a character in this story?"] },
    { match: /period|historical|history|epic|colonial|ancient|kingdom|18\d\d|19\d\d/u, genre: "Period", questions: ["What year is it, and what technology exists?", "Which customs and laws shape daily life?", "Who has power because of birth, and who is shut out?"] },
  ];
  return sets.filter((set) => set.match.test(text)).map(({ genre: name, questions }) => ({ genre: name, questions }));
}
