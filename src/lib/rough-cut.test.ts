import { describe, expect, it } from "vitest";
import { activeArrangement, cardsIn, containersFor, demoWall, ownContainers } from "./story-wall";
import { createRoughCut, parseRoughCut, restoreOriginal, roughCutCards, roughCutRequest, roughCutSystem, storyMaterial, type RoughCutOptions } from "./rough-cut";
import { defaultProjectData } from "../types";

function setup(extra: Partial<RoughCutOptions> = {}) {
  const wall = demoWall();
  const options: RoughCutOptions = { episodes: 2, scenesPerEpisode: 3, allowFlashbacks: false, characterIds: wall.characters.map((c) => c.id), sources: ["idea"], ...extra };
  const ref = (r: string) => wall.cards.find((c) => c.ref === r)!;
  return { wall, options, ref };
}
// c1 MARA-01, c2 MARA-02, c3 MARA-03, c4 JONAH-01, c5 NIA-01
const reply = JSON.stringify({
  shared: [{ cards: ["c2", "c4"], why: "Same argument about the shift." }, { cards: ["c1", "c3"], why: "Same character — not shared." }, { cards: ["c99", "c5"], why: "unknown" }],
  contradictions: [{ cards: ["c2", "c4"], problem: "Mara says morning, Jonah says night.", fix: { card: "c4", text: "Jonah hears it at dawn." } }, { cards: ["c77"], problem: "" }],
  gaps: [{ episode: 2, after: "c5", note: "We never see Jonah come back." }, { episode: 9, after: null, note: "bad episode" }],
  episodes: [
    { title: "The Shift", summary: "Mara asks too much.", cards: ["c3", "c4", "c1"] },
    { title: "Market Day", summary: "Nia brings news.", cards: ["c2", "c5", "c1", "c42"] },
    { title: "Extra", summary: "x", cards: ["c3"] },
  ],
});

describe("rough cut", () => {
  it("builds a request from the chosen characters' cards and the writer's material", () => {
    const { wall, options } = setup();
    const data = { ...defaultProjectData(), idea: { schemaVersion: 1 as const, dump: "", synopsis: "A family **owes** money.", workingTitle: "The Debt", logline: "", genre: "Drama", setting: "", themes: "", updatedAt: "" } };
    const material = storyMaterial(data, options.sources, wall.characters.map((c) => c.name));
    expect(material).toContain("Synopsis: A family owes money.");
    const request = roughCutRequest(wall, { ...options, document: { name: "story.docx", text: "Full story here." } }, material);
    expect(request).toContain("CHARACTER: Mara\nc1 [MARA-01");
    expect(request).toContain("STORY DOCUMENT (story.docx)");
    expect(roughCutSystem(options)).toContain("exactly 2 episodes, about 3 cards each");
    expect(roughCutSystem({ ...options, scenesPerEpisode: null })).not.toContain("cards each");
    expect(roughCutCards(wall, [wall.characters[1].id]).map((c) => c.ref)).toEqual(["JONAH-01"]);
  });

  it("reads the reply using only real cards, each once, in exactly N episodes and story order", () => {
    const { wall, options, ref } = setup();
    const plan = parseRoughCut(`Here you go:\n\`\`\`json\n${reply}\n\`\`\``, wall, options);
    expect(plan.episodes).toHaveLength(2);
    expect(plan.episodes[0].title).toBe("The Shift");
    const refs = plan.episodes.map((e) => e.cards.map((id) => wall.cards.find((c) => c.id === id)!.ref));
    // c3 placed before c1 for Mara: put back in story order using the same slots; duplicates and unknown ids dropped.
    expect(refs).toEqual([["MARA-01", "JONAH-01", "MARA-02"], ["MARA-03", "NIA-01"]]);
    expect(plan.reordered).toBeGreaterThan(0);
    expect(plan.shared).toEqual([{ cards: [ref("MARA-02").id, ref("JONAH-01").id], why: "Same argument about the shift." }]);
    expect(plan.contradictions).toHaveLength(1);
    expect(plan.contradictions[0].fix).toEqual({ card: ref("JONAH-01").id, text: "Jonah hears it at dawn." });
    expect(plan.gaps).toEqual([{ episode: 2, after: ref("NIA-01").id, note: "We never see Jonah come back." }]);
    expect(plan.unplaced).toEqual([]);
  });

  it("keeps the AI's order when flashbacks are allowed", () => {
    const { wall, options } = setup({ allowFlashbacks: true });
    const plan = parseRoughCut(reply, wall, options);
    expect(plan.episodes[0].cards.map((id) => wall.cards.find((c) => c.id === id)!.ref)).toEqual(["MARA-03", "JONAH-01", "MARA-01"]);
    expect(plan.reordered).toBe(0);
  });

  it("creates a new arrangement with its own episodes and leaves Main alone", () => {
    const { wall, options, ref } = setup();
    const mainId = wall.activeArrangementId;
    const mainBefore = activeArrangement(wall);
    const plan = parseRoughCut(reply, wall, options);
    const next = createRoughCut(wall, plan, { shared: new Set([0]), fixes: new Set([0]), gaps: new Set([0]) }, "Rough cut 1 (AI)");
    expect(activeArrangement(next).name).toBe("Rough cut 1 (AI)");
    expect(containersFor(next).map((c) => [c.name, c.title, c.summary])).toEqual([["Episode 1", "The Shift", "Mara asks too much."], ["Episode 2", "Market Day", "Nia brings news."]]);
    const [ep1, ep2] = containersFor(next);
    const ep1Cards = cardsIn(next, ep1.id);
    // MARA-02 + JONAH-01 combined into one new shared card at MARA-02's place; JONAH-01 leaves the cut.
    expect(ep1Cards.map((c) => c.ref)).toEqual(["MARA-01", ep1Cards[1].ref]);
    expect(ep1Cards[1].sharedFrom).toEqual([ref("MARA-02").id, ref("JONAH-01").id]);
    expect(ep1Cards[1].shortTitle.startsWith("Shared: ")).toBe(true);
    expect(cardsIn(next, ep2.id).map((c) => c.kind === "note" ? c.description : c.ref)).toEqual(["MARA-03", "NIA-01", "GAP: We never see Jonah come back."]);
    // Originals kept; the fix changed the card text and kept the original.
    const jonah = next.cards.find((c) => c.id === ref("JONAH-01").id)!;
    expect(jonah.description).toBe("Jonah hears it at dawn.");
    expect(jonah.aiEdit).toEqual({ original: ref("JONAH-01").description, reason: "Mara says morning, Jonah says night." });
    expect(next.cards.find((c) => c.id === ref("MARA-02").id)).toEqual(ref("MARA-02"));
    // Main untouched.
    expect(next.arrangements.find((a) => a.id === mainId)).toEqual(mainBefore);
    expect(containersFor(next, mainId)).toEqual(wall.containers);
    expect(ownContainers(next, next.activeArrangementId)).toHaveLength(2);
    expect(restoreOriginal(next, jonah.id).cards.find((c) => c.id === jonah.id)).toEqual(ref("JONAH-01"));
  });

  it("does nothing extra when nothing is ticked", () => {
    const { wall, options } = setup();
    const plan = parseRoughCut(reply, wall, options);
    const next = createRoughCut(wall, plan, { shared: new Set(), fixes: new Set(), gaps: new Set() }, "Rough cut");
    expect(next.cards).toHaveLength(wall.cards.length);
    expect(next.cards).toEqual(wall.cards);
  });

  it("rejects a reply that isn't JSON", () => {
    const { wall, options } = setup();
    expect(() => parseRoughCut("Sorry, I can't.", wall, options)).toThrow(/expected format/u);
  });
});
