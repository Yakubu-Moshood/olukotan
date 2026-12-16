import { describe, expect, it, vi } from "vitest";
import { addStoryPieces, parseAiBeats, piecesByParagraph, piecesWithAi } from "./character-story";
import { addCard, addCharacter, cardsIn, chronologyFor, createWall } from "./story-wall";

const story = "Segilola grows up in Ibadan, the only daughter of a market trader.\n\nAt nineteen she meets Tobe at a wedding in Lagos. He promises her a different life.\n\nAfter Tobe's death she finds the second phone.";
function setup() {
  let wall = createWall({ format: "Series", count: 2 });
  const made = addCharacter(wall, { name: "Segilola", prefix: "SEGI" }); wall = made.wall;
  return { wall, segi: made.character };
}

describe("character story import", () => {
  it("breaks a written story by paragraph, keeping the words exactly", () => {
    expect(piecesByParagraph(story).map((piece) => piece.text)).toEqual([
      "Segilola grows up in Ibadan, the only daughter of a market trader.", "At nineteen she meets Tobe at a wedding in Lagos. He promises her a different life.", "After Tobe's death she finds the second phone.",
    ]);
  });

  it("puts the pieces in Unassigned as sticky notes by default, in one step, marked as the character's story", () => {
    const { wall, segi } = setup();
    const next = addStoryPieces(wall, segi.id, piecesByParagraph(story), "notes", { filename: "segilola.docx", ai: false }, "2026-12-16T04:10:00Z");
    const notes = cardsIn(next, null);
    expect(notes.map((card) => [card.kind, card.description.slice(0, 22), card.source?.mode, card.source?.characterId, card.source?.ai])).toEqual([
      ["note", "Segilola grows up in I", "character-story", segi.id, false], ["note", "At nineteen she meets ", "character-story", segi.id, false], ["note", "After Tobe's death she", "character-story", segi.id, false],
    ]);
    expect(chronologyFor(next, segi.id)).toEqual([]); // notes don't sit on the timeline
  });

  it("or as the character's own cards, on their timeline after their existing cards", () => {
    let { wall, segi } = setup();
    wall = addCard(wall, { ownerId: segi.id, shortTitle: "Existing" }).wall;
    const pieces = [{ id: "1", title: "Market childhood", text: "She sells pepper with her mother.", movement: "Onset & Complication" }, { id: "2", text: "She marries Tobe against her mother's wishes and moves to Lagos for good.", movement: "Escalation" }, { id: "3", text: "Ends.", movement: "Unknown movement" }];
    const next = addStoryPieces(wall, segi.id, pieces, "cards", { ai: true });
    expect(chronologyFor(next, segi.id).map((card) => [card.ref, card.shortTitle, card.movement])).toEqual([
      ["SEGI-01", "Existing", "Onset & Complication"], ["SEGI-02", "Market childhood", "Onset & Complication"], ["SEGI-03", "She marries Tobe against her mother's wishes…", "Escalation"], ["SEGI-04", "Ends.", "Onset & Complication"],
    ]);
    expect(cardsIn(next, null).every((card) => card.source?.mode !== "character-story" || card.source.ai)).toBe(true);
  });

  it("asks Claude for story beats with the character's movements, and reads the answer safely", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: 'Here: {"beats":[{"title":"Ibadan girlhood","text":"Segilola grows up selling pepper.","movement":"Onset & Complication"},{"title":"","text":"She meets Tobe.","movement":"Made up"},{"text":""}]}' }] }), { status: 200 }));
    const pieces = await piecesWithAi({ apiKey: "k", model: "claude-sonnet-5-5" }, "Segilola", ["Onset & Complication", "Escalation"], story, fetcher as unknown as typeof fetch);
    expect(pieces.map((piece) => [piece.title, piece.text, piece.movement])).toEqual([["Ibadan girlhood", "Segilola grows up selling pepper.", "Onset & Complication"], [undefined, "She meets Tobe.", undefined]]);
    const body = JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.system).toContain('"Onset & Complication", "Escalation"');
    expect(body.messages[0].content).toContain("Character: Segilola");
    expect(() => parseAiBeats("Sorry.", [])).toThrow(/couldn't be read/u);
    expect(() => parseAiBeats('{"beats":[]}', [])).toThrow(/didn't find any beats/u);
  });
});
