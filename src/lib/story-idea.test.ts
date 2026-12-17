import { describe, expect, it } from "vitest";
import { emptyProfolio } from "./profolio";
import { addNamesToProfolio, appendToDump, parseQuestions, spotNames, wordCount } from "./story-idea";

describe("Story Idea", () => {
  it("spots likely character names without common words or sentence starters", () => {
    const text = `Jochebed is a seamstress in Ibadan. Her husband Amran Bello owes money to Chief Adisa. When Amran disappears, JOCHEBED must face Adisa alone.
Maybe the pastor knows. The market women whisper about **Amran**. Then Ngozi, her sister, arrives from Lagos.`;
    const names = spotNames(text).map((item) => item.name);
    expect(names).toEqual(expect.arrayContaining(["Jochebed", "Amran Bello", "Adisa", "Ngozi"]));
    expect(names).not.toContain("Amran");
    expect(names).not.toEqual(expect.arrayContaining(["Maybe", "Then", "When", "Her", "The", "Lagos", "Ibadan", "Chief"]));
    expect(names[0]).toBe("Amran Bello");
    expect(spotNames(text, ["jochebed"]).map((item) => item.name)).not.toContain("Jochebed");
    expect(spotNames(text, ["Amran Bello"]).map((item) => item.name)).not.toEqual(expect.arrayContaining(["Amran"]));
  });

  it("adds chosen names to Profolio once", () => {
    const first = addNamesToProfolio(emptyProfolio(), ["Jochebed", "Ngozi", "Jochebed"]);
    expect(first.profolio.characters.map((item) => item.name)).toEqual(["Jochebed", "Ngozi"]);
    const again = addNamesToProfolio(first.profolio, ["ngozi", "Adisa"]);
    expect(again.profolio.characters.map((item) => item.name)).toEqual(["Jochebed", "Ngozi", "Adisa"]);
    expect(again.added).toHaveLength(1);
  });

  it("adds file text under the idea, never over it, and counts words", () => {
    expect(appendToDump("", "First thought.", "a.txt")).toBe("First thought.");
    expect(appendToDump("Mine.", "From file.", "b.docx")).toBe("Mine.\n\n— From b.docx —\nFrom file.");
    expect(wordCount("**Two** words")).toBe(2);
  });

  it("reads the AI's questions only", () => {
    expect(parseQuestions('Sure {"questions":["Whose story is it?"," "]}')).toEqual(["Whose story is it?"]);
    expect(() => parseQuestions("no json")).toThrow(/couldn't be read/u);
    expect(() => parseQuestions('{"questions":[]}')).toThrow(/didn't ask/u);
  });
});
