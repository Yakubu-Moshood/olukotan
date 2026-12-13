import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { sceneBreakdowns } from "./breakdown";
import { addShootDay, autoSchedule, buildBoard, castNumbers, moveShootDay, moveStrip, removeShootDay, scheduleCsv, setOf, shootDates } from "./schedule";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";

const scenes = [
  ["INT. MANSION - LIVING ROOM - DAY", ["ADA", "TOBE"]], ["EXT. MARKET - DAY", ["ADA"]], ["INT. MANSION - STUDY - NIGHT", ["TOBE"]],
  ["EXT. MARKET - NIGHT", ["ADA", "BISI"]], ["INT. MANSION - KITCHEN - DAY", ["ADA"]],
] as const;
function sheets() {
  const text = scenes.map(([heading, cast]) => `${heading}\n\nSomething happens.\n\n${cast.map((name) => `${name}\nA line.\n`).join("\n")}`).join("\n");
  const prepared = synchroniseSceneMetadata(parseFountain(text), defaultProjectData());
  return sceneBreakdowns(prepared.document, prepared.projectData);
}

describe("stripboard", () => {
  it("numbers cast by how many scenes they're in", () => {
    expect(castNumbers(sheets()).map((row) => `${row.number}. ${row.name} (${row.scenes})`)).toEqual(["1. ADA (4)", "2. TOBE (2)", "3. BISI (1)"]);
    expect(setOf("MANSION - STUDY")).toBe("MANSION");
  });

  it("moves strips between shoot days and back, and keeps the order asked for", () => {
    const list = sheets(); const ids = list.map((sheet) => sheet.scene.sceneId);
    let schedule = addShootDay(addShootDay());
    const [d1, d2] = schedule.days.map((day) => day.id);
    schedule = moveStrip(schedule, ids[0], d1); schedule = moveStrip(schedule, ids[4], d1, ids[0]); schedule = moveStrip(schedule, ids[1], d2);
    let board = buildBoard(list, schedule);
    expect(board.days.map((day) => day.strips.map((strip) => strip.sheet.scene.ordinal))).toEqual([[5, 1], [2]]);
    expect(board.days[0].cast).toEqual([1, 2]);
    expect(board.unscheduled.map((strip) => strip.sheet.scene.ordinal)).toEqual([3, 4]);
    schedule = moveStrip(schedule, ids[0], null); schedule = moveShootDay(schedule, d2, -1);
    board = buildBoard(list, schedule);
    expect(board.days.map((day) => day.strips.map((strip) => strip.sheet.scene.ordinal))).toEqual([[2], [5]]);
    board = buildBoard(list, removeShootDay(schedule, d1));
    expect(board.unscheduled.map((strip) => strip.sheet.scene.ordinal)).toEqual([1, 3, 4, 5]);
  });

  it("auto-schedules by set, day scenes before nights, within the page target", () => {
    const list = sheets();
    const schedule = autoSchedule({ days: [], eighthsPerDay: 40 }, buildBoard(list, undefined));
    const board = buildBoard(list, schedule);
    expect(board.days.map((day) => day.strips.map((strip) => `${strip.set} ${strip.night ? "N" : "D"}`))).toEqual([["MANSION D", "MANSION D", "MANSION N", "MARKET D", "MARKET N"]]);
    const tight = buildBoard(list, autoSchedule({ days: [], eighthsPerDay: 1 }, buildBoard(list, undefined)));
    expect(tight.days.length).toBe(5);
    expect(tight.unscheduled).toEqual([]);
    expect(scheduleCsv(board).split("\r\n")[0]).toBe("Shoot Day,Date,Scene,INT/EXT,Set,Heading,Day/Night,Story Day,Pages,Cast");
  });

  it("dates shoot days from the start date, skipping days off", () => {
    const dates = shootDates({ days: [], startDate: "2027-01-08", daysOff: [0] }, 3).map((date) => date!.toISOString().slice(0, 10));
    expect(dates).toEqual(["2027-01-08", "2027-01-09", "2027-01-11"]);
  });
});
