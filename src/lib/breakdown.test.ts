import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { breakdownCsv, deleteItem, elementsList, sceneBreakdowns, tagText, untagAt } from "./breakdown";
import { reconcileRevisionRuns } from "./revisions";
import { parseFountain, serializeFountain } from "./screenplay-elements";

const script = ["INT. MARKET - DAY", "", "Bisi drags a wheelbarrow of tomatoes past a parked danfo.", "", "BISI", "Who moved my umbrella?", "", "EXT. ROAD - NIGHT", "", "The danfo breaks down. Bisi opens her umbrella."].join("\n");

function setup() {
  let document = parseFountain(script); let projectData = defaultProjectData();
  const tag = (index: number, word: string, category: Parameters<typeof tagText>[5], name = word) => {
    const at = document.elements[index].text.indexOf(word);
    ({ document, projectData } = tagText(document, projectData, index, at, at + word.length, category, name));
  };
  tag(1, "wheelbarrow", "props"); tag(1, "danfo", "vehicles", "Danfo bus"); tag(3, "umbrella", "props");
  tag(5, "danfo", "vehicles", "DANFO BUS"); tag(5, "umbrella", "props");
  return { get document() { return document; }, get projectData() { return projectData; } };
}

describe("script breakdown", () => {
  it("reuses an item when the same thing is tagged again (any capitalisation)", () => {
    const { projectData } = setup();
    expect(projectData.breakdown!.items.map((item) => [item.category, item.name])).toEqual([["props", "wheelbarrow"], ["vehicles", "Danfo bus"], ["props", "umbrella"]]);
  });

  it("builds one sheet per scene, with speaking cast taken from character cues", () => {
    const { document, projectData } = setup();
    const sheets = sceneBreakdowns(document, projectData);
    expect(sheets.map((sheet) => [sheet.scene.heading, sheet.dayNight])).toEqual([["INT. MARKET - DAY", "Day"], ["EXT. ROAD - NIGHT", "Night"]]);
    const names = (i: number) => Object.fromEntries(sheets[i].categories.map((category) => [category.id, category.entries.map((entry) => entry.item.name)]));
    expect(names(0)).toEqual({ cast: ["BISI"], props: ["umbrella", "wheelbarrow"], vehicles: ["Danfo bus"] });
    expect(names(1)).toEqual({ props: ["umbrella"], vehicles: ["Danfo bus"] });
    expect(elementsList(sheets).map((row) => `${row.item.name}: ${row.scenes.join(",")}`)).toEqual(["BISI: 1", "umbrella: 1,2", "wheelbarrow: 1", "Danfo bus: 1,2"]);
    const csv = breakdownCsv(sheets).split("\r\n");
    expect(csv[0].startsWith("Scene,Heading,INT/EXT,Day/Night,Story Day,Page,Length,Cast")).toBe(true);
    expect(csv[1]).toContain("umbrella; wheelbarrow");
  });

  it("keeps tags through save and reopen", () => {
    const { document } = setup();
    const reopened = parseFountain(serializeFountain(document));
    expect(reopened.elements.map((element) => element.metadata?.tags)).toEqual(document.elements.map((element) => element.metadata?.tags));
  });

  it("moves tags with their words as the line is edited, and drops them when the words go", () => {
    const { document } = setup();
    const line = document.elements[1];
    const edit = (text: string) => reconcileRevisionRuns(document.elements, document.elements.map((element, i) => i === 1 ? { ...element, text } : element))[1].metadata?.tags;
    expect(edit("Old Bisi drags a wheelbarrow of tomatoes past a parked danfo.")).toEqual(line.metadata!.tags!.map(([a, b, id]) => [a + 4, b + 4, id]));
    expect(edit("Bisi drags a big wheelbarrow of tomatoes past a parked danfo.")![0][0]).toBe(17);
    expect(edit("Bisi drags a wheelbarrow of tomatoes.")!.map((tag) => tag[2])).toEqual([line.metadata!.tags![0][2]]); // "danfo" deleted
  });

  it("removes a single tag, or an item with all its tags", () => {
    const { document, projectData } = setup();
    const at = document.elements[1].text.indexOf("danfo") + 2;
    expect(untagAt(document, 1, at).elements[1].metadata!.tags).toHaveLength(1);
    const umbrella = projectData.breakdown!.items.find((item) => item.name === "umbrella")!.id;
    const removed = deleteItem(document, projectData, umbrella);
    expect(removed.document.elements.flatMap((element) => element.metadata?.tags ?? []).some((tag) => tag[2] === umbrella)).toBe(false);
    expect(removed.projectData.breakdown!.items.some((item) => item.id === umbrella)).toBe(false);
  });
});
