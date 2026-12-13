import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { sceneBreakdowns } from "./breakdown";
import { dayProgress, moveUnfinished, reportText, shootProgress, withReport, withSceneNote, withSceneStatus } from "./production-report";
import { addShootDay, buildBoard, moveStrip } from "./schedule";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";
import { addShot, updateShot } from "./shots";

const text = ["INT. MANSION - DAY", "", "A.", "", "EXT. MARKET - DAY", "", "B.", "", "INT. OFFICE - NIGHT", "", "C."].join("\n");
function setup() {
  const prepared = synchroniseSceneMetadata(parseFountain(text), defaultProjectData());
  // Without a page layout every scene counts as 1/8; give them sizes so the arithmetic is visible.
  const sheets = sceneBreakdowns(prepared.document, prepared.projectData).map((sheet, i) => ({ ...sheet, scene: { ...sheet.scene, eighths: [8, 12, 4][i] } }));
  const [a, b, c] = sheets.map((sheet) => sheet.scene.sceneId);
  let schedule = addShootDay(addShootDay());
  const [d1, d2] = schedule.days.map((day) => day.id);
  for (const id of [a, b]) schedule = moveStrip(schedule, id, d1);
  schedule = moveStrip(schedule, c, d2);
  return { sheets, schedule, a, b, c, d1, d2 };
}

describe("production report", () => {
  it("records a day and works out progress against the schedule", () => {
    let { sheets, schedule, a, b, d1 } = setup();
    schedule = withSceneStatus(schedule, d1, a, "complete");
    schedule = withSceneStatus(schedule, d1, b, "part");
    schedule = withSceneNote(schedule, d1, b, "Lost the light");
    schedule = withReport(schedule, d1, { wrap: "19:40", filed: true });
    let { shots, shot } = addShot(undefined, a); ({ shots } = addShot(shots, a)); shots = updateShot(shots, shot.id, { done: true });
    const board = buildBoard(sheets, schedule);
    const day = dayProgress(board, 0, shots)!;
    expect([day.planned, day.completed, day.shots, day.shotsDone]).toEqual([20, 8, 2, 1]);
    const progress = shootProgress(board, schedule);
    expect(progress).toMatchObject({ totalEighths: 24, shotEighths: 8, scheduledToDate: 20, difference: -12, daysFiled: 1, scenesComplete: 1, scenesTotal: 3, daysNeeded: 2 });
    const message = reportText("Mortal Sin", day, schedule.days[0].report!, progress, 2);
    expect(message).toContain("• Sc 2 · EXT. MARKET - DAY · 1 4/8 pg — Part shot — Lost the light");
    expect(message).toContain("Pages shot today: 1 of 2 4/8 scheduled");
    expect(message).toContain("Shoot to date: 1 of 3 pages (1/3 scenes), 1 4/8 pages behind");
  });

  it("carries unfinished scenes to the next day and keeps the day's record", () => {
    let { sheets, schedule, a, b, c, d1, d2 } = setup();
    schedule = withSceneStatus(schedule, d1, a, "complete"); schedule = withSceneStatus(schedule, d1, b, "part");
    schedule = withReport(schedule, d1, { filed: true });
    const result = moveUnfinished(schedule, d1, "next");
    expect(result.moved).toBe(1);
    const board = buildBoard(sheets, result.schedule);
    expect(board.days.map((day) => day.strips.map((strip) => strip.sceneId))).toEqual([[a], [b, c]]);
    // Day 1 still reports scene 2 as part shot.
    expect(dayProgress(board, 0)!.scenes.map((scene) => [scene.sceneId, scene.status])).toEqual([[a, "complete"], [b, "part"]]);
    // Finishing it on day 2 counts once; scheduled-to-date doesn't double count the carried scene.
    let next = withSceneStatus(result.schedule, d2, b, "complete"); next = withSceneStatus(next, d2, c, "complete"); next = withReport(next, d2, { filed: true });
    expect(shootProgress(buildBoard(sheets, next), next)).toMatchObject({ shotEighths: 24, scheduledToDate: 24, difference: 0, scenesComplete: 3 });
    // The last day carries into a new day.
    expect(moveUnfinished(withSceneStatus(result.schedule, d2, c, "not-shot"), d2, "next").schedule.days.length).toBe(3);
    expect(moveUnfinished(result.schedule, d2, "unscheduled").schedule.days[1].sceneIds).toEqual([]);
  });
});
