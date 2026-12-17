// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PositionedLine } from "./pdf-import";
import { linesToText, pdfPlainText } from "./pdf-text";
import { bestSplit, sectionsOf, splitEntries } from "./story-wall";

const fixture = (name: string) => new Uint8Array(readFileSync(`${process.cwd()}/src/lib/__fixtures__/${name}`));
const at = (page: number, y: number, text: string, x = 1, right = 7): PositionedLine => ({ page, y, x, right, text });

describe("PDF text for Story Wall imports", () => {
  it("rebuilds paragraphs, keeps structure on its own lines, and drops page numbers and repeated headers", () => {
    const lines = [
      at(1, 0.5, "MY SERIES — BIBLE"), at(1, 1, "She grows up in Ibadan, the only daughter of a pep-"), at(1, 1.2, "per seller.", 1, 2.5),
      at(1, 1.6, "ONSET"), at(1, 1.8, "ADA-01"), at(1, 2, "Ada reads the letter.", 1, 3), at(1, 10.5, "1"),
      at(2, 0.5, "MY SERIES — BIBLE"), at(2, 1, "1. A numbered entry"), at(2, 1.2, "that wraps.", 1, 2), at(2, 10.5, "Page 2 of 2"),
    ];
    expect(linesToText(lines, 2)).toBe("She grows up in Ibadan, the only daughter of a pepper seller.\n\nONSET\nADA-01\nAda reads the letter.\n\n1. A numbered entry that wraps.");
  });

  it("reads a breakdown PDF like the Word version: references, sections, and an entry running across pages", async () => {
    const text = await pdfPlainText(fixture("story-breakdown-sections.pdf"));
    expect(bestSplit(text)).toBe("numbered");
    const entries = splitEntries(text, "numbered");
    expect(entries.map((entry) => entry.ref)).toEqual(["ADA-01", "ADA-02", "ADA-03", "ADA-04"]);
    expect(entries[0].text).toBe("Ada finds the letter under the door and reads it twice before hiding it in her Bible.");
    expect(entries[2].text).toBe("Ada follows the courier through the market to a house she does not know, and waits outside until the lights go off in every window and. then she goes home.");
    expect(sectionsOf(entries)).toEqual(["Onset & Complication", "Complication & Escalation"]);
  }, 30000);

  it("reads a character story PDF into its paragraphs, without the header or page numbers", async () => {
    const text = await pdfPlainText(fixture("character-story.pdf"));
    const pieces = splitEntries(text, bestSplit(text));
    expect(pieces).toHaveLength(4);
    expect(pieces[1].text).toContain("a life far from the market and its noise.");
    expect(text).not.toMatch(/Page \d|CHARACTER BIBLE/u);
  }, 30000);
});
