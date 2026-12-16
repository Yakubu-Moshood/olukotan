// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { docxPlainText } from "./docx-import";
import { addCard, addCharacter, bestSplit, createWall, headingOf, importEntries, sectionsOf, splitEntries } from "./story-wall";

const fixture = async (name: string) => new Uint8Array(readFileSync(`${process.cwd()}/src/lib/__fixtures__/${name}`));

describe("Story Wall import from Word and plain text", () => {
  it("reads Word's automatic numbering so each numbered scene is a card (sub-points stay with their scene)", async () => {
    const text = await docxPlainText(await fixture("story-breakdown-numbered.docx"));
    expect(bestSplit(text)).toBe("numbered");
    const entries = splitEntries(text, "numbered");
    expect(entries.map((entry) => entry.text)).toEqual([
      "EXT. TOBEX INDUSTRIES - LATE AFTERNOON — The ambulance waits. Paramedics wheel out a body bag.",
      "INT. MORGUE - EVENING — Segilola identifies Tobe's body. Her mascara runs.\n   She refuses the chair the attendant offers.",
      "Abayomi lies to the inspector: he was home all night.\nNotes for the room: keep the morgue short.",
    ]);
    let wall = createWall({ format: "Series", count: 1 });
    wall = addCharacter(wall, { name: "Segilola" }).wall;
    wall = importEntries(wall, entries, wall.characters[0].id, "story-breakdown-numbered.docx", "2026-12-16T04:00:00Z");
    expect(wall.cards.map((card) => [card.ref, card.heading ?? "", card.source?.filename])).toEqual([
      ["SEGILOLA-01", "EXT. TOBEX INDUSTRIES - LATE AFTERNOON — The ambulance waits. Paramedics wheel out a body bag.", "story-breakdown-numbered.docx"],
      ["SEGILOLA-02", "INT. MORGUE - EVENING — Segilola identifies Tobe's body. Her mascara runs.", "story-breakdown-numbered.docx"],
      ["SEGILOLA-03", "", "story-breakdown-numbered.docx"],
    ]);
  });

  it("splits a Word file without numbering into blocks at blank lines, keeping Yoruba text exactly", async () => {
    const text = await docxPlainText(await fixture("story-breakdown-blocks.docx"));
    expect(bestSplit(text)).toBe("blank-lines");
    expect(splitEntries(text, "blank-lines").map((entry) => entry.text)).toEqual([
      "INT. TOBE'S OFFICE - MORNING\nYellow tape across the door.", "Ẹ jọ̀wọ́ — Abayomi begs Dozie to stay quiet.", "EXT. KIDS SCHOOL - DAY\nPickup hour.",
    ]);
    expect(splitEntries(text, "paragraphs")).toHaveLength(5);
  });

  it("splits plain text by numbers, blank lines or paragraphs, and keeps references at the start of a block", () => {
    const text = "SEGI-04 She burns the photograph.\n\nShe calls Tobe twice.\nNo answer.\n\n\nThe phone rings.";
    expect(splitEntries(text, "blank-lines")).toEqual([{ ref: "SEGI-04", text: "She burns the photograph." }, { ref: "", text: "She calls Tobe twice.\nNo answer." }, { ref: "", text: "The phone rings." }]);
    expect(splitEntries(text, "paragraphs").map((entry) => entry.text)).toEqual(["She burns the photograph.", "She calls Tobe twice.", "No answer.", "The phone rings."]);
    expect(bestSplit("Just one paragraph.")).toBe("paragraphs");
    expect([headingOf("INT. MORGUE - NIGHT\nCold."), headingOf("EXT/INT. CAR - DAY"), headingOf("Interior monologue")]).toEqual(["INT. MORGUE - NIGHT", undefined, undefined]);
  });
});

describe("Mode B: references on their own line and section headings", () => {
  it("gives each reference its own card, keeps headings out of the text, and maps sections to movements", async () => {
    const text = await docxPlainText(new Uint8Array(readFileSync(`${process.cwd()}/src/lib/__fixtures__/story-breakdown-sections.docx`)));
    expect(bestSplit(text)).toBe("numbered");
    const entries = splitEntries(text, "numbered");
    expect(entries.map((entry) => entry.ref)).toEqual(["ADA-01", "ADA-02", "ADA-03", "ADA-04"]);
    expect(entries[0].text).toBe("Ada finds the letter under the door.");
    expect(entries[1].text).toBe("Ada confronts her brother about the letter."); // not followed by "COMPLICATION & ESCALATION"
    expect(entries[3].text).toBe("Ada burns the letter.\nShe tells no one.");
    expect(entries.map((entry) => entry.section)).toEqual(["ONSET & COMPLICATION", "ONSET & COMPLICATION", "COMPLICATION & ESCALATION", "CLIMAX & RESOLUTION"]);
    expect(sectionsOf(entries)).toEqual(["Onset & Complication", "Complication & Escalation", "Climax & Resolution"]);

    let wall = addCharacter(createWall({ format: "Series", count: 2 }), { name: "Ada" }).wall;
    const ada = wall.characters[0];
    const imported = importEntries(wall, entries, ada.id, "story-breakdown-sections.docx", "2026-12-16T15:00:00Z", { sectionsAsMovements: true });
    expect(imported.characters[0].movements).toEqual(["Onset & Complication", "Complication & Escalation", "Climax & Resolution"]);
    expect(imported.cards.map((card) => [card.ref, card.movement])).toEqual([["ADA-01", "Onset & Complication"], ["ADA-02", "Onset & Complication"], ["ADA-03", "Complication & Escalation"], ["ADA-04", "Climax & Resolution"]]);
    expect(imported.cards[0].shortTitle).toBe("Ada finds the letter under the door.");
    // Without the option, movements are untouched and cards take the first movement.
    wall = importEntries(wall, entries, ada.id, "f", undefined, {});
    expect(wall.characters[0].movements).toEqual(ada.movements);
  });

  it("keeps a movement that existing cards still use", () => {
    let wall = addCharacter(createWall({ format: "Series", count: 2 }), { name: "Ada" }).wall;
    const ada = wall.characters[0];
    wall = addCard(wall, { ownerId: ada.id, movement: "Escalation" }).wall;
    wall = importEntries(wall, [{ ref: "", text: "x", section: "RISING" }], ada.id, "f", undefined, { sectionsAsMovements: true });
    expect(wall.characters[0].movements).toEqual(["Rising", "Escalation"]);
  });

  it("doesn't treat an all-caps line inside an entry as a section", () => {
    const entries = splitEntries("ADA-01 She shouts:\nSTOP\nand runs.\nADA-02 Next.", "numbered");
    expect(entries[0].text).toBe("She shouts:\nSTOP\nand runs.");
  });
});
