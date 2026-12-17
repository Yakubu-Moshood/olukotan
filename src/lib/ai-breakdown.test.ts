import { describe, expect, it, vi } from "vitest";
import { defaultProjectData } from "../types";
import { activeSettings, applySuggestions, askAi, askClaude, AiError, loadAiConfig, loadAiSettings, maskKey, parseSuggestions, saveAiConfig, saveAiSettings, scenePrompt } from "./ai-breakdown";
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
    expect(loadAiSettings(storage)).toEqual({ provider: "anthropic", apiKey: "sk-ant-api03-abcdefgh1234", model: "claude-sonnet-5-5" });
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

describe("AI provider: Anthropic or OpenAI", () => {
  const memory = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), data }; };

  it("reads the older Anthropic-only settings, keeps both keys, and uses the chosen one", () => {
    const storage = memory();
    storage.setItem("olukotan-ai-settings", JSON.stringify({ apiKey: "sk-ant-old", model: "claude-haiku-5-5" }));
    expect(loadAiSettings(storage)).toEqual({ provider: "anthropic", apiKey: "sk-ant-old", model: "claude-haiku-5-5" });
    const config = loadAiConfig(storage);
    saveAiConfig({ ...config, provider: "openai", openai: { apiKey: " sk-open ", model: "" } }, storage);
    expect(loadAiSettings(storage)).toEqual({ provider: "openai", apiKey: "sk-open", model: "gpt-6.2-sol" });
    expect(loadAiConfig(storage).anthropic?.apiKey).toBe("sk-ant-old");
    // Chosen service without a key: not ready
    saveAiConfig({ provider: "openai", anthropic: { apiKey: "sk-ant-old", model: "" } }, storage);
    expect(loadAiSettings(storage)).toBeNull();
    expect(activeSettings({ provider: "anthropic", anthropic: { apiKey: "k", model: "" } })?.model).toBe("claude-sonnet-5-5");
    saveAiConfig(null, storage); expect(storage.data.size).toBe(0);
  });

  it("calls OpenAI's chat completions with the key as a bearer token and reads the reply text", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" }, finish_reason: "stop" }] }), { status: 200 }));
    const text = await askAi({ provider: "openai", apiKey: "sk-open", model: "gpt-6.2-sol" }, "Scene text", fetchImpl as unknown as typeof fetch, { system: "Be brief", maxTokens: 3000 });
    expect(text).toBe("{\"ok\":true}");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer sk-open");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ model: "gpt-6.2-sol", max_completion_tokens: 8000, messages: [{ role: "system", content: "Be brief" }, { role: "user", content: "Scene text" }] });
    expect(JSON.stringify(init.headers)).not.toContain("anthropic");
  });

  it("explains no credit, a bad key, a cut-off answer and a blocked request", async () => {
    const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    const openai = { provider: "openai" as const, apiKey: "k", model: "m" };
    await expect(askAi(openai, "x", reply(429, { error: { message: "You exceeded your current quota", code: "insufficient_quota" } }))).rejects.toThrow(/OpenAI account has no credit/u);
    await expect(askAi({ provider: "anthropic", apiKey: "k", model: "m" }, "x", reply(400, { error: { message: "Your credit balance is too low to access the Anthropic API." } }))).rejects.toThrow(/Anthropic account has no credit/u);
    await expect(askAi(openai, "x", reply(401, { error: { message: "Incorrect API key" } }))).rejects.toThrow(/OpenAI API key wasn't accepted/u);
    await expect(askAi(openai, "x", reply(200, { choices: [{ message: { content: "" }, finish_reason: "length" }] }))).rejects.toThrow(/ran out of room/u);
    await expect(askAi(openai, "x", vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch)).rejects.toThrow(/Couldn't reach OpenAI/u);
  });
});
