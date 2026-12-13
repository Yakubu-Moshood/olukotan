import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { breakdownItems, sceneBreakdowns, tagText } from "./breakdown";
import { addLine, budgetCsv, formatMoney, removeLine, topSheet, withLine, withRowRate, withStarterLines } from "./budget";
import { addCrew } from "./contacts";
import { addShootDay, buildBoard, moveStrip } from "./schedule";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";

const text = ["EXT. TOBEX INDUSTRIES - DAY", "", "An ambulance waits.", "", "ABAYOMI", "Go.", "", "DOZIE", "Now.", "",
  "INT. MANSION - NIGHT", "", "Rain.", "", "ABAYOMI", "Sleep."].join("\n");

function setup() {
  const prepared = synchroniseSceneMetadata(parseFountain(text), defaultProjectData());
  const at = prepared.document.elements[1].text.indexOf("ambulance");
  const tagged = tagText(prepared.document, prepared.projectData, 1, at, at + 9, "vehicles", "Ambulance");
  const sheets = sceneBreakdowns(tagged.document, tagged.projectData);
  let schedule = addShootDay(addShootDay());
  schedule = moveStrip(schedule, sheets[0].scene.sceneId, schedule.days[0].id);
  schedule = moveStrip(schedule, sheets[1].scene.sceneId, schedule.days[1].id);
  schedule = addCrew(schedule, { name: "Kunle", role: "DOP" }).schedule;
  return { sheets, schedule, items: breakdownItems(tagged.projectData) };
}

describe("budget", () => {
  it("costs cast, crew, locations and breakdown items from the schedule", () => {
    let { sheets, schedule, items } = setup();
    let board = buildBoard(sheets, schedule);
    const rows = topSheet(board, schedule, items).rows;
    const find = (label: string) => rows.find((row) => row.label.includes(label))!;
    // Abayomi works both days, Dozie one; crew every day; each set one day; the ambulance the day its scene shoots.
    expect([find("ABAYOMI").quantity, find("DOZIE").quantity, find("DOP").quantity, find("TOBEX").quantity, find("Ambulance").quantity]).toEqual([2, 1, 2, 1, 1]);
    for (const [label, rate] of [["ABAYOMI", 150000], ["DOZIE", 80000], ["DOP", 120000], ["TOBEX", 50000], ["Ambulance", 60000]] as const) ({ schedule, items } = withRowRate(schedule, items, find(label), rate));
    schedule = withStarterLines({ ...schedule, budget: { currency: "NGN", contingency: 10 } });
    const generator = schedule.budget!.lines!.find((line) => line.description.startsWith("Generator"))!;
    schedule = withLine(schedule, generator.id, { rate: 45000 }); // per day → 2 shoot days
    schedule = addLine(schedule, "post"); const extra = schedule.budget!.lines!.at(-1)!;
    schedule = withLine(schedule, extra.id, { description: "Subtitles", rate: 30000, unit: "item", quantity: 3 });
    schedule = removeLine(withLine(schedule, extra.id, {}), schedule.budget!.lines![0].id); // drop "Screenplay" (no rate)
    board = buildBoard(sheets, schedule);
    const sheet = topSheet(board, schedule, items);
    const group = (id: string) => sheet.groups.find((item) => item.id === id)!.total;
    expect([group("cast"), group("crew"), group("locations"), group("transport"), group("power"), group("post")]).toEqual([380000, 240000, 50000, 60000, 90000, 90000]);
    expect(sheet.sections.map((section) => [section.label, section.total])).toEqual([["Above the line", 380000], ["Production", 440000], ["Post-production", 90000], ["Other", 0]]);
    expect([sheet.subtotal, sheet.contingency, sheet.total, sheet.perDay]).toEqual([910000, 91000, 1001000, 500500]);
    expect(sheet.missing).toBeGreaterThan(0); // the starter lines still without a rate
    expect([formatMoney(sheet.total, "NGN"), formatMoney(1500, "GBP")]).toEqual(["₦1,001,000", "£1,500"]);
    const csv = budgetCsv(sheet).split("\r\n");
    expect(csv[0]).toBe("Section,Account,Line,Detail,Rate,Per,Qty,Total (NGN)");
    expect(csv).toContain("Above the line,Cast,1. ABAYOMI,,150000,day,2,300000");
    expect(csv.at(-1)).toBe(",,TOTAL,,,,,1001000");
  });
});
