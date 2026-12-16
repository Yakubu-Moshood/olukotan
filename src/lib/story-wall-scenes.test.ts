import { describe, expect, it } from "vitest";
import { addArrangement, addCard, addCharacter, addNote, breakdownMarkdown, clearScenes, containerCode, createWall, hasScenes, numberScenes, placeCard, sceneOf, setScene } from "./story-wall";

function setup() {
  let wall = createWall({ format: "Series", count: 2 });
  wall = addCharacter(wall, { name: "Jochebed" }).wall; const jo = wall.characters[0];
  wall = addCharacter(wall, { name: "Amram" }).wall; const am = wall.characters[1];
  const ids: string[] = [];
  for (const [owner, title] of [[jo, "Hides the baby"], [am, "Hears the decree"], [jo, "Weaves the basket"]] as const) {
    const made = addCard(wall, { ownerId: owner.id, shortTitle: title }); wall = made.wall; ids.push(made.card.id);
  }
  const [ep1, ep2] = wall.containers.map((item) => item.id);
  for (const id of ids) wall = placeCard(wall, id, ep1);
  return { wall, ids, ep1, ep2 };
}

describe("Story Wall scene numbers", () => {
  it("numbers an episode EP-01 Sc.01… in order, skipping sticky notes, and never touches the character references", () => {
    let { wall, ids, ep1, ep2 } = setup();
    wall = addNote(wall, "Ad break", { containerId: ep1, before: ids[2] }).wall;
    expect(containerCode(wall, ep2)).toBe("EP-02");
    const refs = wall.cards.map((card) => card.ref);
    wall = numberScenes(wall, ep1);
    expect(ids.map((id) => sceneOf(wall, id))).toEqual(["EP-01 Sc.01", "EP-01 Sc.02", "EP-01 Sc.03"]);
    expect(wall.cards.map((card) => card.ref)).toEqual(refs);
    expect(hasScenes(wall, ep1)).toBe(true); expect(hasScenes(wall, ep2)).toBe(false);
  });

  it("keeps numbers when reordering in the episode, drops them when the card leaves it, and renumbers on request", () => {
    let { wall, ids, ep1, ep2 } = setup();
    wall = numberScenes(wall, ep1);
    wall = placeCard(wall, ids[2], ep1, ids[0]); // move Sc.03 to the top
    expect(sceneOf(wall, ids[2])).toBe("EP-01 Sc.03");
    wall = numberScenes(wall, ep1); // Renumber
    expect(ids.map((id) => sceneOf(wall, id))).toEqual(["EP-01 Sc.02", "EP-01 Sc.03", "EP-01 Sc.01"]);
    wall = placeCard(wall, ids[1], ep2);
    expect(sceneOf(wall, ids[1])).toBeUndefined();
    wall = placeCard(wall, ids[0], null);
    expect(sceneOf(wall, ids[0])).toBeUndefined();
  });

  it("edits, clears, and belongs to the arrangement; the breakdown shows scene numbers", () => {
    let { wall, ids, ep1 } = setup();
    wall = setScene(wall, ids[0], " EP-01 Sc.01A ");
    expect(sceneOf(wall, ids[0])).toBe("EP-01 Sc.01A");
    const alternative = addArrangement(wall, "Alt", true);
    wall = numberScenes(alternative, ep1);
    expect(sceneOf(wall, ids[1])).toBe("EP-01 Sc.02");
    expect(breakdownMarkdown("T", wall)).toContain("1. EP-01 Sc.01 · **Hides the baby**");
    wall = setScene(wall, ids[1], "");
    expect(sceneOf(wall, ids[1])).toBeUndefined();
    wall = clearScenes(wall, ep1);
    expect(hasScenes(wall)).toBe(false);
  });
});
