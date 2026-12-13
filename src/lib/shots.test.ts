import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { sceneIndex } from "./scene-index";
import { addShot, duplicateShot, moveShot, orphanShots, removeShot, shotLetter, shotListCsv, shotsFor, updateShot } from "./shots";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";

function rows() {
  const prepared = synchroniseSceneMetadata(parseFountain("INT. MORGUE - NIGHT\n\nCold light.\n\nEXT. BRIDGE - DAY\n\nTraffic.\n"), defaultProjectData());
  return sceneIndex(prepared.document, prepared.projectData);
}

describe("shot lists", () => {
  it("labels shots from the scene number: A … Z, AA", () => {
    expect([0, 1, 25, 26, 27].map(shotLetter)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });

  it("adds, edits, reorders, duplicates and deletes shots within a scene", () => {
    const scenes = rows(); const [morgue, bridge] = scenes;
    let { shots, shot: a } = addShot(undefined, morgue.sceneId, undefined, { size: "WS", description: "The morgue." });
    ({ shots } = addShot(shots, bridge.sceneId, undefined, { size: "EWS" }));
    const added = addShot(shots, morgue.sceneId, undefined, { size: "CU" }); shots = added.shots;
    // The new morgue shot sits with the other morgue shots, not after the bridge.
    expect(shots.map((shot) => shot.size)).toEqual(["WS", "CU", "EWS"]);
    shots = moveShot(shots, added.shot.id, -1);
    expect(shotsFor(shots, morgue.sceneId).map((shot) => shot.size)).toEqual(["CU", "WS"]);
    expect(moveShot(shots, added.shot.id, -1)).toEqual(shots); // already first in its scene
    shots = updateShot(shots, a.id, { lens: "35mm", done: true });
    shots = duplicateShot(shots, a.id).shots;
    expect(shotsFor(shots, morgue.sceneId).map((shot) => [shot.size, shot.lens, Boolean(shot.done)])).toEqual([["CU", undefined, false], ["WS", "35mm", true], ["WS", "35mm", false]]);
    shots = removeShot(shots, added.shot.id);
    const csv = shotListCsv(scenes, shots).split("\r\n");
    expect(csv[0]).toBe("Shot,Scene,Heading,Size,Angle,Movement,Lens,Equipment,Description,Cast,Notes,Storyboard,Done");
    expect(csv.slice(1).map((line) => line.split(",").slice(0, 4).join(","))).toEqual(["1A,1,INT. MORGUE - NIGHT,WS", "1B,1,INT. MORGUE - NIGHT,WS", "2A,2,EXT. BRIDGE - DAY,EWS"]);
    expect(orphanShots([...shots, { id: "x", sceneId: "gone" }], scenes).map((shot) => shot.id)).toEqual(["x"]);
  });
});
