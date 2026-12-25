import { describe, expect, it } from "vitest";
import { activeArrangement, addArrangement, addArrangementWithEpisodes, asMain, cardsIn, containersFor, deleteArrangement, demoWall, mainArrangementId, makeMain, ownContainers, placeCard, sharedContainers, switchArrangement } from "./story-wall";
import { episodesFromStages, treatmentFromWall } from "./pitch";
import { defaultProjectData } from "../types";

const when = new Date("2026-12-25T12:00:00Z");

describe("Main arrangement", () => {
  it("is the first arrangement on an existing wall and other stages read it whatever is open", () => {
    const wall = demoWall();
    const mainId = wall.activeArrangementId;
    expect(mainArrangementId(wall)).toBe(mainId);
    const cut = addArrangementWithEpisodes(wall, "Rough cut 1 (AI)", [{ name: "Episode 1", title: "AI" }]);
    const placed = placeCard(cut.wall, wall.cards[0].id, cut.containerIds[0]);
    expect(placed.activeArrangementId).toBe(cut.arrangementId);
    expect(mainArrangementId(placed)).toBe(mainId);
    expect(asMain(placed).activeArrangementId).toBe(mainId);
    const data = { ...defaultProjectData(), storyWall: placed };
    expect(episodesFromStages(data).map((e) => e.id)).toEqual(wall.containers.map((c) => c.id));
    expect(treatmentFromWall(data)).toBe(treatmentFromWall({ ...defaultProjectData(), storyWall: wall }));
  });

  it("makes a polished rough cut the Main, keeping the old Main (and its episodes) as a backup", () => {
    const wall = demoWall();
    const mainId = wall.activeArrangementId;
    const mainBefore = activeArrangement(wall);
    const alt = addArrangement(wall, "Alternative", true); // also uses the shared episodes
    const altId = alt.activeArrangementId;
    const cut = addArrangementWithEpisodes(switchArrangement(alt, mainId), "Rough cut 1 (AI)", [{ name: "Episode 1", title: "First" }, { name: "Episode 2" }]);
    let next = placeCard(cut.wall, wall.cards[0].id, cut.containerIds[1]);
    next = makeMain(next, cut.arrangementId, when);
    expect(mainArrangementId(next)).toBe(cut.arrangementId);
    expect(next.activeArrangementId).toBe(cut.arrangementId);
    expect(activeArrangement(next).name).toBe(mainBefore.name);
    // The rough cut's episodes are now the shared ones.
    expect(sharedContainers(next).map((c) => c.id)).toEqual(cut.containerIds);
    expect(cardsIn(next, cut.containerIds[1]).map((c) => c.id)).toEqual([wall.cards[0].id]);
    // The old Main keeps its episodes and placements exactly, renamed as a backup.
    const old = switchArrangement(next, mainId);
    expect(activeArrangement(old).name).toBe(`${mainBefore.name} (before 25 Dec)`);
    expect(activeArrangement(old).placements).toEqual(mainBefore.placements);
    expect(containersFor(old).map((c) => c.id)).toEqual(wall.containers.map((c) => c.id));
    for (const c of wall.containers) expect(cardsIn(old, c.id)).toEqual(cardsIn(wall, c.id));
    // Another arrangement that used the old shared episodes keeps the same layout on its own copies.
    const altAfter = switchArrangement(next, altId);
    expect(ownContainers(altAfter, altId).map((c) => c.name)).toEqual(wall.containers.map((c) => c.name));
    expect(containersFor(altAfter).map((c) => cardsIn(altAfter, c.id).map((x) => x.id))).toEqual(wall.containers.map((c) => cardsIn(wall, c.id).map((x) => x.id)));
    // Other stages now read the new Main.
    expect(episodesFromStages({ ...defaultProjectData(), storyWall: switchArrangement(next, mainId) }).map((e) => e.id)).toEqual(cut.containerIds);
  });

  it("marks an arrangement that uses the shared episodes as Main without moving episodes", () => {
    const wall = demoWall();
    const alt = addArrangement(wall, "Alternative", true);
    const next = makeMain(alt, alt.activeArrangementId, when);
    expect(next.containers).toEqual(wall.containers);
    expect(mainArrangementId(next)).toBe(alt.activeArrangementId);
    expect(makeMain(next, alt.activeArrangementId)).toBe(next);
  });

  it("falls back sensibly when the Main arrangement is deleted", () => {
    const wall = demoWall();
    const alt = addArrangement(wall, "Alternative", true);
    const next = deleteArrangement(makeMain(alt, alt.activeArrangementId, when), alt.activeArrangementId);
    expect(mainArrangementId(next)).toBe(wall.activeArrangementId);
  });
});
