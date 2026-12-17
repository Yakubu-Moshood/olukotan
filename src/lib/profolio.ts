import type { Profolio, ProfolioBible, ProfolioCharacter, ProfolioDepth, ProfolioImportance, ProfolioRelationship, ProfolioTension } from "../types";

/**
 * Profolio (Character Bible): character profiles built before the Story Wall and the script. Pure functions only; the
 * screen is in components/ProfolioView.tsx. Profolio helps the writer think and find words; it never writes the profile.
 */

/** Which word-finder list a field draws on (and what the AI is told the words are for). */
export type WordKind = "physical" | "personality" | "interests" | "voice" | "wardrobe" | "mannerisms";
export interface FieldDef<K extends string> { key: K; label: string; placeholder: string; long?: boolean; words?: WordKind }

/** The character bible: always shown, in the writer's order. */
export const BIBLE_FIELDS: FieldDef<keyof ProfolioBible>[] = [
  { key: "name", label: "Name", placeholder: "Full name" },
  { key: "aliases", label: "Also known as", placeholder: "Nicknames, titles, what others call them" },
  { key: "sex", label: "Sex", placeholder: "Female, male…" },
  { key: "age", label: "Age", placeholder: "34, late twenties…" },
  { key: "physicalDescription", label: "Physical description", placeholder: "Build, face, skin, hair, how they carry themselves", long: true, words: "physical" },
  { key: "religion", label: "Religion", placeholder: "Faith, or none; how they practise it" },
  { key: "relationshipStatus", label: "Relationship status", placeholder: "Single, married, widowed, it's complicated…" },
  { key: "education", label: "Education", placeholder: "Schooling, training, what life taught them" },
  { key: "occupation", label: "Occupation", placeholder: "What they do for a living" },
  { key: "likes", label: "Likes", placeholder: "Things they enjoy or love", long: true, words: "interests" },
  { key: "dislikes", label: "Dislikes", placeholder: "Things they can't stand", long: true, words: "interests" },
  { key: "personality", label: "Personality", placeholder: "How they behave, react and treat people", long: true, words: "personality" },
  { key: "hobbies", label: "Hobbies", placeholder: "What they do in their free time", long: true, words: "interests" },
  { key: "goal", label: "Goal", placeholder: "What they want", long: true },
  { key: "obstacle", label: "Obstacle", placeholder: "What stands in their way", long: true },
  { key: "history", label: "History / Background", placeholder: "Where they come from and what made them who they are", long: true },
];

/** Minor characters show these by default ("Show all fields" opens the rest). */
export const MINOR_FIELDS: (keyof ProfolioBible)[] = ["name", "aliases", "sex", "age", "occupation", "physicalDescription", "personality"];

export interface SectionDef { id: string; title: string; hint: string; fields: FieldDef<keyof ProfolioDepth>[] }
/** Folded sections, opened only when the writer needs them. */
export const DEPTH_SECTIONS: SectionDef[] = [
  { id: "arc", title: "Story arc", hint: "What drives them and how they change", fields: [
    { key: "concept", label: "One-line concept", placeholder: "The character in a sentence" },
    { key: "need", label: "Need", placeholder: "What they must learn or accept", long: true },
    { key: "flaw", label: "Flaw", placeholder: "The weakness that trips them up", long: true, words: "personality" },
    { key: "fear", label: "Greatest fear", placeholder: "What they dread most", long: true, words: "personality" },
    { key: "secrets", label: "Secrets", placeholder: "What they hide, and from whom", long: true },
    { key: "wound", label: "The wound", placeholder: "The event that shaped them", long: true },
    { key: "arcStart", label: "At the start they are…", placeholder: "Who they are when the story begins", long: true },
    { key: "arcEnd", label: "By the end they become…", placeholder: "Who they are when it ends", long: true },
    { key: "pressure", label: "Current pressure", placeholder: "What is squeezing them now", long: true },
    { key: "stakes", label: "Stakes", placeholder: "What they lose if they fail", long: true },
  ] },
  { id: "look", title: "Look and presence", hint: "Wardrobe, mannerisms, voice", fields: [
    { key: "wardrobe", label: "Wardrobe", placeholder: "What they wear and why", long: true, words: "wardrobe" },
    { key: "mannerisms", label: "Mannerisms", placeholder: "Habits, gestures, tells", long: true, words: "mannerisms" },
    { key: "voice", label: "Voice and speech", placeholder: "How they sound and talk", long: true, words: "voice" },
  ] },
];

export const IMPORTANCE: ProfolioImportance[] = ["Main", "Supporting", "Minor"];
export const TENSIONS: ProfolioTension[] = ["Low", "Medium", "High", "Volatile"];
export const ROLE_SUGGESTIONS = ["Protagonist", "Antagonist", "Deuteragonist", "Mentor", "Love interest", "Sidekick", "Foil", "Comic relief", "Family member", "Rival", "Ally", "Threshold guardian", "Herald", "Shapeshifter", "Shadow"];
export const RELATIONSHIP_SUGGESTIONS = ["Ally", "Close ally", "Rival", "Enemy", "Family", "Parent", "Child", "Sibling", "Spouse", "Romantic interest", "Ex", "Friend", "Mentor", "Protégé", "Employer", "Employee", "Blackmailer", "Complicated history", "Protective of"];
const COLOURS = ["#c4542f", "#3d6f8f", "#778665", "#8a5a9c", "#b88a2c", "#4f7d6d", "#a34d6b", "#5a6475"];

const DEPTH_KEYS = DEPTH_SECTIONS.flatMap((section) => section.fields.map((field) => field.key));
const BIBLE_KEYS = BIBLE_FIELDS.map((field) => field.key);
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const emptyProfolio = (): Profolio => ({ schemaVersion: 1, characters: [] });

export function blankCharacter(profolio: Profolio, importance: ProfolioImportance = "Main", now = new Date().toISOString(), offset = 0): ProfolioCharacter {
  const text = Object.fromEntries([...BIBLE_KEYS, ...DEPTH_KEYS].map((key) => [key, ""])) as unknown as ProfolioBible & ProfolioDepth;
  return { ...text, id: uid("pc"), importance, role: "", colour: COLOURS[(profolio.characters.length + offset) % COLOURS.length], relationships: [], notes: "", createdAt: now, updatedAt: now };
}

export function addCharacter(profolio: Profolio, importance: ProfolioImportance = "Main"): { profolio: Profolio; character: ProfolioCharacter } {
  const character = blankCharacter(profolio, importance);
  return { profolio: { ...profolio, characters: [...profolio.characters, character] }, character };
}

export function updateCharacter(profolio: Profolio, id: string, patch: Partial<ProfolioCharacter>, now = new Date().toISOString()): Profolio {
  return { ...profolio, characters: profolio.characters.map((item) => item.id === id ? { ...item, ...patch, id, updatedAt: now } : item) };
}

/** Deletes a character and every relationship that points at them. */
export function deleteCharacter(profolio: Profolio, id: string): Profolio {
  return { ...profolio, characters: profolio.characters.filter((item) => item.id !== id).map((item) => item.relationships.some((link) => link.targetId === id) ? { ...item, relationships: item.relationships.filter((link) => link.targetId !== id) } : item) };
}

export function addRelationship(profolio: Profolio, fromId: string, targetId: string): Profolio {
  const link: ProfolioRelationship = { id: uid("rel"), targetId, type: "", tension: "Medium", notes: "" };
  return { ...profolio, characters: profolio.characters.map((item) => item.id === fromId ? { ...item, relationships: [...item.relationships, link] } : item) };
}
export function updateRelationship(profolio: Profolio, fromId: string, linkId: string, patch: Partial<ProfolioRelationship>): Profolio {
  return { ...profolio, characters: profolio.characters.map((item) => item.id === fromId ? { ...item, relationships: item.relationships.map((link) => link.id === linkId ? { ...link, ...patch, id: linkId } : link) } : item) };
}
export function removeRelationship(profolio: Profolio, fromId: string, linkId: string): Profolio {
  return { ...profolio, characters: profolio.characters.map((item) => item.id === fromId ? { ...item, relationships: item.relationships.filter((link) => link.id !== linkId) } : item) };
}

/** Cast order: Main, then Supporting, then Minor; within each, the order they were created. */
export function castOrder(profolio: Profolio): ProfolioCharacter[] {
  return [...profolio.characters].sort((a, b) => IMPORTANCE.indexOf(a.importance) - IMPORTANCE.indexOf(b.importance));
}
export const displayName = (character: ProfolioCharacter) => character.name.trim() || "Unnamed character";

/** How much of the bible is filled (shown on the cast list), and how much of each folded section. */
export function bibleFilled(character: ProfolioCharacter): { filled: number; total: number } {
  return { filled: BIBLE_KEYS.filter((key) => character[key].trim()).length, total: BIBLE_KEYS.length };
}
export function sectionFilled(character: ProfolioCharacter, section: SectionDef): { filled: number; total: number } {
  return { filled: section.fields.filter((field) => character[field.key].trim()).length, total: section.fields.length };
}

/** Adds a chosen word to a field's text: a separator before it unless the text is empty or already ends with one. */
export function appendWord(text: string, word: string): string {
  const current = text.replace(/\s+$/u, "");
  if (!current) return word;
  return /[,;:(\n-]$/u.test(current) ? `${current} ${word}` : `${current}, ${word}`;
}

// ── Import from a Profolio backup (the standalone app's "JSON backup") ──────────────────────

type Legacy = Record<string, unknown>;
const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const list = (value: unknown) => Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()).map((item) => (item as string).trim()) : [];
/** Tags then notes, as one readable line ("Tall, Athletic. A pale scar crosses his palm."). */
const joined = (tags: unknown, notes?: unknown) => [list(tags).join(", "), str(notes)].filter(Boolean).join(". ").replace(/\.\./gu, ".");
const labelled = (entries: [string, string][]) => entries.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("\n");

/**
 * Reads a Profolio backup ({ format: "profolio-project", characters: [...] }) into Olukotan profiles. Every old field lands
 * somewhere: in its matching field, merged into a related one, or under a label in Writer's notes. New ids are made and
 * relationships are re-pointed to them. Throws with a clear message for anything that isn't a Profolio backup.
 */
export function importProfolioBackup(profolio: Profolio, json: unknown, filename = "Profolio backup", now = new Date().toISOString()): { profolio: Profolio; added: ProfolioCharacter[] } {
  const value = json as { format?: unknown; characters?: unknown; project?: { name?: unknown } } | null;
  if (!value || value.format !== "profolio-project" || !Array.isArray(value.characters)) throw new Error("That file isn't a Profolio backup. In Profolio, use Export → JSON backup, then import that file.");
  const legacy = value.characters as Legacy[];
  const idMap = new Map<string, string>();
  const added: ProfolioCharacter[] = legacy.map((old, index) => {
    const base = blankCharacter(profolio, "Main", now, index);
    idMap.set(str(old.id), base.id);
    const importance = (["Main", "Supporting", "Minor"] as const).includes(old.importance as ProfolioImportance) ? old.importance as ProfolioImportance : "Supporting";
    const sex = str(old.sexGender) === "Other" ? str(old.sexGenderOther) || "Other" : str(old.sexGender);
    const role = [str(old.primaryRole), ...list(old.secondaryRoles)].filter(Boolean).join(", ");
    const picture = str(old.customImageUrl).startsWith("data:image/") ? str(old.customImageUrl) : undefined;
    return {
      ...base, importance, role, colour: /^#[0-9a-f]{6}$/iu.test(str(old.colorLabel)) ? str(old.colorLabel) : base.colour, ...(picture ? { picture } : {}),
      name: str(old.fullName), aliases: list(old.aliases).join(", "), sex, age: str(old.age),
      physicalDescription: [joined(old.visualSignature, old.visualSignatureNotes), joined(old.fitnessHealth, old.fitnessHealthNotes)].filter(Boolean).join("\n"),
      religion: [str(old.religiousHistory), str(old.worldviewNotes)].filter(Boolean).join("\n"),
      relationshipStatus: "", education: str(old.education), occupation: str(old.occupation), likes: "", dislikes: "",
      personality: [joined(old.coreTraits), joined(old.temperament), str(old.spectrum) ? `${str(old.spectrum)}` : "", joined(old.attitudeTowardLife, old.attitudeTowardLifeNotes)].filter(Boolean).join("\n"),
      hobbies: "", goal: str(old.wantExternal), obstacle: "",
      history: labelled([["Childhood", str(old.childhoodSnapshot)], ["Family", str(old.familyOfOrigin)], ["Places lived", list(old.placesLived).join(", ")], ["Path to now", str(old.pathToCurrentLife)], ["Wins", list(old.accomplishments).join("; ")], ["Losses", list(old.failures).join("; ")]]),
      concept: str(old.oneLineConcept), need: str(old.needInternal), flaw: [str(old.coreFlaw), list(old.weaknessesFlaws).join(", ")].filter(Boolean).join("\n"), fear: str(old.greatestFear),
      secrets: list(old.secrets).join("\n"), wound: str(old.woundingEvent), arcStart: str(old.arcType) ? `Arc: ${str(old.arcType)}` : "", arcEnd: str(old.endingChange),
      pressure: [str(old.currentPressure), str(old.internalContradiction) ? `Contradiction: ${str(old.internalContradiction)}` : ""].filter(Boolean).join("\n"), stakes: str(old.stakes),
      wardrobe: joined(old.wardrobeStyle, old.wardrobeStyleNotes), mannerisms: joined(old.mannerisms, old.mannerismsNotes), voice: joined(old.voiceSpeech, old.voiceSpeechNotes),
      notes: [str(old.writerNotes), labelled([["Strengths", list(old.strengths).join(", ")], ["Moral line", joined(old.moralStandards, old.moralStandardsNotes)], ["Would never", str(old.neverDo)], ["Symbolic motif", str(old.symbolicMotif)]])].filter(Boolean).join("\n\n"),
      importedFrom: filename,
    };
  });
  // Relationships, re-pointed to the new ids (links to characters not in the backup are dropped).
  legacy.forEach((old, index) => {
    const links = Array.isArray(old.relationships) ? old.relationships as Legacy[] : [];
    added[index].relationships = links.filter((link) => idMap.has(str(link.targetCharacterId))).map((link) => ({
      id: uid("rel"), targetId: idMap.get(str(link.targetCharacterId))!, type: list(link.relationshipTypes).join(", "),
      tension: TENSIONS.includes(link.tensionLevel as ProfolioTension) ? link.tensionLevel as ProfolioTension : "Medium", notes: str(link.notes),
    }));
  });
  return { profolio: { ...profolio, characters: [...profolio.characters, ...added] }, added };
}
