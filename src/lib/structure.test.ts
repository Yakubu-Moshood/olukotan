// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { addBeatAfter, addCardForBeat, beatChoices, cardsByBeat, emptyStructure, episodesFromWall, findTemplate, loadCustomTemplates, moveBeat, outlineFrom, removeBeat, saveCustomTemplate, startingMode, switchOutline, targetLabel, updateBeat } from "./structure";
import { STRUCTURE_TEMPLATES, suggestedFor } from "./structure-templates";
import { createWall } from "./story-wall";

describe("Structure", () => {
  it("has all ten structures, with Three-Act (2A/2B) first and Save the Cat second", () => {
    expect(STRUCTURE_TEMPLATES.map((item) => item.id)).toEqual(["three-act-2ab", "save-the-cat", "heros-journey", "story-circle", "seven-point", "sequence", "tv-hour", "tv-half", "short-form", "freytag", "kishotenketsu"]);
    expect(findTemplate("save-the-cat").beats).toHaveLength(15);
    for (const template of STRUCTURE_TEMPLATES) for (const beat of template.beats) expect(beat.what && beat.questions.length, `${template.id}/${beat.title}`).toBeTruthy();
  });

  it("carries the writer's beats across when switching, and keeps the rest", () => {
    let outline = outlineFrom(findTemplate("three-act-2ab"));
    const mid = outline.beats.find((beat) => beat.key === "midpoint")!;
    const pinch = outline.beats.find((beat) => beat.key === "pinch1")!;
    outline = updateBeat(updateBeat(outline, mid.id, { text: "She finds the ledger." }), pinch.id, { text: "Adisa burns the shop." });
    const cat = switchOutline(outline, findTemplate("save-the-cat"));
    const catMid = cat.beats.find((beat) => beat.key === "midpoint")!;
    expect(catMid.text).toBe("She finds the ledger.");
    expect(catMid.id).toBe(mid.id);
    expect(cat.leftovers.map((beat) => beat.text)).toEqual(["Adisa burns the shop."]);
    const back = switchOutline(cat, findTemplate("three-act-2ab"));
    expect(back.beats.find((beat) => beat.key === "pinch1")!.text).toBe("Adisa burns the shop.");
    expect(back.leftovers).toEqual([]);
  });

  it("edits beats, keeping written ones when removed, and saves custom templates", () => {
    let outline = outlineFrom(findTemplate("story-circle"));
    const first = outline.beats[0];
    const added = addBeatAfter(outline, first.id); outline = added.outline;
    expect(outline.beats[1].id).toBe(added.id);
    expect(outline.templateName).toBe("Story Circle (edited)");
    outline = moveBeat(outline, added.id, -1); expect(outline.beats[0].id).toBe(added.id);
    outline = updateBeat(outline, first.id, { text: "Jochebed at her machine" });
    outline = removeBeat(outline, first.id);
    expect(outline.leftovers.map((beat) => beat.text)).toEqual(["Jochebed at her machine"]);
    saveCustomTemplate(outline, "My Nollywood feature");
    expect(loadCustomTemplates().map((item) => item.name)).toEqual(["My Nollywood feature"]);
  });

  it("suggests structures for a genre and shows targets only as rough guides", () => {
    const thriller = suggestedFor("Crime thriller, dark");
    expect(thriller.has("seven-point") && thriller.has("save-the-cat")).toBe(true);
    expect(thriller.has("kishotenketsu")).toBe(false);
    expect(suggestedFor("").size).toBe(0);
    const catalyst = outlineFrom(findTemplate("save-the-cat")).beats[3];
    expect(targetLabel(catalyst, 110, "pages")).toBe("≈ p.12");
    expect(targetLabel(catalyst, 90, "minutes")).toBe("≈ 10 min");
  });

  it("links to the Story Wall only when the writer asks", () => {
    const wall = createWall({ format: "Series", count: 3 });
    expect(startingMode(wall)).toBe("series");
    const structure = episodesFromWall({ ...emptyStructure("series") }, wall);
    expect(structure.episodes.map((episode) => episode.label)).toEqual(wall.containers.map((container) => container.name));
    expect(beatChoices(structure).map((group) => group.label)[0]).toBe("Season");
    const beat = { ...structure.season.beats[2], text: "The ledger is found." };
    const next = addCardForBeat(wall, beat);
    const card = next.cards[0];
    expect([card.ref.startsWith("NCC"), card.description, card.beatId]).toEqual([true, "The ledger is found.", beat.id]);
    expect(cardsByBeat(next).get(beat.id)?.length).toBe(1);
  });
});
