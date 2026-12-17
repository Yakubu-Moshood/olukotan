import { describe, expect, it } from "vitest";
import { checkForUpdate, isNewer, updateNow } from "./updates";

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("update check", () => {
  it("compares versions numerically", () => {
    expect(isNewer("v0.1.12", "0.1.9")).toBe(true);
    expect(isNewer("0.1.9", "0.1.12")).toBe(false);
    expect(isNewer("0.1.5", "0.1.5")).toBe(false);
  });
  it("offers the Windows installer from a newer release", async () => {
    const update = await checkForUpdate("0.1.0", reply(200, { tag_name: "v0.1.7", html_url: "https://x/rel", assets: [{ name: "Olukotan_0.1.7_x64-setup.exe", browser_download_url: "https://x/setup.exe" }] }));
    expect(update).toEqual({ version: "0.1.7", downloadUrl: "https://x/setup.exe", pageUrl: "https://x/rel", publishedAt: undefined });
  });
  it("says nothing when up to date or when no release exists yet", async () => {
    expect(await checkForUpdate("0.1.7", reply(200, { tag_name: "v0.1.7", html_url: "" }))).toBeNull();
    expect(await checkForUpdate("0.1.0", reply(404, {}))).toBeNull();
  });
});

describe("Update now", () => {
  const info = { version: "0.1.40", downloadUrl: "https://example.test/setup.exe", pageUrl: "https://example.test/page" };
  it("installs in place, reporting progress, and doesn't open the download", async () => {
    const status: string[] = [], opened: string[] = [];
    const result = await updateNow(info, (text) => status.push(text), { openExternal: async (url) => { opened.push(url); }, installUpdate: async (progress) => { progress?.(40); progress?.(100); return "installing"; } });
    expect(result).toBe("installing"); expect(opened).toEqual([]);
    expect(status).toEqual(["Downloading Olukotan 0.1.40…", "Downloading Olukotan 0.1.40… 40%", "Downloading Olukotan 0.1.40… 100%", "Installing… Olukotan will restart in a moment."]);
  });
  it("opens the installer download when this copy can't update itself, or the install fails", async () => {
    const opened: string[] = [];
    const deps = (install: () => Promise<"installing" | "unavailable">) => ({ openExternal: async (url: string) => { opened.push(url); }, installUpdate: install });
    expect(await updateNow(info, () => undefined, deps(async () => "unavailable"))).toBe("downloaded");
    const status: string[] = [];
    expect(await updateNow(info, (text) => status.push(text), deps(async () => { throw new Error("signature mismatch"); }))).toBe("downloaded");
    expect(status.at(-1)).toMatch(/couldn't install by itself \(signature mismatch\)/u);
    expect(opened).toEqual([info.downloadUrl, info.downloadUrl]);
  });
});
