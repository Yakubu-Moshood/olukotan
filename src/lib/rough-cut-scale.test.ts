import { describe, expect, it } from "vitest";
import { activeArrangement, addCard, addCharacter, addNote, cardsIn, containersFor, createWall, demoWall, isNote } from "./story-wall";
import {
  applyEpisodePass, cardFromGap, episodeRequest, gapText, isGapNote, isLargeStory, LARGE_CARDS, mergeEpisodePasses, parseEpisodePass, parseRoughCut, planRequest, planSystem,
  type RoughCutOptions,
} from "./rough-cut";

const refOf = (wall: ReturnType<typeof demoWall>, id: string) => wall.cards.find((c) => c.id === id)!.ref;

function bigWall(n: number) {
  let wall = createWall({ format: "Series", count: 2 });
  const made = addCharacter(wall, { name: "Jochebed", prefix: "JOCHEBED", color: "#c00" } as never); wall = made.wall;
  for (let i = 0; i < n; i++) wall = addCard(wall, { ownerId: made.character.id, shortTitle: `Beat ${i + 1}`, description: `Something happens ${i + 1}.` }).wall;
  return { wall, id: made.character.id };
}

describe("large stories", () => {
  it("switches to two steps above the card limit and sends short card lines in the plan", () => {
    const small = bigWall(10), large = bigWall(LARGE_CARDS + 5);
    const options = (id: string): RoughCutOptions => ({ episodes: 6, scenesPerEpisode: null, allowFlashbacks: false, characterIds: [id], sources: [] });
    expect(isLargeStory(small.wall, options(small.id), "")).toBe(false);
    expect(isLargeStory(large.wall, options(large.id), "")).toBe(true);
    expect(planSystem(options(large.id))).toContain("exactly 6 episodes");
    expect(planRequest(large.wall, options(large.id), "")).toContain("c125 [JOCHEBED-125]: Beat 125");
  });

  it("refines each episode, keeps every card in it, and merges into one plan", () => {
    const wall = demoWall();
    const options: RoughCutOptions = { episodes: 2, scenesPerEpisode: null, allowFlashbacks: false, characterIds: wall.characters.map((c) => c.id), sources: [] };
    // c1 MARA-01, c2 MARA-02, c3 MARA-03, c4 JONAH-01, c5 NIA-01
    const plan = parseRoughCut(JSON.stringify({ shared: [], episodes: [{ title: "A", summary: "a", cards: ["c1", "c4", "c2"] }, { title: "B", summary: "b", cards: ["c5", "c3"] }] }), wall, options);
    const ep1 = plan.episodes[0].cards;
    const request = episodeRequest(wall, ep1, { number: 1, total: 2, title: "A", summary: "a", next: "b" }, "");
    expect(request).toContain("Episode 1 of 2: A");
    expect(request).toContain("c2 [JONAH-01, Jonah]");
    // AI puts MARA-02 before MARA-01 (fixed back), drops JONAH-01 (kept at the end), and flags a gap and a contradiction.
    const pass = parseEpisodePass(JSON.stringify({ title: "The Shift", summary: "s", cards: ["c3", "c1"], gaps: [{ after: "c1", note: "Missing beat." }],
      contradictions: [{ cards: ["c1", "c3"], problem: "Day or night?", fix: { card: "c3", text: "Fixed text." } }] }), wall, ep1, false);
    expect(pass.cards.map((id) => refOf(wall, id))).toEqual(["MARA-01", "MARA-02", "JONAH-01"]);
    expect(pass.reordered).toBe(2);
    expect(pass.gaps[0].after && refOf(wall, pass.gaps[0].after)).toBe("MARA-01");
    const merged = mergeEpisodePasses(plan, [pass, null]);
    expect(merged.episodes[0].title).toBe("The Shift");
    expect(merged.episodes[1]).toEqual(plan.episodes[1]);
    expect(merged.gaps).toEqual([{ episode: 1, after: pass.gaps[0].after, note: "Missing beat." }]);
    expect(merged.contradictions).toHaveLength(1);
  });
});

describe("re-assemble one episode", () => {
  it("reorders the episode, keeps sticky notes in place, swaps old GAP notes for new ones and can retitle", () => {
    let wall = demoWall();
    const ep = containersFor(wall)[0];
    const scenes = cardsIn(wall, ep.id).filter((c) => !isNote(c));
    expect(scenes.length).toBeGreaterThanOrEqual(2);
    wall = addNote(wall, "Ad break", { before: scenes[1].id }).wall;
    wall = addNote(wall, "GAP: old gap", { containerId: ep.id }).wall;
    const ids = scenes.map((c) => c.id);
    const pass = { title: "New title", summary: "New summary", cards: [...ids].reverse(), contradictions: [{ cards: [ids[0]], problem: "p", fix: { card: ids[0], text: "Fixed." } }], gaps: [{ after: null, note: "Start gap" }], reordered: 0 };
    const next = applyEpisodePass(wall, ep.id, pass, { fixes: new Set([0]), gaps: new Set([0]), retitle: true });
    const after = cardsIn(next, ep.id);
    const expected = ["GAP: Start gap", ...[...ids].reverse().flatMap((id) => id === ids[1] ? ["Ad break", id] : [id])];
    expect(after.map((c) => isNote(c) ? c.description : c.id)).toEqual(expected);
    expect(next.cards.some((c) => c.description === "GAP: old gap")).toBe(false);
    expect(next.cards.find((c) => c.id === ids[0])!.aiEdit?.original).toBe(scenes[0].description);
    expect(containersFor(next)[0]).toMatchObject({ title: "New title", summary: "New summary" });
    // Other episodes untouched.
    const other = containersFor(wall)[1];
    expect(cardsIn(next, other.id)).toEqual(cardsIn(wall, other.id));
    const kept = applyEpisodePass(wall, ep.id, pass, { fixes: new Set(), gaps: new Set(), retitle: false });
    expect(containersFor(kept)[0].title).toBe(ep.title);
    expect(kept.cards.find((c) => c.id === ids[0])!.description).toBe(scenes[0].description);
  });
});

describe("GAP note to card", () => {
  it("replaces the note with a new card for the character, in the same place", () => {
    let wall = demoWall();
    const ep = containersFor(wall)[0];
    const [first] = cardsIn(wall, ep.id);
    const made = addNote(wall, "GAP: We never see Jonah come home.", { after: first.id });
    wall = made.wall;
    expect(isGapNote(made.card)).toBe(true);
    expect(gapText(made.card)).toBe("We never see Jonah come home.");
    const jonah = wall.characters.find((c) => c.name === "Jonah")!;
    const result = cardFromGap(wall, made.card.id, jonah.id)!;
    const list = cardsIn(result.wall, ep.id);
    expect(list[1].id).toBe(result.cardId);
    expect(list[1]).toMatchObject({ ownerId: jonah.id, notes: "Gap to fill: We never see Jonah come home." });
    expect(result.wall.cards.some((c) => c.id === made.card.id)).toBe(false);
    expect(activeArrangement(result.wall).placements.some((p) => p.cardId === made.card.id)).toBe(false);
    expect(cardFromGap(wall, first.id, jonah.id)).toBeNull();
  });
});
