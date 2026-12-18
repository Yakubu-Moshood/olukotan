import { describe, expect, it } from "vitest";
import { defaultProjectData } from "../types";
import { addCharacter, emptyProfolio, updateCharacter } from "./profolio";
import { makeDraft, nextDraftName, restoreDraft, snapshotData, stampTitlePage, uniqueName } from "./drafts";
import { emptyIdea } from "./story-idea";

const PIC = "data:image/jpeg;base64,AAAA";
function data(logline: string) {
  const value = defaultProjectData();
  value.idea = { ...emptyIdea(), logline };
  const made = addCharacter(emptyProfolio(), "Main");
  value.profolio = updateCharacter(made.profolio, made.character.id, { name: "Jochebed", picture: PIC });
  return value;
}

describe("Named drafts", () => {
  it("saves the whole project without pictures or other drafts", () => {
    const current = { ...data("Old logline"), drafts: [] };
    const draft = makeDraft({ name: " Second Draft ", note: "After notes", screenplay: "INT. SHOP - DAY", data: current, pages: 1, words: 3 });
    expect([draft.name, draft.note, draft.pages, draft.words]).toEqual(["Second Draft", "After notes", 1, 3]);
    expect(draft.data).toContain("Old logline");
    expect(draft.data).not.toContain("data:image");
    expect(snapshotData({ ...current, drafts: [draft] })).not.toContain("Second Draft");
  });

  it("restores everything or just the script, keeping drafts and current pictures", () => {
    const old = data("Old logline");
    const draft = makeDraft({ name: "First Draft", screenplay: "INT. OLD - DAY", data: old, pages: 1, words: 3 });
    const current = { ...data("New logline"), drafts: [draft] };
    current.profolio = { ...old.profolio!, characters: old.profolio!.characters.map((item) => ({ ...item, picture: "data:image/jpeg;base64,NEW" })) };
    const all = restoreDraft(draft, current, "all");
    expect(all.screenplay).toBe("INT. OLD - DAY");
    expect(all.data.idea?.logline).toBe("Old logline");
    expect(all.data.drafts).toHaveLength(1);
    expect(all.data.currentDraftId).toBe(draft.id);
    expect(all.data.profolio?.characters[0].picture).toBe("data:image/jpeg;base64,NEW");
    const script = restoreDraft(draft, current, "script");
    expect([script.screenplay, script.data.idea?.logline]).toEqual(["INT. OLD - DAY", "New logline"]);
  });

  it("names drafts and stamps the title page", () => {
    const one = makeDraft({ name: "Second Draft", screenplay: "", data: defaultProjectData(), pages: 0, words: 0 });
    expect(uniqueName("second draft", [one])).toBe("second draft (2)");
    expect(nextDraftName([])).toBe("First Draft");
    expect(nextDraftName([one])).toBe("Second Draft");
    const preamble = stampTitlePage("Title: Jochebed\nAuthor: Yaks\nDraft date: 1 May 2026\nMood: dark", "Second Draft", "2026-12-18T12:00:00Z");
    expect(preamble).toBe("Title: Jochebed\nAuthor: Yaks\nDraft date: Second Draft, 18 December 2026\nMood: dark");
  });
});
