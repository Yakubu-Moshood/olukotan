import { describe, expect, it } from "vitest";
import {
  activeArrangement, addArrangement, addArrangementWithEpisodes, addContainer, cardsIn, compareArrangements, containerCode, containerLabel, containersFor,
  deleteArrangement, demoWall, numberScenes, ownContainers, placeCard, presentationOrder, removeContainer, renameContainer, setContainerTitle, sharedContainers,
  switchArrangement, validateWall,
} from "./story-wall";

const sceneCards = (wall: ReturnType<typeof demoWall>) => wall.cards.filter((card) => card.kind !== "note");

describe("episodes per arrangement", () => {
  it("leaves an existing wall exactly as it was", () => {
    const wall = demoWall();
    expect(containersFor(wall)).toEqual(wall.containers);
    expect(sharedContainers(wall)).toEqual(wall.containers);
    const copy = addArrangement(wall, "Try 2", true);
    expect(copy.containers).toEqual(wall.containers);
    expect(containersFor(copy)).toEqual(wall.containers);
  });

  it("gives a new arrangement its own episodes without touching the main one", () => {
    const wall = demoWall();
    const mainId = wall.activeArrangementId;
    const made = addArrangementWithEpisodes(wall, "Rough cut 1 (AI)", [{ name: "Episode 1", title: "The Debt" }, { name: "Episode 2" }]);
    let next = made.wall;
    expect(activeArrangement(next).name).toBe("Rough cut 1 (AI)");
    expect(containersFor(next).map(containerLabel)).toEqual(["Episode 1 · The Debt", "Episode 2"]);
    expect(containersFor(next, mainId)).toEqual(wall.containers);
    // Adding and placing inside the rough cut stays in the rough cut.
    next = addContainer(next, "Episode 3", "Homecoming");
    expect(ownContainers(next, made.arrangementId)).toHaveLength(3);
    expect(sharedContainers(next)).toEqual(wall.containers);
    const card = sceneCards(next)[0];
    next = placeCard(next, card.id, made.containerIds[0]);
    next = renameContainer(next, made.containerIds[0], "Pilot");
    expect(cardsIn(next, made.containerIds[0]).map((item) => item.id)).toEqual([card.id]);
    expect(containerCode(next, made.containerIds[1])).toBe("EP-02");
    expect(numberScenes(next, made.containerIds[0]).arrangements.find((a) => a.id === made.arrangementId)!.placements[0].scene).toBe("EP-01 Sc.01");
    expect(presentationOrder(next).every(({ container }) => container.arrangementId === made.arrangementId)).toBe(true);
    // Main is untouched.
    const main = switchArrangement(next, mainId);
    expect(containersFor(main)).toEqual(wall.containers);
    expect(activeArrangement(main)).toEqual(activeArrangement(wall));
  });

  it("copies own episodes when a rough cut is duplicated, and deletes them with it", () => {
    const made = addArrangementWithEpisodes(demoWall(), "Rough cut", [{ name: "Episode 1" }, { name: "Episode 2" }]);
    const card = sceneCards(made.wall)[0];
    const placed = placeCard(made.wall, card.id, made.containerIds[1]);
    const copy = addArrangement(placed, "Rough cut copy", true);
    const copyId = copy.activeArrangementId;
    expect(ownContainers(copy, copyId)).toHaveLength(2);
    expect(ownContainers(copy, copyId).map((item) => item.id)).not.toContain(made.containerIds[1]);
    expect(cardsIn(copy, ownContainers(copy, copyId)[1].id).map((item) => item.id)).toEqual([card.id]);
    // Renaming in the copy leaves the original alone.
    const renamed = setContainerTitle(copy, ownContainers(copy, copyId)[0].id, "New title");
    expect(ownContainers(renamed, made.arrangementId)[0].title).toBeUndefined();
    const deleted = deleteArrangement(renamed, made.arrangementId);
    expect(deleted.containers.some((item) => item.arrangementId === made.arrangementId)).toBe(false);
    expect(ownContainers(deleted, copyId)).toHaveLength(2);
    expect(sharedContainers(deleted)).toEqual(sharedContainers(placed));
  });

  it("compares arrangements with different episode sets by episode position", () => {
    const wall = demoWall();
    const mainId = wall.activeArrangementId;
    const card = sceneCards(wall).find((item) => activeArrangement(wall).placements.some((p) => p.cardId === item.id && p.containerId === wall.containers[0].id))!;
    const made = addArrangementWithEpisodes(wall, "Rough cut", wall.containers.map((item) => ({ name: item.name })));
    const next = placeCard(made.wall, card.id, made.containerIds[0]);
    const result = compareArrangements(next, mainId, made.arrangementId);
    expect(result.moved.has(card.id)).toBe(false);
    expect(result.right.map((column) => column.container.id)).toEqual(made.containerIds);
  });

  it("titles an episode and clears the title", () => {
    const wall = demoWall();
    const id = wall.containers[0].id;
    const titled = setContainerTitle(wall, id, "  The Debt ");
    expect(containerLabel(titled.containers[0])).toBe(`${wall.containers[0].name} · The Debt`);
    expect(setContainerTitle(titled, id, "").containers[0].title).toBeUndefined();
  });

  it("removing a shared episode still works and orphan episodes are dropped on restore", () => {
    const made = addArrangementWithEpisodes(demoWall(), "Rough cut", [{ name: "Episode 1" }]);
    const removed = removeContainer(made.wall, made.wall.containers[0].id);
    expect(removed.containers).toHaveLength(made.wall.containers.length - 1);
    const orphaned = { ...made.wall, arrangements: made.wall.arrangements.filter((item) => item.id !== made.arrangementId), activeArrangementId: made.wall.arrangements[0].id };
    expect(validateWall(orphaned).containers.some((item) => item.arrangementId)).toBe(false);
  });
});
