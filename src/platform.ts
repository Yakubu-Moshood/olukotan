import type { AppSettings, CreateProjectInput, ExportFormat, ProjectData, ProjectPayload, RecentProject } from "./types";
import { webStore } from "./web-store";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface OlukotanPlatform {
  kind: "desktop" | "web";
  chooseFolder(title: string): Promise<string | null>;
  createProject(input: CreateProjectInput): Promise<ProjectPayload>;
  openProject(path: string): Promise<ProjectPayload>;
  save(path: string, content: string, expectedModifiedAt: number, projectData: ProjectData): Promise<number>;
  /** Keeps a copy of unsaved work: the script and everything planned around it. */
  recover(path: string, content: string, projectData: ProjectData): Promise<void>;
  discardRecovery(path: string): Promise<void>;
  recents(): Promise<RecentProject[]>;
  removeRecent(id: string): Promise<void>;
  pinRecent(id: string, pinned: boolean): Promise<void>;
  settings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;
  reveal(path: string): Promise<void>;
  importProject(payload: ProjectPayload): Promise<void>;
  recordExport(path: string, entry: { format: ExportFormat; path: string; exportedAt: string }): Promise<void>;
  /** Automatic timed backups (desktop only): kept in the project's versions folder. */
  writeVersion?(path: string, content: string, projectData: ProjectData, keep: number): Promise<void>;
  listVersions?(path: string): Promise<{ name: string; modifiedAt: number }[]>;
  readVersion?(path: string, name: string): Promise<{ content: string; projectData?: ProjectData }>;
}

const defaults: AppSettings = { defaultProjectFolder: "This device", defaultAuthor: "", theme: "system", autosaveSeconds: 5, googleClientId: "", driveSyncEnabled: false };

const webPlatform: OlukotanPlatform = {
  kind: "web",
  async chooseFolder() { return "This device"; },
  createProject: (input) => webStore.create(input), openProject: (path) => webStore.open(path),
  save: (path, content, _expectedModifiedAt, projectData) => webStore.save(path, content, projectData), recover: (path, content, projectData) => webStore.recovery(path, content, projectData),
  discardRecovery: (path) => webStore.discardRecovery(path), recents: () => webStore.recents(),
  removeRecent: (id) => webStore.remove(id), pinRecent: (id, pinned) => webStore.pin(id, pinned),
  async settings() {
    const stored = await webStore.settings();
    // The published web app carries its Google sign-in client ID, so a phone only needs to tap Sync.
    const builtIn = (import.meta.env?.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? "";
    const merged = { ...defaults, ...stored };
    if (builtIn && !merged.googleClientId) return { ...merged, googleClientId: builtIn, driveSyncEnabled: true };
    return merged;
  }, saveSettings: (value) => webStore.saveSettings(value),
  reveal: (path) => webStore.exportProject(path), importProject: (payload) => webStore.importProject(payload),
  recordExport: (path, entry) => webStore.recordExport(path, entry),
};

const desktopPlatform: OlukotanPlatform = {
  kind: "desktop",
  async chooseFolder(title) { const { open } = await import("@tauri-apps/plugin-dialog"); const result = await open({ directory: true, multiple: false, title }); return typeof result === "string" ? result : null; },
  async createProject(input) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("create_project", { parentPath: input.parentPath, title: input.title, projectType: input.projectType, author: input.author }); },
  async openProject(projectPath) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("open_project", { projectPath }); },
  async save(projectPath, content, expectedModifiedAt, projectData) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("save_screenplay", { projectPath, content, expectedModifiedAt, projectData }); },
  async recover(projectPath, content, projectData) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("write_recovery", { projectPath, content, projectData }); },
  async discardRecovery(projectPath) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("discard_recovery", { projectPath }); },
  async recents() { const { invoke } = await import("@tauri-apps/api/core"); return invoke("recent_projects"); },
  async removeRecent(projectId) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("remove_recent", { projectId }); },
  async pinRecent(projectId, pinned) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("pin_recent", { projectId, pinned }); },
  async settings() { const { invoke } = await import("@tauri-apps/api/core"); return { ...defaults, ...await invoke<AppSettings>("get_settings") }; },
  async saveSettings(settings) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("save_settings", { settings }); },
  async reveal(projectPath) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("reveal_in_explorer", { projectPath }); },
  async importProject() { throw new Error("Drive import is available in the web companion."); },
  async recordExport(projectPath, entry) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("record_export", { projectPath, entry }); },
  async writeVersion(projectPath, content, projectData, keep) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("write_version", { projectPath, content, projectData, keep }); },
  async listVersions(projectPath) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("list_versions", { projectPath }); },
  async readVersion(projectPath, name) { const { invoke } = await import("@tauri-apps/api/core"); return invoke("read_version", { projectPath, name }); },
};

export const platform = isTauri ? desktopPlatform : webPlatform;
export const desktop = platform;

/** Saves a generated file. Desktop: native Save dialog (any folder, including Google Drive). Web: browser download. Returns where it went, or null if cancelled. */
export async function saveFileAs(fileName: string, data: Uint8Array | string, filterName: string, extensions: string[]): Promise<string | null> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({ defaultPath: fileName, filters: [{ name: filterName, extensions }] });
    if (!path) return null;
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("write_export_file", { path, data: Array.from(bytes) });
    return path;
  }
  const blob = new Blob([bytes as BlobPart]);
  const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = fileName; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  return `Downloads/${fileName}`;
}

export async function openExternal(url: string): Promise<void> {
  if (isTauri) { const { invoke } = await import("@tauri-apps/api/core"); await invoke("open_external", { url }); return; }
  window.open(url, "_blank", "noopener");
}

/** Closes the app window (desktop). Returns false on the web, where the caller should go home instead. */
export async function closeAppWindow(): Promise<boolean> {
  if (!isTauri) return false;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close(); return true;
}

export async function toggleFullscreen(): Promise<void> {
  if (isTauri) { const { getCurrentWindow } = await import("@tauri-apps/api/window"); const win = getCurrentWindow(); await win.setFullscreen(!(await win.isFullscreen())); return; }
  if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();
}

/** Sets the window's title bar text (desktop) and the document title (web). */
export async function setWindowTitle(title: string): Promise<void> {
  document.title = title;
  if (!isTauri) return;
  try { const { getCurrentWindow } = await import("@tauri-apps/api/window"); await getCurrentWindow().setTitle(title); } catch { /* title is cosmetic */ }
}

/** The installed app's version (desktop), or null on the web, where the build itself says which one it is (see checkForWebUpdate). */
export async function appVersion(): Promise<string | null> {
  if (!isTauri) return null;
  const { getVersion } = await import("@tauri-apps/api/app");
  return getVersion();
}

/**
 * One-click update on the desktop app: downloads the signed update, installs it and restarts Olukotan. Returns
 * "unavailable" when this copy can't update itself (a build without the updater key, or the release wasn't signed), so the
 * caller can fall back to downloading the installer. The update's signature is checked against the public key built into
 * the app before anything is installed.
 */
export async function installUpdate(onProgress?: (percent: number | null) => void): Promise<"installing" | "unavailable"> {
  if (!isTauri) return "unavailable";
  let update: Awaited<ReturnType<typeof import("@tauri-apps/plugin-updater").check>>;
  try { const { check } = await import("@tauri-apps/plugin-updater"); update = await check(); }
  catch { return "unavailable"; }
  if (!update) return "unavailable";
  let total = 0, done = 0;
  await update.downloadAndInstall((event) => {
    if (event.event === "Started") total = event.data.contentLength ?? 0;
    if (event.event === "Progress") { done += event.data.chunkLength; onProgress?.(total ? Math.min(100, Math.round((done / total) * 100)) : null); }
  });
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
  return "installing";
}
