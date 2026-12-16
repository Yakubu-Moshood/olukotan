import { describe, expect, it } from "vitest";
import { toggleMarkers } from "./rich-text";
import { styledChars } from "./pagination";

describe("toggleMarkers (Story Wall card text)", () => {
  it("bolds a selection and takes it off again", () => {
    const on = toggleMarkers("She hides the baby.", 4, 9, "bold");
    expect(on).toEqual({ text: "She **hides** the baby.", start: 6, end: 11 });
    expect(styledChars(on.text).filter((c) => c.bold).map((c) => c.ch).join("")).toBe("hides");
    expect(toggleMarkers(on.text, on.start, on.end, "bold").text).toBe("She hides the baby.");
    expect(toggleMarkers(on.text, 4, 13, "bold").text).toBe("She hides the baby."); // selection including the markers
  });
  it("keeps spaces outside the markers and wraps each line separately", () => {
    expect(toggleMarkers("one two\nthree", 3, 13, "bold").text).toBe("one **two**\n**three**");
  });
  it("italic doesn't unwrap half of a bold, and underline uses _", () => {
    expect(toggleMarkers("a **b** c", 4, 5, "italic").text).toBe("a ***b*** c");
    expect(toggleMarkers("a word", 2, 6, "underline").text).toBe("a _word_");
  });
  it("inserts an empty pair at the cursor", () => {
    expect(toggleMarkers("ab", 1, 1, "bold")).toEqual({ text: "a****b", start: 3, end: 3 });
  });
});
