import { describe, expect, it } from "vitest";
import { addCharacter, addNewCard, cardsIn, createWall, deleteCard, importEntries, nextNewCardRef, numberScenes, placeCard, sceneOf } from "./story-wall";

describe("Newly created cards (NCC)", () => {
  it("numbers hand-made cards NCC-01… at the top of Unassigned, newest first, never reusing a number", () => {
    let wall = addCharacter(createWall({ format: "Series", count: 2 }), { name: "Jochebed" }).wall;
    const jo = wall.characters[0];
    wall = importEntries(wall, [{ ref: "JOCHEBED-01", text: "One" }, { ref: "JOCHEBED-02", text: "Two" }], jo.id, "f.docx");
    const a = addNewCard(wall, jo.id); wall = a.wall;
    const b = addNewCard(wall, jo.id); wall = b.wall;
    expect([a.card.ref, b.card.ref]).toEqual(["NCC-01", "NCC-02"]);
    expect(cardsIn(wall, null).map((card) => card.ref)).toEqual(["NCC-02", "NCC-01", "JOCHEBED-01", "JOCHEBED-02"]);
    expect(b.card.ownerId).toBe(jo.id);
    wall = deleteCard(wall, b.card.id);
    expect(nextNewCardRef(wall)).toBe("NCC-03");
    // the character's own numbering is unaffected
    expect(importEntries(wall, [{ ref: "", text: "Three" }], jo.id, "g.docx").cards.at(-1)?.ref).toBe("JOCHEBED-03");
    // in an episode it takes a scene number like any card; out again, NCC-01 shows
    const ep1 = wall.containers[0].id;
    wall = numberScenes(placeCard(wall, a.card.id, ep1), ep1);
    expect(sceneOf(wall, a.card.id)).toBe("EP-01 Sc.01");
    wall = placeCard(wall, a.card.id, null);
    expect(sceneOf(wall, a.card.id)).toBeUndefined();
    expect(wall.cards.find((card) => card.id === a.card.id)?.ref).toBe("NCC-01");
  });
});
