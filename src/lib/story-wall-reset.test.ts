import { describe, expect, it } from "vitest";
import { activeArrangement, addCard, addCharacter, addNote, cardsIn, createWall, numberScenes, placeCard, placedCounts, resetAll, resetContainer, sceneOf, swapCards } from "./story-wall";

function setup() {
  let wall = createWall({ format: "Series", count: 3 });
  wall = addCharacter(wall, { name: "Jochebed" }).wall; const jo = wall.characters[0];
  const ids: string[] = [];
  for (let i = 0; i < 4; i += 1) { const made = addCard(wall, { ownerId: jo.id, shortTitle: `Scene ${i + 1}` }); wall = made.wall; ids.push(made.card.id); }
  const [ep1, ep2] = wall.containers.map((item) => item.id);
  wall = placeCard(wall, ids[0], ep1); wall = placeCard(wall, ids[1], ep1); wall = placeCard(wall, ids[2], ep2);
  wall = addNote(wall, "Ad break", { containerId: ep1 }).wall;
  wall = numberScenes(numberScenes(wall, ep1), ep2);
  return { wall, ids, ep1, ep2 };
}

describe("Story Wall resets", () => {
  it("resets one episode only, notes included, and drops its scene numbers", () => {
    const { wall, ids, ep1, ep2 } = setup();
    expect(placedCounts(wall)).toEqual({ cards: 3, notes: 1, containers: 2 });
    const reset = resetContainer(wall, ep1);
    expect(cardsIn(reset, ep1)).toHaveLength(0);
    expect(cardsIn(reset, ep2).map((card) => card.id)).toEqual([ids[2]]);
    expect(sceneOf(reset, ids[0])).toBeUndefined();
    expect(sceneOf(reset, ids[2])).toBe("EP-02 Sc.01");
    expect(reset.containers).toEqual(wall.containers);
    expect(reset.cards).toEqual(wall.cards);
  });

  it("resets every episode, optionally keeping a copy of the arrangement as it was", () => {
    const { wall, ids } = setup();
    const plain = resetAll(wall);
    expect(activeArrangement(plain).placements).toHaveLength(0);
    expect(plain.arrangements).toHaveLength(1);
    const kept = resetAll(wall, { keepCopy: true });
    expect(kept.arrangements.map((item) => item.name)).toEqual(["Main arrangement", "Main arrangement (before reset)"]);
    expect(kept.activeArrangementId).toBe(wall.activeArrangementId);
    expect(activeArrangement(kept).placements).toHaveLength(0);
    const copy = kept.arrangements[1];
    expect(copy.placements).toEqual(activeArrangement(wall).placements);
    expect(copy.placements.find((item) => item.cardId === ids[0])?.scene).toBe("EP-01 Sc.01");
    expect(kept.cards).toEqual(wall.cards);
  });
});

describe("Story Wall swap", () => {
  it("swaps two cards in an episode (numbers stay with their cards) and across episodes (moving cards lose numbers)", () => {
    const { wall, ids, ep1, ep2 } = setup();
    let next = placeCard(wall, ids[3], ep1); // ep1: 0, 1, note, 3
    next = swapCards(next, ids[0], ids[3]);
    expect(cardsIn(next, ep1).filter((card) => card.kind !== "note").map((card) => card.id)).toEqual([ids[3], ids[1], ids[0]]);
    expect(sceneOf(next, ids[0])).toBe("EP-01 Sc.01");
    next = swapCards(next, ids[1], ids[2]);
    expect(cardsIn(next, ep2).map((card) => card.id)).toEqual([ids[1]]);
    expect(cardsIn(next, ep1).filter((card) => card.kind !== "note").map((card) => card.id)).toEqual([ids[3], ids[2], ids[0]]);
    expect(sceneOf(next, ids[1])).toBeUndefined(); expect(sceneOf(next, ids[2])).toBeUndefined();
    expect(swapCards(wall, ids[0], ids[3])).toEqual(wall); // ids[3] isn't in an episode
  });
});
