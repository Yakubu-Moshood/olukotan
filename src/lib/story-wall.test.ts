import { describe, expect, it } from "vitest";
import { defaultProjectData, migrateProjectData } from "../types";
import { sceneIndex } from "./scene-index";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";
import {
  activeArrangement, addCard, addCharacter, addContainer, breakdownMarkdown, cardsFromScript, cardsIn, chronologyFor, combineCards, createWall, deleteCard, demoWall,
  fromPrototype, importEntries, moveInChronology, parseEntries, placeCard, presentationOrder, pushHistory, redoWall, removeContainer, undoWall, updateCard, validateWall,
} from "./story-wall";

function wallWithCast() {
  let wall = createWall({ format: "Series", count: 2 });
  const ada = addCharacter(wall, { name: "Ada" }); wall = ada.wall;
  const tobe = addCharacter(wall, { name: "Tobe" }); wall = tobe.wall;
  return { wall, ada: ada.character, tobe: tobe.character, e1: wall.containers[0], e2: wall.containers[1] };
}
const titles = (cards: { shortTitle: string }[]) => cards.map((card) => card.shortTitle);

describe("story wall model", () => {
  it("makes stable references that survive owner changes and deletions", () => {
    let { wall, ada, tobe } = wallWithCast();
    const a1 = addCard(wall, { ownerId: ada.id, shortTitle: "A1" }); wall = a1.wall;
    const a2 = addCard(wall, { ownerId: ada.id, shortTitle: "A2" }); wall = a2.wall;
    expect([a1.card.ref, a2.card.ref]).toEqual(["ADA-01", "ADA-02"]);
    wall = updateCard(wall, a1.card.id, { ownerId: tobe.id });
    expect(wall.cards[0]).toMatchObject({ id: a1.card.id, ref: "ADA-01", ownerId: tobe.id, participants: [tobe.id] });
    wall = deleteCard(wall, a2.card.id);
    expect(addCard(wall, { ownerId: ada.id }).card.ref).toBe("ADA-03"); // ADA-02 was deleted; its number is never reused
    expect(addCharacter(wall, { name: "Ada" }).character.prefix).toBe("ADA2");
    expect(addCard(wall, { ownerId: "" }).card.ref).toBe("SC-01");
  });

  it("keeps placements separate from source cards: presentation order, unassigned, removing an episode", () => {
    let { wall, ada, e1, e2 } = wallWithCast();
    const ids: string[] = [];
    for (const name of ["one", "two", "three", "four"]) { const made = addCard(wall, { ownerId: ada.id, shortTitle: name }); wall = made.wall; ids.push(made.card.id); }
    wall = placeCard(wall, ids[0], e1.id); wall = placeCard(wall, ids[1], e2.id); wall = placeCard(wall, ids[2], e1.id);
    wall = placeCard(wall, ids[3], e1.id, ids[0]); // before "one"
    expect(titles(cardsIn(wall, e1.id))).toEqual(["four", "one", "three"]);
    expect(titles(cardsIn(wall, e2.id))).toEqual(["two"]);
    expect(cardsIn(wall, null)).toEqual([]);
    wall = placeCard(wall, ids[0], null);
    expect(titles(cardsIn(wall, null))).toEqual(["one"]);
    // The source card is untouched by placement.
    expect(wall.cards.find((card) => card.id === ids[0])).toMatchObject({ shortTitle: "one", ref: "ADA-01" });
    wall = removeContainer(wall, e2.id);
    expect(titles(cardsIn(wall, null))).toEqual(["one", "two"]);
    expect(wall.cards).toHaveLength(4);
    wall = addContainer(wall, "Episode 3");
    expect(wall.containers.map((item) => [item.name, item.kind])).toEqual([["Episode 1", "episode"], ["Episode 3", "episode"]]);
    expect(createWall({ format: "Feature film", count: 3 }).containers.map((item) => item.name)).toEqual(["Act 1", "Act 2", "Act 3"]);
  });

  it("keeps each character's chronology independent of presentation order", () => {
    let { wall, ada, tobe, e1 } = wallWithCast();
    const make = (title: string, ownerId: string, movement = "Onset & Complication") => { const made = addCard(wall, { ownerId, shortTitle: title, movement }); wall = made.wall; return made.card.id; };
    const a = make("Ada wakes", ada.id), b = make("Ada argues", ada.id, "Escalation"), c = make("Tobe leaves", tobe.id), d = make("Ada decides", ada.id, "Resolution");
    wall = placeCard(wall, d, e1.id); wall = placeCard(wall, a, e1.id); // the audience sees the ending first
    expect(titles(cardsIn(wall, e1.id))).toEqual(["Ada decides", "Ada wakes"]);
    expect(titles(chronologyFor(wall, ada.id))).toEqual(["Ada wakes", "Ada argues", "Ada decides"]);
    wall = moveInChronology(wall, b, ada.id, "Onset & Complication", a); // argue before waking, in the opening movement
    expect(titles(chronologyFor(wall, ada.id))).toEqual(["Ada argues", "Ada wakes", "Ada decides"]);
    expect(wall.cards.find((card) => card.id === b)!.movement).toBe("Onset & Complication");
    expect(titles(cardsIn(wall, e1.id))).toEqual(["Ada decides", "Ada wakes"]); // presentation untouched
    expect(titles(chronologyFor(wall, tobe.id))).toEqual(["Tobe leaves"]);
    wall = moveInChronology(wall, a, ada.id, "Resolution");
    expect(titles(chronologyFor(wall, ada.id, "Resolution"))).toEqual(["Ada decides", "Ada wakes"]);
    void c;
  });

  it("combines a shared scene: both sources kept, appears once, other card goes for review", () => {
    let { wall, ada, tobe, e1 } = wallWithCast();
    const a = addCard(wall, { ownerId: ada.id, shortTitle: "Ada at the gate" }); wall = a.wall;
    const t = addCard(wall, { ownerId: tobe.id, shortTitle: "Tobe at the gate" }); wall = t.wall;
    wall = placeCard(wall, a.card.id, e1.id); wall = placeCard(wall, t.card.id, e1.id);
    wall = combineCards(wall, a.card.id, t.card.id, "Ada and Tobe meet at the gate.");
    const shared = wall.cards.find((card) => card.id === a.card.id)!;
    expect(shared).toMatchObject({ shortTitle: "Shared: Ada at the gate", sharedFrom: [a.card.id, t.card.id], participants: [ada.id, tobe.id], description: "Ada and Tobe meet at the gate." });
    expect(wall.cards.find((card) => card.id === t.card.id)).toMatchObject({ status: "Needs review", ref: "TOBE-01" });
    expect(presentationOrder(wall).map((item) => item.card.id)).toEqual([a.card.id]);
    // Placing the other source back still lists the shared scene once (it isn't itself shared).
    expect(chronologyFor(wall, tobe.id).map((card) => card.id)).toContain(a.card.id);
  });

  it("imports a breakdown exactly (Mode B) in one step, keeping file references", () => {
    const text = "1. Ada finds the letter.\n   It is in her mother's hand.\n2) Tobe waits outside.\nADA-07 Ada burns the letter.\n\nNot an entry line\n";
    const entries = parseEntries(text);
    expect(entries).toEqual([{ ref: "", text: "Ada finds the letter.\n   It is in her mother's hand." }, { ref: "", text: "Tobe waits outside." }, { ref: "ADA-07", text: "Ada burns the letter.\nNot an entry line" }]);
    let { wall, ada } = wallWithCast();
    const before = wall;
    wall = importEntries(wall, entries, ada.id, "ep1-outline.md", "2026-12-16T03:00:00Z");
    expect(wall.cards.map((card) => [card.ref, card.description, card.source?.mode, card.source?.filename])).toEqual([
      ["ADA-01", "Ada finds the letter.\n   It is in her mother's hand.", "B", "ep1-outline.md"], ["ADA-02", "Tobe waits outside.", "B", "ep1-outline.md"], ["ADA-07", "Ada burns the letter.\nNot an entry line", "B", "ep1-outline.md"],
    ]);
    expect(cardsIn(wall, null)).toHaveLength(3);
    // One undo step takes the whole import back.
    const undone = undoWall(pushHistory({ past: [], future: [] }, before), wall)!;
    expect(undone.wall.cards).toHaveLength(0);
    expect(redoWall(undone.history, undone.wall)!.wall.cards).toHaveLength(3);
    // A reference already in use isn't duplicated.
    expect(importEntries(wall, [{ ref: "ADA-07", text: "x" }], ada.id, "f").cards.at(-1)!.ref).toBe("ADA-08");
  });

  it("makes cards from the script's scenes, once each, linked to the scene", () => {
    const prepared = synchroniseSceneMetadata(parseFountain("INT. MORGUE - NIGHT\n\nCold.\n\nEXT. BRIDGE - DAY\n\nTraffic.\n"), defaultProjectData());
    const rows = sceneIndex(prepared.document, prepared.projectData);
    let { wall } = wallWithCast();
    const first = cardsFromScript(wall, rows, "", (row) => row.ordinal === 1 ? "Cold." : ""); wall = first.wall;
    expect(first.added).toBe(2);
    expect(wall.cards.map((card) => [card.ref, card.heading, card.description, card.source?.sceneId])).toEqual([["SC-01", "INT. MORGUE - NIGHT", "Cold.", rows[0].sceneId], ["SC-02", "EXT. BRIDGE - DAY", "", rows[1].sceneId]]);
    expect(cardsFromScript(wall, rows).added).toBe(0);
  });

  it("generates the breakdown in presentation order without notes, shared scenes once", () => {
    let { wall, ada, tobe, e1, e2 } = wallWithCast();
    const a = addCard(wall, { ownerId: ada.id, shortTitle: "Gate", description: "They meet.", notes: "SECRET NOTE", heading: "EXT. GATE - DAY" }); wall = a.wall;
    const t = addCard(wall, { ownerId: tobe.id, shortTitle: "Gate (Tobe)" }); wall = t.wall;
    const z = addCard(wall, { ownerId: ada.id, shortTitle: "After", description: "She leaves." }); wall = z.wall;
    wall = placeCard(wall, z.card.id, e2.id); wall = placeCard(wall, a.card.id, e1.id); wall = placeCard(wall, t.card.id, e1.id);
    wall = combineCards(wall, a.card.id, t.card.id, "They meet.");
    const md = breakdownMarkdown("Mortal Sin", wall);
    expect(md).toContain("## Episode 1\n\n1. **Shared: Gate** — EXT. GATE - DAY\n\n   They meet.");
    expect(md).toContain("## Episode 2\n\n2. **After**");
    expect(md).not.toContain("SECRET NOTE");
    expect(breakdownMarkdown("X", wall, { includeRefs: true })).toContain("(ADA-01)");
  });
});

describe("story wall storage", () => {
  it("is saved with the project and survives the project-data migration", () => {
    const wall = demoWall();
    const data = migrateProjectData(JSON.parse(JSON.stringify({ ...defaultProjectData(), storyWall: wall })));
    expect(data.storyWall).toEqual(wall);
    expect(migrateProjectData({ ...defaultProjectData(), storyWall: { broken: true } as never }).storyWall).toBeUndefined();
  });

  it("keeps the demo out of real projects", () => {
    expect(defaultProjectData().storyWall).toBeUndefined();
    const demo = demoWall();
    expect(demo.characters.map((item) => item.name)).toEqual(["Mara", "Jonah", "Nia"]);
    expect(cardsIn(demo, null)).toHaveLength(2);
  });

  it("validates backups and reads the standalone prototype's backups", () => {
    expect(() => validateWall({ schemaVersion: 2 })).toThrow(/unknown version/u);
    expect(() => validateWall({ ...demoWall(), cards: [{ id: "x" }, { id: "x" }] })).toThrow(/same id/u);
    const prototype = { schemaVersion: 1, title: "The Lantern House", format: "Series", characters: [{ id: "m", name: "Mara", prefix: "MARA", color: "#e3b421", hierarchy: "Protagonist", movements: ["Onset & Complication"] }],
      containers: [{ id: "e1", name: "Episode 1", kind: "episode" }], arrangementName: "Main arrangement",
      cards: [
        { id: "c2", ref: "MARA-02", shortTitle: "Second", description: "B", ownerId: "m", participants: ["m"], movement: "Onset & Complication", containerId: "e1", position: 20, chronology: 2, status: "Draft", heading: "", notes: "", source: { filename: "x.md", mode: "Mode B" }, sharedFrom: [] },
        { id: "c1", ref: "MARA-01", shortTitle: "First", description: "A", ownerId: "m", participants: ["m"], movement: "Onset & Complication", containerId: "e1", position: 10, chronology: 1, status: "Approved", heading: "", notes: "", source: null, sharedFrom: [] },
        { id: "c3", ref: "MARA-03", shortTitle: "Loose", description: "C", ownerId: "m", participants: ["m"], movement: "Onset & Complication", containerId: null, position: 5, chronology: 3, status: "Draft", heading: "", notes: "", source: null, sharedFrom: [] },
      ] };
    const wall = validateWall(fromPrototype(prototype));
    expect(titles(cardsIn(wall, "e1"))).toEqual(["First", "Second"]);
    expect(titles(cardsIn(wall, null))).toEqual(["Loose"]);
    expect(wall.cards.map((card) => card.ref)).toEqual(["MARA-02", "MARA-01", "MARA-03"]);
    expect(activeArrangement(wall).name).toBe("Main arrangement");
    expect(wall.cards[0].source).toMatchObject({ mode: "B", filename: "x.md" });
  });
});
