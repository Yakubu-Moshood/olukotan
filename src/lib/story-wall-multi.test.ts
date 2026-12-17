import { describe, expect, it } from "vitest";
import { addCharacter, addNewCard, addNote, cardsIn, createWall, deleteCards, nextNewCardRef, numberScenes, placeCard, placeCards, sceneOf } from "./story-wall";

describe("Story Wall: several cards at once", () => {
  it("deletes several cards and notes in one step, from every arrangement, without reusing references", () => {
    let wall = addCharacter(createWall({ format: "Series", count: 2 }), { name: "Jochebed" }).wall;
    const jo = wall.characters[0].id, ep1 = wall.containers[0].id;
    const ids: string[] = [];
    for (let i = 0; i < 4; i += 1) { const made = addNewCard(wall, jo); wall = made.wall; ids.push(made.card.id); }
    const note = addNote(wall, "Ad break", { containerId: ep1 }); wall = note.wall;
    wall = placeCard(wall, ids[0], ep1);
    wall = deleteCards(wall, [ids[0], ids[2], note.card.id]);
    expect(wall.cards.map((card) => card.ref)).toEqual(["NCC-04", "NCC-02"]);
    expect(cardsIn(wall, ep1)).toHaveLength(0);
    expect(nextNewCardRef(wall)).toBe("NCC-05");
  });

  it("moves several cards to an episode in order (keeping numbers of cards already there) or back to Unassigned", () => {
    let wall = addCharacter(createWall({ format: "Series", count: 2 }), { name: "Jochebed" }).wall;
    const jo = wall.characters[0].id, [ep1, ep2] = wall.containers.map((item) => item.id);
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) { const made = addNewCard(wall, jo); wall = made.wall; ids.push(made.card.id); }
    wall = numberScenes(placeCard(wall, ids[2], ep1), ep1);
    wall = placeCards(wall, [ids[2], ids[0], ids[1]], ep1);
    expect(cardsIn(wall, ep1).map((card) => card.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(sceneOf(wall, ids[2])).toBe("EP-01 Sc.01");
    wall = placeCards(wall, [ids[0], ids[1]], ep2);
    expect(cardsIn(wall, ep2).map((card) => card.id)).toEqual([ids[0], ids[1]]);
    wall = placeCards(wall, [ids[2], ids[0]], null);
    expect(cardsIn(wall, ep1)).toHaveLength(0); expect(sceneOf(wall, ids[2])).toBeUndefined();
  });
});
