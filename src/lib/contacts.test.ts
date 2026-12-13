import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { sceneBreakdowns } from "./breakdown";
import { callSheetData, callSheetText, withCallSheet, withCrewCall } from "./call-sheet";
import { addCrew, callMessage, contactsCsv, removeCrew, sortedCrew, updateCrew, whatsappLink, whatsappNumber } from "./contacts";
import { addShootDay, buildBoard, moveStrip } from "./schedule";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain } from "./screenplay-elements";

describe("contacts", () => {
  it("turns local numbers into WhatsApp numbers", () => {
    expect(whatsappNumber("0803 123 4567")).toBe("2348031234567");
    expect(whatsappNumber("+44 7700 900123")).toBe("447700900123");
    expect(whatsappNumber("07700 900123", "44")).toBe("447700900123");
    expect(whatsappNumber("00234 803 123 4567")).toBe("2348031234567");
    expect(whatsappNumber("2348031234567")).toBe("2348031234567");
    expect(whatsappNumber("")).toBeUndefined();
    expect(whatsappLink("Hi & bye", "0803 123 4567")).toBe("https://wa.me/2348031234567?text=Hi%20%26%20bye");
  });

  it("keeps a crew list, feeds the call sheet and writes each person's call", () => {
    const prepared = synchroniseSceneMetadata(parseFountain("EXT. TOBEX INDUSTRIES - DAY\n\nA.\n\nABAYOMI\nGo.\n"), defaultProjectData());
    const sheets = sceneBreakdowns(prepared.document, prepared.projectData);
    let schedule = addShootDay(); const dayId = schedule.days[0].id;
    schedule = moveStrip(schedule, sheets[0].scene.sceneId, dayId);
    schedule = { ...schedule, startDate: "2027-01-11", locations: { "TOBEX INDUSTRIES": { address: "Plot 5, Admiralty Way" } }, actors: { ABAYOMI: { actor: "Ọláyínká Adé", phone: "0803 111 2222" } } };
    let added = addCrew(schedule, { name: "Kunle Afolabi", role: "DOP", department: "Camera", phone: "0805 333 4444" }); schedule = added.schedule; const dop = added.member;
    added = addCrew(schedule, { name: "Ngozi Eze", role: "1st AD", department: "Direction" }); schedule = added.schedule;
    added = addCrew(schedule, { name: "Temp" }); schedule = removeCrew(added.schedule, added.member.id);
    schedule = updateCrew(schedule, dop.id, { notes: "Brings own lenses" });
    expect(sortedCrew(schedule.crew).map((member) => member.name)).toEqual(["Ngozi Eze", "Kunle Afolabi"]);
    schedule = withCallSheet(schedule, dayId, { crewCall: "06:00" });
    schedule = withCrewCall(schedule, dayId, dop.id, "05:30");
    const board = buildBoard(sheets, schedule);
    const data = callSheetData("Mortal Sin", board, schedule, 0)!;
    expect(data.crew.map((member) => [member.role, member.name, member.call])).toEqual([["1st AD", "Ngozi Eze", "06:00"], ["DOP", "Kunle Afolabi", "05:30"]]);
    const text = callSheetText(data, schedule.production);
    expect(text).toContain("DOP: Kunle Afolabi — 05:30");
    expect(text).toContain("DOP: Kunle Afolabi 0805 333 4444");
    expect(callMessage("Mortal Sin", board, schedule, 0, { name: "Ọláyínká Adé", role: "ABAYOMI", times: [["make-up", "06:15"], ["on set", undefined]] }).split("\n")).toEqual([
      "*Mortal Sin* — Day 1, Mon, 11 Jan 2027", "Hi Ọláyínká, your call (ABAYOMI): make-up 06:15.", "Location: TOBEX INDUSTRIES — Plot 5, Admiralty Way", "Scenes: 1", "Full call sheet to follow. Please confirm.",
    ]);
    expect(contactsCsv(board, schedule).split("\r\n")).toEqual([
      "Type,Cast #,Character / Role,Name,Department,Phone,Email,Notes", "Cast,1,ABAYOMI,Ọláyínká Adé,,0803 111 2222,,", "Crew,,1st AD,Ngozi Eze,Direction,,,", "Crew,,DOP,Kunle Afolabi,Camera,0805 333 4444,,Brings own lenses",
    ]);
  });
});
