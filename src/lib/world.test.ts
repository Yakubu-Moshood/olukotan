import { describe, expect, it } from "vitest";
import { parseFountain } from "./screenplay-elements";
import { blankLocation, emptyWorld, genreRuleQuestions, headingSuggestions, locationKey, locationUses, similarPlace, startHere, unlistedLocations, worldFlags } from "./world";
import { createWall, addNewCard, updateCard } from "./story-wall";

const script = parseFountain("INT. MAMA NGOZI'S SHOP - DAY\n\nShe sews.\n\nEXT. OJA OBA MARKET - NIGHT\n\nFire.\n\nINT. Mama Ngozi’s Shop - NIGHT\n\nLater.\n\nINT. NGOZI SHOP - DAY\n\nTypo heading.\n\nINT. POLICE STATION - DAY\n\nQuestions.");

describe("World", () => {
  it("counts where each place is used, in the script and on the Story Wall", () => {
    const shop = { ...blankLocation("Mama Ngozi's Shop"), setting: "INT" as const };
    const world = { ...emptyWorld(), locations: [shop, blankLocation("Oja Oba Market")] };
    let wall = createWall({ format: "Feature film", count: 3 });
    const made = addNewCard(wall, ""); wall = updateCard(made.wall, made.card.id, { heading: "EXT. OJA OBA MARKET - DAY" });
    const uses = locationUses(world, script.elements, wall);
    expect(uses.get(shop.id)!.scenes).toHaveLength(2);
    expect(uses.get(world.locations[1].id)!.scenes).toHaveLength(1);
    expect(uses.get(world.locations[1].id)!.cards).toHaveLength(1);
    expect(locationKey("Mama Ngozi’s  shop")).toBe(locationKey("MAMA NGOZI'S SHOP"));
    expect(worldFlags(world, uses)).toEqual(["Mama Ngozi's Shop is used in 2 scenes and cards but has no description yet.", "Oja Oba Market is used in 2 scenes and cards but has no description yet."]);
    const unlisted = unlistedLocations(world, script.elements, wall);
    expect(unlisted.map((item) => [item.name, item.maybe])).toEqual([["NGOZI SHOP", "Mama Ngozi's Shop"], ["POLICE STATION", undefined]]);
    expect(similarPlace("MARKET", world.locations)?.name).toBe("Oja Oba Market");
    expect(headingSuggestions(world)).toEqual(["MAMA NGOZI'S SHOP", "OJA OBA MARKET"]);
  });

  it("guides new writers with a checklist and genre questions", () => {
    const world = { ...emptyWorld(), locations: [blankLocation("A"), blankLocation("B"), blankLocation("C")], rules: [{ id: "r", rule: "No selling without blessing", broken: "" }] };
    expect(startHere(world).map((item) => item.done)).toEqual([true, false, false]);
    expect(worldFlags(world, new Map())).toEqual(["The rule \"No selling without blessing\" doesn't say what happens when it's broken."]);
    expect(genreRuleQuestions("Supernatural crime thriller").map((item) => item.genre)).toEqual(["Supernatural", "Crime"]);
    expect(genreRuleQuestions("Romantic comedy")).toEqual([]);
  });
});
