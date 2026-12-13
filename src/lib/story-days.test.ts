import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { sceneIndex } from "./scene-index";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";
import { assignStoryDays, parseStoryDay, shortStoryDay, storyDayChoices, storyDayGroups } from "./story-days";

const headings = [
  "EXT. TOBEX INDUSTRIES - LATE AFTERNOON", "INT. MORGUE - EVENING", "INT. TOBE'S OFFICE - MORNING", "INT. ELEVATOR – CONTINUOUS",
  "INT. MANSION - LIVING ROOM - NIGHT", "EXT. STREET - EARLY MORNING", "EXT. ROADSIDE - SAME TIME", "EXT. BUSH PATH - NIGHT (DREAM)",
  "INT. HOSPITAL - DAY (FLASHBACK)", "INT. BEDROOM - MOMENTS LATER", "INT. KITCHEN - NEXT MORNING", "EXT. MARKET - THREE WEEKS LATER",
];

function build(overrides: Record<number, string> = {}) {
  const prepared = synchroniseSceneMetadata(parseFountain(headings.map((heading, i) => `${heading}\n\nBEAT ${i}.\n`).join("\n")), defaultProjectData());
  const rows = sceneIndex(prepared.document, prepared.projectData);
  const scenes = prepared.projectData.scenes.map((scene) => { const i = rows.findIndex((row) => row.sceneId === scene.sceneId); return overrides[i] ? { ...scene, storyDay: overrides[i] } : scene; });
  return { rows, days: assignStoryDays(rows, scenes) };
}

describe("story days", () => {
  it("counts days from the headings: back to morning starts a new day, CONTINUOUS and SAME TIME carry on", () => {
    const { rows, days } = build();
    expect(rows.map((row) => days.get(row.sceneId)!.label)).toEqual([
      "Day 1", "Night 1", "Day 2", "Day 2", "Night 2", "Day 3", "Day 3", "Night 3", "Flashback", "Night 3", "Day 4", "Day 5",
    ]);
    expect(days.get(rows[7].sceneId)!.dream).toBe(true);
    expect(days.get(rows[2].sceneId)!.reason).toBe("Night to morning");
  });

  it("a day set by hand anchors the scenes after it", () => {
    const { rows, days } = build({ 2: "Day 5" });
    const labels = rows.map((row) => days.get(row.sceneId)!.label);
    expect(labels.slice(0, 6)).toEqual(["Day 1", "Night 1", "Day 5", "Day 5", "Night 5", "Day 6"]);
    expect(days.get(rows[2].sceneId)).toMatchObject({ manual: true, automatic: "Day 2" });
  });

  it("groups scenes by story day in story order", () => {
    const { rows, days } = build();
    const groups = storyDayGroups(rows, days);
    expect(groups.map((group) => `${group.label}:${group.rows.length}`)).toEqual(["Day 1:1", "Night 1:1", "Day 2:2", "Night 2:1", "Day 3:2", "Night 3:2", "Day 4:1", "Day 5:1", "Flashback:1"]);
    expect(storyDayChoices(days).slice(-3)).toEqual(["Day 6", "Night 6", "Flashback"]);
  });

  it("reads labels typed in short form", () => {
    expect(parseStoryDay("n2")).toEqual({ day: 2, night: true, flashback: false });
    expect(shortStoryDay("Day 12")).toBe("D12");
    expect(shortStoryDay("Flashback")).toBe("FB");
  });
});
