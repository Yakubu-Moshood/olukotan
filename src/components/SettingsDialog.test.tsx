// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ version: "0.1.29" as string | null, opened: [] as string[], install: "unavailable" as "installing" | "unavailable" }));
vi.mock("../platform", () => ({
  appVersion: async () => platform.version,
  openExternal: async (url: string) => { platform.opened.push(url); },
  installUpdate: async () => platform.install,
  desktop: { chooseFolder: async () => null },
}));
import { SettingsDialog } from "./SettingsDialog";

const settings = { defaultProjectFolder: "", defaultAuthor: "", theme: "system" as const, autosaveSeconds: 5, googleClientId: "", driveSyncEnabled: false };
const release = (tag: string) => ({ ok: true, status: 200, json: async () => ({ tag_name: tag, html_url: "https://example.test/release", assets: [{ name: `Olukotan_${tag.slice(1)}_x64-setup.exe`, browser_download_url: `https://example.test/${tag}.exe` }] }) });
const open = () => render(<SettingsDialog initial={settings} onClose={() => undefined} onSave={async () => undefined} webMode={false}/>);

describe("Settings → Updates", () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); platform.version = "0.1.29"; platform.opened = []; platform.install = "unavailable"; });

  it("offers a newer version; Update now installs it in place when this copy can", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => release("v0.1.30")));
    platform.install = "installing";
    open();
    await screen.findByText("Olukotan 0.1.29");
    fireEvent.click(screen.getByRole("button", { name: /Check for updates/u }));
    await screen.findByText("Olukotan 0.1.30");
    fireEvent.click(screen.getByRole("button", { name: /Update now/u }));
    await screen.findByText(/Olukotan will restart/u);
    expect(platform.opened).toEqual([]);
  });

  it("falls back to downloading the installer when this copy can't update itself", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => release("v0.1.30")));
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Check for updates/u }));
    fireEvent.click(await screen.findByRole("button", { name: /Update now/u }));
    await waitFor(() => expect(platform.opened).toEqual(["https://example.test/v0.1.30.exe"]));
    await screen.findByText(/Opening the installer download/u);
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

  it("shows the web and phone copy's own build and says when a newer one is out", async () => {
    platform.version = null;
    const site = (build: object) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => build })));
    open();
    await screen.findByText(/updates by itself/u);
    screen.getByText(/This copy:/u);
    site(__OLUKOTAN_BUILD__);
    fireEvent.click(screen.getByRole("button", { name: /Check for updates/u }));
    await screen.findByText("You have the latest version.");
    site({ time: "2099-01-01T00:00:00Z", commit: "newer00" });
    fireEvent.click(screen.getByRole("button", { name: /Check for updates/u }));
    await screen.findByText(/A newer version is ready/u);
    screen.getByRole("button", { name: "Load it now" });
  });
});
