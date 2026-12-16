// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ version: "0.1.29" as string | null, opened: [] as string[] }));
vi.mock("../platform", () => ({
  appVersion: async () => platform.version,
  openExternal: async (url: string) => { platform.opened.push(url); },
  desktop: { chooseFolder: async () => null },
}));
import { SettingsDialog } from "./SettingsDialog";

const settings = { defaultProjectFolder: "", defaultAuthor: "", theme: "system" as const, autosaveSeconds: 5, googleClientId: "", driveSyncEnabled: false };
const release = (tag: string) => ({ ok: true, status: 200, json: async () => ({ tag_name: tag, html_url: "https://example.test/release", assets: [{ name: `Olukotan_${tag.slice(1)}_x64-setup.exe`, browser_download_url: `https://example.test/${tag}.exe` }] }) });
const open = () => render(<SettingsDialog initial={settings} onClose={() => undefined} onSave={async () => undefined} webMode={false}/>);

describe("Settings → Updates", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); platform.version = "0.1.29"; platform.opened = []; });

  it("offers a newer installer and downloads it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => release("v0.1.30")));
    open();
    await screen.findByText("Olukotan 0.1.29");
    fireEvent.click(screen.getByRole("button", { name: /Check for updates/u }));
    await screen.findByText("Olukotan 0.1.30");
    fireEvent.click(screen.getByRole("button", { name: /Download/u }));
    await waitFor(() => expect(platform.opened).toEqual(["https://example.test/v0.1.30.exe"]));
  });

  it("says when this copy is the latest, and when GitHub can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => release("v0.1.29")));
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Check for updates/u }));
    await screen.findByText("You have the latest version.");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    fireEvent.click(screen.getByRole("button", { name: /Check for updates/u }));
    await screen.findByText(/Couldn't reach GitHub/u);
  });

  it("explains that the web and phone version updates on reopen", async () => {
    platform.version = null;
    open();
    await screen.findByText(/updates by itself/u);
    expect(screen.queryByRole("button", { name: /Check for updates/u })).toBeNull();
  });
});
