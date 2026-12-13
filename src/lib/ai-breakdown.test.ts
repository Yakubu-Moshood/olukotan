import { describe, expect, it, vi } from "vitest";
import { defaultProjectData } from "../types";
import { applySuggestions, askClaude, AiError, loadAiSettings, maskKey, parseSuggestions, saveAiSettings, scenePrompt } from "./ai-breakdown";
import { tagText } from "./breakdown";
import { sceneIndex } from "./scene-index";
import { synchroniseSceneMetadata } from "./screenplay-production";
import { parseFountain, serializeFountain } from "./screenplay-elements";

const text = ["EXT. TOBEX INDUSTRIES - LATE AFTERNOON", "", "An ambulance pulls up. Two PARAMEDICS wheel out a stretcher with a body bag.", "", "ABAYOMI", "Who is it?", "", "Segilola's mascara runs as she clutches a framed photograph."].join("\n");
function setup() {
  const prepared = synchroniseSceneMetadata(parseFountain(text), defaultProjectData());
  return { ...prepared, scene: sceneIndex(prepared.document, prepared.projectData)[0] };
}
const reply = (suggestions: unknown[]) => `Here you go:\n${JSON.stringify({ suggestions })}`;

describe("AI tag suggestions", () => {
  it("sends the scene as numbered lines with the existing items", () => {
    const { document, projectData, scene } = setup();
    const tagged = tagText(document, projectData, 1, 3, 12, "vehicles", "Ambulance");
    const prompt = scenePrompt(tagged.document, scene, tagged.projectData);
    expect(prompt).toContain("vehicles: Ambulance");
    expect(prompt).toContain("[1] ACTION: An ambulance pulls up.");
    expect(prompt).toContain("[3] DIALOGUE: Who is it?");
  });

  it("keeps only suggestions whose words are in the scene, skipping words already tagged", () => {
    const { document, projectData, scene } = setup();
    const tagged = tagText(document, projectData, 1, 3, 12, "vehicles", "Ambulance");
    const list = parseSuggestions(reply([
      { line: 1, quote: "ambulance", category: "vehicles", name: "Ambulance" },          // already tagged
      { line: 1, quote: "stretcher", category: "props", name: "Stretcher" },
      { line: 1, quote: "PARAMEDICS", category: "extras", name: "Paramedics", reason: "two, non-speaking" },
      { line: 9, quote: "framed photograph", category: "props", name: "Framed photo" },   // wrong line: found elsewhere
      { line: 4, quote: "mascara", category: "makeup", name: "Running mascara (Segilola)" },
      { line: 1, quote: "a helicopter", category: "vehicles", name: "Helicopter" },       // not in the scene
      { line: 1, quote: "body bag", category: "weapons", name: "x" },                     // unknown category
    ]), tagged.document, scene);
    expect(list.map((item) => [item.category, item.name, item.quote, item.index])).toEqual([
      ["extras", "Paramedics", "PARAMEDICS", 1], ["props", "Stretcher", "stretcher", 1], ["props", "Framed photo", "framed photograph", 4], ["makeup", "Running mascara (Segilola)", "mascara", 4],
    ]);
    const applied = applySuggestions(tagged.document, tagged.projectData, list);
    expect(applied.projectData.breakdown!.items.map((item) => item.name)).toEqual(["Ambulance", "Paramedics", "Stretcher", "Framed photo", "Running mascara (Segilola)"]);
    expect(serializeFountain(applied.document)).toContain("OLUKOTAN:TAGS");
    expect(() => parseSuggestions("Sorry, I can't.", document, scene)).toThrow(/couldn't be read/u);
  });

  it("keeps the key on this device only and masks it for display", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    expect(loadAiSettings(storage)).toBeNull();
    saveAiSettings({ apiKey: " sk-ant-api03-abcdefgh1234 ", model: "" }, storage);
    expect(loadAiSettings(storage)).toEqual({ apiKey: "sk-ant-api03-abcdefgh1234", model: "claude-sonnet-5-5" });
    expect(maskKey("sk-ant-api03-abcdefgh1234")).toBe("sk-ant-…1234");
    saveAiSettings(null, storage); expect(loadAiSettings(storage)).toBeNull();
    // The project format has nowhere to put it.
    expect(JSON.stringify(defaultProjectData())).not.toContain("sk-ant");
  });

  it("calls the Messages API with the user's key and explains failures", async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "thinking", thinking: "…" }, { type: "text", text: "{\"suggestions\":[]}" }] }), { status: 200 }));
    expect(await askClaude({ apiKey: "k", model: "claude-haiku-5-5" }, "scene", ok as unknown as typeof fetch)).toBe("{\"suggestions\":[]}");
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers).toMatchObject({ "x-api-key": "k", "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" });
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "claude-haiku-5-5", messages: [{ role: "user", content: "scene" }] });
    const bad = vi.fn(async () => new Response(JSON.stringify({ error: { message: "invalid x-api-key" } }), { status: 401 }));
    await expect(askClaude({ apiKey: "k", model: "m" }, "s", bad as unknown as typeof fetch)).rejects.toThrow(/wasn't accepted/u);
    const offline = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    await expect(askClaude({ apiKey: "k", model: "m" }, "s", offline as unknown as typeof fetch)).rejects.toBeInstanceOf(AiError);
  });
});
