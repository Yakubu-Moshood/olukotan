import { describe, expect, it } from "vitest";
import { coveragePrompt, gridChange, guessFormat, parseCoverage, scriptForReader, scriptNumbers } from "./review";
import { defaultProjectData, type CoverageReport } from "../types";
import type { SceneRow } from "./scene-index";

const row = (ordinal: number, page: number, characters: string[], eighths = 8): SceneRow => ({ sceneId: `s${ordinal}`, elementIndex: ordinal * 2 - 2, endIndex: ordinal * 2, ordinal, heading: `INT. PLACE ${ordinal} - DAY`, page: String(page), lines: 0, eighths, length: `${eighths / 8}`, omitted: false, characters, words: 40 });

describe("Review", () => {
  it("gives the script numbers and flags only what's off", () => {
    const rows = [row(1, 1, ["JOCHEBED", "AMRAM"]), row(2, 5, ["JOCHEBED"]), row(3, 40, ["AMRAM"], 48), row(4, 80, ["JOCHEBED"]), row(5, 104, ["JOCHEBED", "AMRAM"])];
    const numbers = scriptNumbers(rows, 105, "feature");
    expect(numbers.lengthOk).toBe(true);
    expect(numbers.carriers.map((item) => [item.name, item.scenes, item.share])).toEqual([["JOCHEBED", 4, 80], ["AMRAM", 3, 60]]);
    expect(numbers.flags.map((flag) => flag.text)).toEqual(["JOCHEBED is absent from p.5 to p.80.", "AMRAM is absent from p.40 to p.104.", "Scene 3 (INT. PLACE 3 - DAY) runs 6 pages."]);
    expect(scriptNumbers(rows, 30, "feature").flags[0].text).toBe("30 pages: short for a feature film (usually 85–120)");
  });

  it("keeps only valid coverage and real scene numbers", () => {
    const reply = 'Here: {"readerLogline":"A seamstress hunts her husband.","grid":[{"area":"Premise","grade":"Good","why":"Fresh"},{"area":"Vibes","grade":"Good"},{"area":"Pacing","grade":"Meh"}],"strengths":["a","b","c","d"],"issues":[{"title":"Passive middle","scenes":[3,99,"4",3],"cause":"No goal","question":"What does she want here?"},{"title":""}],"threads":[{"text":"The ledger is never used","scenes":[2]}],"formatChecks":[{"check":"Midpoint","ok":false,"note":"Late"}],"verdict":"Consider","verdictWhy":"Promising"}';
    const parsed = parseCoverage(reply, 10);
    expect(parsed.grid).toEqual([{ area: "Premise", grade: "Good", why: "Fresh" }]);
    expect(parsed.strengths).toHaveLength(3);
    expect(parsed.issues.map((issue) => [issue.title, issue.scenes])).toEqual([["Passive middle", [3, 4]]]);
    expect([parsed.verdict, parsed.threads[0].scenes, parsed.formatChecks[0].ok]).toEqual(["Consider", [2], false]);
    expect(() => parseCoverage("no json", 10)).toThrow(/couldn't be read/u);
    expect(() => parseCoverage('{"grid":[],"issues":[]}', 10)).toThrow(/didn't return/u);
  });

  it("prompts by format, asks for no rewrites, and numbers scenes for the reader", () => {
    expect(coveragePrompt("tv-hour", true)).toMatch(/story engine/u);
    expect(coveragePrompt("feature", false)).not.toMatch(/verdict/u);
    expect(coveragePrompt("feature", true)).toMatch(/Never rewrite/u);
    const script = scriptForReader([row(1, 1, [])].map((r) => ({ ...r, elementIndex: 0, endIndex: 3 })), [{ type: "scene-heading", text: "INT. SHOP - DAY" }, { type: "character", text: "Jochebed" }, { type: "dialogue", text: "Not today." }]);
    expect(script).toBe("SCENE 1 (p.1): INT. PLACE 1 - DAY\n\nJOCHEBED\nNot today.");
    const data = defaultProjectData();
    expect(guessFormat(data, 100)).toBe("feature");
    expect(guessFormat(data, 12)).toBe("short");
    const a = { grid: [{ area: "Structure", grade: "Fair", why: "" }] } as CoverageReport, b = { grid: [{ area: "Structure", grade: "Good", why: "" }] } as CoverageReport;
    expect(gridChange(b, a)).toEqual({ Structure: 1 });
  });
});
