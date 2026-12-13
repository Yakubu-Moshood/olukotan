import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { sceneBreakdowns, tagText } from "./breakdown";
import { callSheetData, callSheetText, withCallSheet, withCastTime } from "./call-sheet";
import { addShootDay, buildBoard, moveStrip } from "./schedule";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";

const text = ["INT. MANSION - STUDY - NIGHT", "", "Tobe pours a drink into a crystal glass.", "", "TOBE", "Sit down.", "", "ADA", "No.", "",
  "EXT. MARKET - DAY", "", "Ada buys pepper.", "", "ADA", "How much?"].join("\n");

function setup() {
  const prepared = synchroniseSceneMetadata(parseFountain(text), defaultProjectData());
  const glass = prepared.document.elements[1].text.indexOf("crystal glass");
  const tagged = tagText(prepared.document, prepared.projectData, 1, glass, glass + 13, "props", "Crystal glass");
  const sheets = sceneBreakdowns(tagged.document, tagged.projectData);
  let schedule = addShootDay(addShootDay());
  schedule = moveStrip(schedule, sheets[0].scene.sceneId, schedule.days[0].id);
  schedule = moveStrip(schedule, sheets[1].scene.sceneId, schedule.days[1].id);
  schedule = { ...schedule, startDate: "2027-01-11", locations: { MANSION: { address: "12 Bourdillon Rd, Ikoyi" } }, actors: { TOBE: { actor: "Ramsey N.", phone: "0803 000 0000" } }, production: { company: "Before Light Media", hospital: "Reddington, VI" } };
  schedule = withCallSheet(schedule, schedule.days[0].id, { crewCall: "06:00", notes: "Generator on site by 05:30." });
  schedule = withCastTime(schedule, schedule.days[0].id, "TOBE", "makeup", "06:30");
  return { sheets, schedule };
}

describe("call sheets", () => {
  it("fills a day's call sheet from the schedule, breakdown and production details", () => {
    const { sheets, schedule } = setup();
    const data = callSheetData("Mortal Sin", buildBoard(sheets, schedule), schedule, 0)!;
    expect(data).toMatchObject({ dayNumber: 1, totalDays: 2, date: "Mon, 11 Jan 2027", info: { crewCall: "06:00" } });
    expect(data.scenes.map((scene) => [scene.heading, scene.dayNight])).toEqual([["INT. MANSION - STUDY - NIGHT", "N"]]);
    expect(data.cast.map((row) => [row.character, row.actor, row.makeup])).toEqual([["ADA", "", ""], ["TOBE", "Ramsey N.", "06:30"]]);
    expect(data.locations).toEqual([{ set: "MANSION", address: "12 Bourdillon Rd, Ikoyi", notes: "" }]);
    expect(data.needs).toEqual([{ label: "Props", items: ["Crystal glass"] }]);
    expect(data.advance?.scenes.map((scene) => scene.heading)).toEqual(["EXT. MARKET - DAY"]);
  });

  it("writes a WhatsApp message", () => {
    const { sheets, schedule } = setup();
    const message = callSheetText(callSheetData("Mortal Sin", buildBoard(sheets, schedule), schedule, 0)!, schedule.production);
    expect(message.split("\n").slice(0, 5)).toEqual(["*MORTAL SIN — CALL SHEET*", "*Day 1 of 2* · Mon, 11 Jan 2027", "Before Light Media", "", "Crew call: 06:00"]);
    expect(message).toContain("• MANSION — 12 Bourdillon Rd, Ikoyi");
    expect(message).toContain("2. TOBE (Ramsey N.) — make-up 06:30");
    expect(message).toContain("Props: Crystal glass");
    expect(message).toContain("*Nearest hospital:* Reddington, VI");
    expect(message).toContain("*ADVANCE — Day 2* · Tue, 12 Jan 2027");
  });
});
