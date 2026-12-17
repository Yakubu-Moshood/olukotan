import { describe, expect, it } from "vitest";
import { addCharacter, addRelationship, appendWord, bibleFilled, castOrder, deleteCharacter, DEPTH_SECTIONS, emptyProfolio, importProfolioBackup, sectionFilled, updateCharacter } from "./profolio";
import { findWordsOffline, parseWordReply } from "./word-bank";

describe("Profolio (Character Bible)", () => {
  it("adds, edits and orders the cast, and deleting a character removes links to them", () => {
    let p = emptyProfolio();
    const a = addCharacter(p, "Minor"); p = a.profolio;
    const b = addCharacter(p, "Main"); p = b.profolio;
    p = updateCharacter(p, b.character.id, { name: "Jochebed", goal: "Keep her son alive" });
    expect(castOrder(p).map((item) => item.importance)).toEqual(["Main", "Minor"]);
    expect(bibleFilled(p.characters[1])).toEqual({ filled: 2, total: 16 });
    p = addRelationship(p, b.character.id, a.character.id);
    expect(p.characters[1].relationships).toHaveLength(1);
    p = deleteCharacter(p, a.character.id);
    expect(p.characters).toHaveLength(1); expect(p.characters[0].relationships).toHaveLength(0);
    expect(sectionFilled(p.characters[0], DEPTH_SECTIONS[0]).total).toBe(10);
  });

  it("adds a chosen word to a field without clumsy punctuation", () => {
    expect(appendWord("", "short-tempered")).toBe("short-tempered");
    expect(appendWord("Loyal", "short-tempered")).toBe("Loyal, short-tempered");
    expect(appendWord("Loyal, ", "irritable")).toBe("Loyal, irritable");
  });

  it("imports a Profolio backup with every field placed and relationships re-pointed", () => {
    const backup = { format: "profolio-project", version: 1, exportedAt: "2026-08-14T00:00:00Z", project: { name: "The Remnant Crown" }, characters: [
      { id: "remo", projectId: "p", fullName: "Remo Ojija", aliases: ["The Ash Prince", "Rem"], age: "32", sexGender: "Male", primaryRole: "Protagonist", secondaryRoles: ["Protector"], occupation: "Owner of a security firm",
        oneLineConcept: "A runaway prince.", visualSignature: ["Tall", "Scarred"], visualSignatureNotes: "A pale knife scar crosses his left palm.", wardrobeStyle: ["Tailored"], coreTraits: ["Protective", "Stoic"], temperament: ["Controlled"],
        wantExternal: "Keep his sister safe.", needInternal: "Trust others.", coreFlaw: "Confuses control with care.", secrets: ["Never renounced the throne."], childhoodSnapshot: "Raised in a palace.", religiousHistory: "Raised in the royal faith.",
        writerNotes: "Lead.", neverDo: "Abandon family.", importance: "Main", colorLabel: "#ad6847", relationships: [{ id: "r1", targetCharacterId: "imani", relationshipTypes: ["Family", "Protective of"], tensionLevel: "High", notes: "Sister." }] },
      { id: "imani", projectId: "p", fullName: "Imani Ojija", sexGender: "Other", sexGenderOther: "Woman", importance: "Supporting", relationships: [] },
    ] };
    const { profolio, added } = importProfolioBackup(emptyProfolio(), backup, "remnant.json");
    expect(added.map((item) => item.name)).toEqual(["Remo Ojija", "Imani Ojija"]);
    const remo = added[0];
    expect(remo).toMatchObject({ aliases: "The Ash Prince, Rem", sex: "Male", age: "32", role: "Protagonist, Protector", occupation: "Owner of a security firm", goal: "Keep his sister safe.", need: "Trust others.", concept: "A runaway prince.", religion: "Raised in the royal faith.", colour: "#ad6847", importance: "Main" });
    expect(remo.physicalDescription).toBe("Tall, Scarred. A pale knife scar crosses his left palm.");
    expect(remo.personality).toContain("Protective, Stoic"); expect(remo.history).toBe("Childhood: Raised in a palace.");
    expect(remo.notes).toContain("Would never: Abandon family.");
    expect(remo.relationships).toEqual([expect.objectContaining({ targetId: added[1].id, type: "Family, Protective of", tension: "High", notes: "Sister." })]);
    expect(added[1].sex).toBe("Woman");
    expect(profolio.characters).toHaveLength(2);
    expect(() => importProfolioBackup(emptyProfolio(), { hello: 1 })).toThrow(/isn't a Profolio backup/u);
  });
});

describe("Word finder (built-in words)", () => {
  it("finds words from a description, like a reverse dictionary", () => {
    const anger = findWordsOffline("personality", "someone who gets angry easily over small things").map((item) => item.word);
    expect(anger.slice(0, 6)).toEqual(expect.arrayContaining(["short-tempered", "irritable"]));
    const skin = findWordsOffline("physical", "dark chocolate brown skin").map((item) => item.word);
    expect(skin).toEqual(expect.arrayContaining(["chocolate", "dark-skinned"]));
    expect(findWordsOffline("personality", "the")).toEqual([]);
  });
  it("reads the AI's word list and refuses anything else", () => {
    expect(parseWordReply('Here: {"words":[{"word":"hot-headed","meaning":"acts rashly in anger"}]}')).toEqual([{ word: "hot-headed", meaning: "acts rashly in anger" }]);
    expect(() => parseWordReply("no json")).toThrow(/couldn't be read/u);
  });
});

describe("Profolio questions and print", () => {
  it("has questions for every field but the name, and prints only what's filled", async () => {
    const { BIBLE_FIELDS, DEPTH_SECTIONS, FIELD_QUESTIONS, castingRows, sheetFields, addCharacter, updateCharacter, emptyProfolio: empty } = await import("./profolio");
    for (const field of [...BIBLE_FIELDS.filter((item) => item.key !== "name"), ...DEPTH_SECTIONS.flatMap((section) => section.fields)]) expect(FIELD_QUESTIONS[field.key]?.length, field.key).toBeGreaterThan(0);
    const made = addCharacter(empty(), "Minor");
    const profolio = updateCharacter(made.profolio, made.character.id, { name: "Mama Ngozi", age: "60s", personality: "Loud, generous", wardrobe: "Ankara wrappers" });
    expect(sheetFields(profolio.characters[0])).toEqual([
      { section: "Character bible", items: [{ label: "Age", value: "60s" }, { label: "Personality", value: "Loud, generous" }] },
      { section: "Look and presence", items: [{ label: "Wardrobe", value: "Ankara wrappers" }] },
    ]);
    expect(castingRows(profolio)).toEqual([{ name: "Mama Ngozi", role: "Minor", sex: "", age: "60s", look: "", description: "Loud, generous" }]);
  });
});
