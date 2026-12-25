import { describe, expect, it } from "vitest";
import { activeArrangement, addNote, cardsIn, containersFor, demoWall, isNote } from "./story-wall";
import {
  applyEpisodeBuild, BEATS, buildRequest, buildSystem, cardFromGap, createRoughCut, episodeOutline, gapText, isGapNote, mergePlan, outlineRequest, outlineSystem,
  parseBuild, parseOutline, parseSort, restoreOriginal, roughCutCards, roughCutSize, runtimeOf, sortRequest, storyMaterial, type RoughCutOptions,
} from "./rough-cut";
import { defaultProjectData } from "../types";

function setup(extra: Partial<RoughCutOptions> = {}) {
  const wall = demoWall();
  const options: RoughCutOptions = { episodes: 2, runtime: 30, scenesPerEpisode: null, allowFlashbacks: false, characterIds: wall.characters.map((c) => c.id), sources: ["idea"], ...extra };
  const ref = (r: string) => wall.cards.find((c) => c.ref === r)!;
  return { wall, options, ref };
}
const outlineReply = (n = 2) => JSON.stringify({ episodes: Array.from({ length: n }, (_, i) => ({ title: `Ep ${i + 1}`, summary: `Summary ${i + 1}`,
  beats: [{ beat: "Cold open", text: "Mara is asked to work early." }, { beat: "climax", text: "Jonah walks out." }, { beat: "Not a beat", text: "x" }] })) });

describe("season outline", () => {
  it("plans to the episode structure, with the story document as the authority", () => {
    const { wall, options } = setup({ document: { name: "story.docx", text: "The whole story." } });
    const system = outlineSystem(options);
    expect(system).toContain("exactly 2 episodes of 30 minutes");
    expect(system).toContain("COLD OPEN");
    expect(system).toContain("CLIFFHANGER");
    expect(system).toContain("The story document is the authority");
    const request = outlineRequest(wall, options, "");
    expect(request).toContain("STORY DOCUMENT (story.docx), the writer's story. Follow it.\nThe whole story.");
    expect(request).toMatch(/CHARACTER: Mara \(3 cards\)\nMARA-01: /u);
    expect(outlineSystem({ ...options, runtime: 60 })).toContain("TEASER");
    expect(runtimeOf("60 minutes")).toBe(60); expect(runtimeOf("1 hour")).toBe(60); expect(runtimeOf("30 min")).toBe(30); expect(runtimeOf(undefined)).toBe(30);
  });

  it("gives exactly N episodes, each with every beat in order; a missing beat is empty", () => {
    const { options } = setup({ episodes: 3 });
    const outline = parseOutline(outlineReply(2), options);
    expect(outline.episodes).toHaveLength(3);
    expect(outline.episodes[0].beats.map((b) => b.beat)).toEqual(BEATS[30]);
    expect(outline.episodes[0].beats.find((b) => b.beat === "Climax")!.text).toBe("Jonah walks out.");
    expect(outline.episodes[0].beats.find((b) => b.beat === "Midpoint")!.text).toBe("");
    expect(outline.episodes[2].title).toBe("");
    expect(() => parseOutline("{}", options)).toThrow(/season outline/u);
  });
});

describe("sorting and building", () => {
  it("sorts each card into an episode or out of the cut, keeping story order", () => {
    const { wall, options, ref } = setup();
    const outline = parseOutline(outlineReply(), options);
    const ids = ["MARA-01", "MARA-02", "MARA-03"].map((r) => ref(r).id);
    expect(sortRequest(wall, wall.characters[0].id, ids, outline)).toContain("CARDS OF MARA, in story order\nc1 [MARA-01, Mara");
    const sorted = parseSort(JSON.stringify({ cards: [{ id: "c1", episode: 2 }, { id: "c2", episode: 1 }, { id: "c9", episode: 1 }] }), ids, 2, false);
    expect([...sorted.values()]).toEqual([2, 2, 0]); // c2 can't go back to episode 1; c3 left out is not in the cut
    expect([...parseSort(JSON.stringify({ cards: [{ id: "c1", episode: 2 }, { id: "c2", episode: 1 }] }), ids, 2, true).values()]).toEqual([2, 1, 0]);
  });

  it("builds an episode beat by beat: scenes in order, merges, gaps, unused cards and checked story order", () => {
    const { wall, options, ref } = setup();
    const outline = parseOutline(outlineReply(), options);
    const ids = ["MARA-01", "MARA-02", "JONAH-01", "NIA-01", "MARA-03"].map((r) => ref(r).id);
    const request = buildRequest(wall, { ...options, document: { name: "d", text: "Doc." } }, outline, 0, ids, "");
    expect(request).toContain("STORY DOCUMENT (d)");
    expect(request).toContain("EPISODE 1 OF 2: Ep 1\nSummary 1\n- Cold open: Mara is asked to work early.");
    expect(request).toContain("Next episode: Ep 2: Summary 2");
    expect(buildSystem(options)).toContain("Build 18-25 scenes");
    const built = parseBuild(JSON.stringify({ title: "The Shift", summary: "s",
      scenes: [{ beat: "Climax", cards: ["c2", "c3"], why: "Same argument" }, { beat: "Cold open", cards: ["c1"], why: "Hook" }, { beat: "Act 3", cards: ["c5", "c1"] }, { beat: "nonsense", cards: ["c99"] }],
      gaps: [{ beat: "Cliffhanger", note: "No cliffhanger: the document has Nia's news." }, { beat: "Midpoint", note: "No reversal." }],
      contradictions: [{ cards: ["c2", "c3"], problem: "Day or night?", fix: { card: "c3", text: "At dawn." } }] }), wall, ids, options);
    expect(built.scenes.map((s) => [s.beat, s.cards.map((id) => wall.cards.find((c) => c.id === id)!.ref)])).toEqual([["Cold open", ["MARA-01"]], ["Act 3", ["MARA-03"]], ["Climax", ["MARA-02", "JONAH-01"]]]);
    expect(built.gaps.map((g) => g.beat)).toEqual(["Midpoint", "Cliffhanger"]);
    expect(built.unused.map((id) => wall.cards.find((c) => c.id === id)!.ref)).toEqual(["NIA-01"]);
    expect(built.outOfOrder).toBe(1); // MARA-02 plays after MARA-03
    expect(built.contradictions[0].fix).toEqual({ card: ref("JONAH-01").id, text: "At dawn." });
  });

  it("estimates the whole run before anything is sent", () => {
    const { wall, options } = setup();
    const size = roughCutSize(wall, options, "");
    expect(size.requests).toBe(1 + 3 + 2);
    expect(size.tokens).toBeGreaterThan(1000);
    expect(storyMaterial({ ...defaultProjectData(), idea: { schemaVersion: 1, dump: "", synopsis: "A family **owes**.", workingTitle: "", logline: "", genre: "", setting: "", themes: "", updatedAt: "" } }, ["idea"], [])).toContain("Synopsis: A family owes.");
    expect(roughCutCards(wall, [wall.characters[1].id]).map((c) => c.ref)).toEqual(["JONAH-01"]);
  });
});

describe("creating the rough cut", () => {
  const plan = () => {
    const { wall, options, ref } = setup();
    const outline = parseOutline(outlineReply(), options);
    const ep1 = ["MARA-01", "MARA-02", "JONAH-01"].map((r) => ref(r).id);
    const b1 = parseBuild(JSON.stringify({ title: "The Shift", summary: "s1", scenes: [{ beat: "Cold open", cards: ["c1"] }, { beat: "Climax", cards: ["c2", "c3"] }],
      gaps: [{ beat: "Act 1 turn", note: "No turn." }, { beat: "Cliffhanger", note: "No hook." }], contradictions: [{ cards: ["c3"], problem: "Day or night?", fix: { card: "c3", text: "At dawn." } }] }), wall, ep1, options);
    const result = mergePlan(outline, [b1, null], [ref("MARA-03").id], ["Episode 2 couldn't be built."]);
    return { wall, ref, result };
  };

  it("makes a new arrangement in beat order, gaps where their beat falls, merges, fixes; Main untouched", () => {
    const { wall, ref, result } = plan();
    const mainBefore = activeArrangement(wall);
    expect(result.unused.map((id) => wall.cards.find((c) => c.id === id)!.ref)).toEqual(["MARA-03"]);
    expect(result.episodes[1].title).toBe("Ep 2");
    const next = createRoughCut(wall, result, { merge: true, fixes: new Set(["0:0"]), gaps: new Set(["0:1", "0:5"]) }, "Rough cut 1 (AI)", 30);
    expect(activeArrangement(next).name).toBe("Rough cut 1 (AI)");
    const [ep1, ep2] = containersFor(next);
    expect([ep1.title, ep1.summary, ep2.title]).toEqual(["Ep 1", "Summary 1", "Ep 2"]); // the approved outline's titles win
    expect(ep1.beats?.find((b) => b.beat === "Climax")?.text).toBe("Jonah walks out.");
    const list = cardsIn(next, ep1.id).map((c) => isNote(c) ? c.description : c.sharedFrom ? "SHARED" : c.ref);
    expect(list).toEqual(["MARA-01", "GAP: Act 1 turn. No turn.", "SHARED", "GAP: Cliffhanger. No hook."]); // only ticked gaps
    // Every beat is told or marked: the beats with nothing became gaps, quoting the outline where it says something.
    expect(result.episodes[0].gaps.map((g) => g.beat)).toEqual(["Act 1", "Act 1 turn", "Act 2", "Midpoint", "Act 3", "Cliffhanger"]);
    expect(result.episodes[0].gaps[3].note).toBe("Nothing in the outline or the cards for this beat yet.");
    expect(cardsIn(next, ep2.id)).toEqual([]);
    expect(next.cards.find((c) => c.id === ref("JONAH-01").id)!.aiEdit?.original).toBe(ref("JONAH-01").description);
    expect(next.cards.find((c) => c.id === ref("MARA-02").id)).toEqual(ref("MARA-02"));
    expect(next.arrangements.find((a) => a.id === wall.activeArrangementId)).toEqual(mainBefore);
    expect(containersFor(next, wall.activeArrangementId)).toEqual(wall.containers);
    expect(restoreOriginal(next, ref("JONAH-01").id).cards.find((c) => c.id === ref("JONAH-01").id)).toEqual(ref("JONAH-01"));
  });

  it("without merging places each card, and nothing ticked adds nothing", () => {
    const { wall, result } = plan();
    const next = createRoughCut(wall, result, { merge: false, fixes: new Set(), gaps: new Set() }, "Rough cut", 30);
    expect(cardsIn(next, containersFor(next)[0].id).map((c) => c.ref)).toEqual(["MARA-01", "MARA-02", "JONAH-01"]);
    expect(next.cards).toEqual(wall.cards);
  });
});

describe("re-assemble one episode", () => {
  it("rebuilds only that episode to its beats, keeping sticky notes and swapping old GAP notes", () => {
    const { wall: base, options } = setup();
    const outline = parseOutline(outlineReply(), options);
    const ids = roughCutCards(base, options.characterIds).map((c) => c.id);
    const plan = mergePlan(outline, [parseBuild(JSON.stringify({ title: "A", scenes: [{ beat: "Cold open", cards: ["c1"] }, { beat: "Act 1", cards: ["c2"] }, { beat: "Act 2", cards: ["c4"] }] }), base, ids, options), null], []);
    let wall = createRoughCut(base, plan, { merge: true, fixes: new Set(), gaps: new Set() }, "Cut", 30);
    const ep = containersFor(wall)[0];
    const [first, second] = cardsIn(wall, ep.id);
    wall = addNote(wall, "Ad break", { before: second.id }).wall;
    wall = addNote(wall, "GAP: old", { containerId: ep.id }).wall;
    const { outline: own, index } = episodeOutline(wall, ep.id, 30);
    expect(index).toBe(0);
    expect(own.episodes[0].beats.find((b) => b.beat === "Cold open")?.text).toBe("Mara is asked to work early.");
    const local = cardsIn(wall, ep.id).filter((c) => !isNote(c)).map((c) => c.id);
    const built = parseBuild(JSON.stringify({ title: "New", summary: "n", scenes: [{ beat: "Act 2", cards: ["c1"] }, { beat: "Cold open", cards: ["c2"] }], gaps: [{ beat: "Climax", note: "No climax." }] }), wall, local, options);
    const next = applyEpisodeBuild(wall, ep.id, built, 30, { merge: true, fixes: new Set(), gaps: new Set([0]), retitle: true, moveUnused: false });
    expect(cardsIn(next, ep.id).map((c) => isNote(c) ? c.description : c.id)).toEqual(["Ad break", second.id, first.id, "GAP: Climax. No climax.", local[2]]);
    expect(next.cards.some((c) => c.description === "GAP: old")).toBe(false);
    expect(containersFor(next)[0]).toMatchObject({ title: "New", summary: "n" });
    expect(cardsIn(next, containersFor(next)[1].id)).toEqual(cardsIn(wall, containersFor(wall)[1].id));
    const moved = applyEpisodeBuild(wall, ep.id, built, 30, { merge: true, fixes: new Set(), gaps: new Set(), retitle: false, moveUnused: true });
    expect(cardsIn(moved, ep.id).some((c) => c.id === local[2])).toBe(false);
  });
});

describe("GAP note to card", () => {
  it("replaces the note with a new card for the character, in the same place", () => {
    let wall = demoWall();
    const ep = containersFor(wall)[0];
    const [first] = cardsIn(wall, ep.id);
    const made = addNote(wall, "GAP: Climax. We never see Jonah come home.", { after: first.id });
    wall = made.wall;
    expect(isGapNote(made.card)).toBe(true);
    expect(gapText(made.card)).toBe("Climax. We never see Jonah come home.");
    const jonah = wall.characters.find((c) => c.name === "Jonah")!;
    const result = cardFromGap(wall, made.card.id, jonah.id)!;
    const list = cardsIn(result.wall, ep.id);
    expect(list[1].id).toBe(result.cardId);
    expect(list[1]).toMatchObject({ ownerId: jonah.id, notes: "Gap to fill: Climax. We never see Jonah come home." });
    expect(result.wall.cards.some((c) => c.id === made.card.id)).toBe(false);
    expect(cardFromGap(wall, first.id, jonah.id)).toBeNull();
  });
});
