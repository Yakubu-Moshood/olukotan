import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { addCharacter, emptyProfolio, updateCharacter } from "./profolio";
import { emptyIdea } from "./story-idea";
import { emptyStructure, updateBeat } from "./structure";
import { confirmTitle, deckSlides, docxFrom, documentBlocks, missing, parseComps, searchTitles, shortSynopsis, startPitch, treatmentFromStructure } from "./pitch";

function project() {
  const data = defaultProjectData();
  data.idea = { ...emptyIdea(), workingTitle: "Jochebed", logline: "A seamstress must pay her missing husband's debt.", genre: "Crime thriller", synopsis: "First paragraph here.\n\nSecond paragraph." };
  const made = addCharacter(emptyProfolio(), "Main");
  data.profolio = updateCharacter(made.profolio, made.character.id, { name: "Jochebed", role: "Protagonist", concept: "A proud seamstress.", goal: "Save her shop" });
  let structure = emptyStructure("film");
  const mid = structure.film.beats.find((beat) => beat.key === "midpoint")!;
  const inc = structure.film.beats.find((beat) => beat.key === "inciting")!;
  structure = { ...structure, film: updateBeat(updateBeat(structure.film, mid.id, { text: "She finds the ledger." }), inc.id, { text: "Amran disappears." }) };
  data.structure = structure;
  return data;
}
const respond = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

describe("Pitch Pack", () => {
  it("starts from the writer's own words and flags what's missing", () => {
    const data = project();
    const pitch = startPitch(data, "Untitled");
    expect([pitch.title, pitch.logline, pitch.genre]).toEqual(["Jochebed", "A seamstress must pay her missing husband's debt.", "Crime thriller"]);
    expect(pitch.synopsis).toBe("First paragraph here.\n\nSecond paragraph.");
    expect(pitch.treatment).toBe("# Act 1\n\nAmran disappears.\n\n# Act 2A\n\nShe finds the ledger.");
    expect(treatmentFromStructure(data)).toBe(pitch.treatment);
    expect(missing(pitch, data, "one-sheet")).toEqual(['No format and length yet (e.g. "Limited series, 6 × 50 min").', "No contact details yet."]);
    expect(deckSlides(pitch, data)).toEqual(["title", "logline", "characters", "story"]);
    expect(deckSlides({ ...pitch, deckSkip: ["characters"] }, data)).toEqual(["title", "logline", "story"]);
    expect(shortSynopsis("a b c\n\nd e f", 4)).toBe("a b c");
    expect(documentBlocks(pitch, data, "one-sheet").map((block) => block.text)).toContain("Jochebed (Protagonist): A proud seamstress. Wants: Save her shop");
  });

  it("writes a Word file", () => {
    const bytes = docxFrom([{ kind: "title", text: "Jochebed & co" }, { kind: "p", text: "<one>" }]);
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
    expect(new TextDecoder().decode(bytes)).toContain("Jochebed &amp; co");
  });

  it("searches Wikipedia for films and series, and checks AI suggestions", async () => {
    const pages = { query: { pages: {
      1: { title: "King of Boys", description: "2018 Nigerian film", fullurl: "https://en.wikipedia.org/wiki/King_of_Boys", index: 1 },
      2: { title: "Blood Sisters (TV series)", description: "2022 Nigerian television series", fullurl: "https://en.wikipedia.org/wiki/Blood_Sisters_(TV_series)", index: 2 },
      3: { title: "Lagos", description: "Largest city in Nigeria", index: 3 },
    } } };
    const found = await searchTitles("king", () => respond(pages));
    expect(found.map((item) => [item.title, item.year, item.kind])).toEqual([["King of Boys", "2018", "Film"], ["Blood Sisters", "2022", "Series"]]);
    const ai = parseComps('Here {"titles":[{"title":"King of Boys","year":"2018","type":"Film","why":"crime matriarch"},{"title":"Made Up Film","year":2021}]}');
    expect(ai).toHaveLength(2);
    expect((await confirmTitle(ai[0], () => respond(pages))).confirmed).toBe(true);
    expect((await confirmTitle(ai[1], () => respond(pages))).confirmed).toBe(false);
    expect((await confirmTitle(ai[0], () => Promise.reject(new Error("offline")))).confirmed).toBe(false);
    expect(() => parseComps('{"titles":[]}')).toThrow(/didn't suggest/u);
  });
});
