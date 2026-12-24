import { differs, type Recovery } from "./lib/recovery";
import { withProject } from "./lib/project-lock";
import { approximatePageCount, projectFolderName } from "./lib/screenplay";
import type { DeviceSide } from "./lib/drive-sync";
import type { SyncMemory } from "./lib/sync-decision";
import { defaultProjectData, migrateProjectData, type AppSettings, type CreateProjectInput, type ProjectData, type ProjectManifest, type ProjectPayload, type RecentProject } from "./types";

const DB_NAME = "olukotan-web";
const PROJECTS = "projects";
const SETTINGS = "settings";

interface StoredProject { payload: ProjectPayload; pinned: boolean; lastOpenedAt: string; /** What was last synced with Google Drive. */ sync?: SyncMemory }

/** The saved project isn't the one this screen opened. App.tsx looks for these words; the desktop storage uses the same ones. */
export const CHANGED_OUTSIDE = "changed outside this window";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: "payload.manifest.projectId" });
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Browser storage could not be opened."));
  });
}

async function request<T>(mode: IDBTransactionMode, store: string, action: (value: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const operation = action(transaction.objectStore(store));
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error ?? new Error("Browser storage operation failed."));
    transaction.oncomplete = () => db.close();
  });
}

/** Reads one project and writes back what the callback returns, in a single step no other tab can get between. */
async function change<T>(id: string, work: (stored: StoredProject | undefined, put: (value: StoredProject) => void) => T): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PROJECTS, "readwrite"), store = transaction.objectStore(PROJECTS);
    let result: T, failure: unknown;
    const reading = store.get(id) as IDBRequest<StoredProject | undefined>;
    reading.onsuccess = () => { try { result = work(reading.result, (value) => { store.put(value); }); } catch (reason) { failure = reason; transaction.abort(); } };
    transaction.oncomplete = () => { db.close(); resolve(result); };
    transaction.onabort = () => { db.close(); reject(failure ?? transaction.error ?? new Error("Browser storage operation failed.")); };
  });
}
const idOf = (path: string) => path.replace(/^browser:\/\//, "").split("/")[0];

function recentFromStored(value: StoredProject): RecentProject {
  const { manifest, screenplay, projectPath } = value.payload;
  return { projectId: manifest.projectId, title: manifest.title, projectType: manifest.projectType, path: projectPath,
    storageMode: manifest.storageMode, lastOpenedAt: value.lastOpenedAt, modifiedAt: manifest.updatedAt,
    pinned: value.pinned, pageCount: approximatePageCount(screenplay) };
}

const recoveryKey = (path: string) => `olukotan-recovery:${path}`;
/** Unsaved work for a project. Kept beside the settings because planning with pictures is too big for localStorage, where older versions kept the script alone. */
async function readRecovery(path: string): Promise<Recovery | undefined> {
  const stored = await request<Recovery | undefined>("readonly", SETTINGS, (store) => store.get(recoveryKey(path)));
  if (stored) return stored;
  const old = localStorage.getItem(recoveryKey(path));
  if (!old) return undefined;
  try { return JSON.parse(old) as Recovery; } catch { localStorage.removeItem(recoveryKey(path)); return undefined; }
}

let keepAsked = false;
/** Asks the browser not to clear Olukotan's projects when the device runs short of space. */
async function keepStorage() {
  if (keepAsked) return;
  keepAsked = true;
  try { await navigator.storage?.persist?.(); } catch { /* the browser decides; saving works either way */ }
}

export const webStore = {
  async create(input: CreateProjectInput): Promise<ProjectPayload> {
    const now = new Date().toISOString(); const id = crypto.randomUUID();
    const manifest: ProjectManifest = { schemaVersion: 1, application: "Olukotan", projectId: id, title: input.title.trim(),
      projectType: input.projectType, author: input.author.trim(), createdAt: now, updatedAt: now,
      primaryDocument: "screenplay.fountain", storageMode: "local", language: "en-GB", pageSize: "A4",
      screenplayStandard: "industry-standard", revisionMode: false, currentRevisionSet: null, importHistory: [], exportHistory: [] };
    const screenplay = `Title: ${manifest.title}\nAuthor: ${manifest.author}\nDraft date: ${new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date())}\n\n`;
    const payload: ProjectPayload = { manifest, screenplay, projectPath: `browser://${id}/${projectFolderName(manifest.title)}`, readOnly: false, modifiedAt: Date.now(), projectData: defaultProjectData() };
    await change(id, (_none, put) => put({ payload, pinned: false, lastOpenedAt: now })); return payload;
  },
  async open(path: string): Promise<ProjectPayload> {
    const payload = await change(idOf(path), (stored, put) => {
      if (!stored) throw new Error("This offline project is not available on this device. Connect Google Drive to restore it.");
      put({ ...stored, lastOpenedAt: new Date().toISOString() });
      return structuredClone(stored.payload);
    });
    const recovery = await readRecovery(path);
    if (recovery && recovery.modifiedAt > payload.modifiedAt && differs(recovery, payload.screenplay, payload.projectData)) payload.recovery = recovery;
    payload.projectData = migrateProjectData(payload.projectData); return payload;
  },
  /** expected: when the project was last saved as far as this screen knows (0 skips the check). */
  async save(path: string, content: string, projectData: ProjectData, expected = 0): Promise<number> {
    const modifiedAt = await change(idOf(path), (stored, put) => {
      if (!stored) throw new Error("The local project copy is missing.");
      if (expected && stored.payload.modifiedAt !== expected) throw new Error(`This project was ${CHANGED_OUTSIDE}.`);
      const now = Math.max(Date.now(), stored.payload.modifiedAt + 1), updatedAt = new Date(now).toISOString(); // always a new number, so no save can pass for another
      put({ ...stored, lastOpenedAt: updatedAt, payload: { ...stored.payload, screenplay: content, projectData: migrateProjectData(projectData), modifiedAt: now, recovery: undefined, manifest: { ...stored.payload.manifest, updatedAt } } });
      return now;
    });
    await this.discardRecovery(path); void keepStorage(); return modifiedAt;
  },
  async recents(): Promise<RecentProject[]> {
    const values = await request<StoredProject[]>("readonly", PROJECTS, (store) => store.getAll());
    return values.map(recentFromStored).sort((a,b) => Number(b.pinned)-Number(a.pinned) || b.lastOpenedAt.localeCompare(a.lastOpenedAt));
  },
  /** Deletes a project from this browser, for good. The caller must have asked first. */
  async remove(id: string) {
    const stored = await request<StoredProject | undefined>("readonly", PROJECTS, (store) => store.get(id));
    await request<undefined>("readwrite", PROJECTS, (store) => store.delete(id));
    if (stored) await this.discardRecovery(stored.payload.projectPath);
  },
  pin: (id: string, pinned: boolean) => change(id, (stored, put) => { if (stored) put({ ...stored, pinned }); }),
  async settings(): Promise<AppSettings | undefined> { return request<AppSettings | undefined>("readonly", SETTINGS, (store) => store.get("application")); },
  async saveSettings(value: AppSettings) { await request<IDBValidKey>("readwrite", SETTINGS, (store) => store.put(value, "application")); },
  async recovery(path: string, content: string, projectData: ProjectData) {
    await request<IDBValidKey>("readwrite", SETTINGS, (store) => store.put({ content, projectData, modifiedAt: Date.now() } satisfies Recovery, recoveryKey(path)));
  },
  async discardRecovery(path: string) {
    localStorage.removeItem(recoveryKey(path));
    await request<undefined>("readwrite", SETTINGS, (store) => store.delete(recoveryKey(path)));
  },
  async exportProject(path: string) {
    const project = await this.open(path); const blob = new Blob([project.screenplay], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${projectFolderName(project.manifest.title)}.fountain`; link.click(); URL.revokeObjectURL(link.href);
  },
  recordExport: (path: string, entry: { format: string; path: string; exportedAt: string }) => change(idOf(path), (stored, put) => {
    if (stored) put({ ...stored, payload: { ...stored.payload, manifest: { ...stored.payload.manifest, exportHistory: [...stored.payload.manifest.exportHistory, entry] } } });
  }),
};

/** This browser's projects, as Google Drive sync sees them. */
export const webDevice: DeviceSide = {
  ids: async () => (await request<IDBValidKey[]>("readonly", PROJECTS, (store) => store.getAllKeys())).map(String),
  async read(id) {
    const stored = await request<StoredProject | undefined>("readonly", PROJECTS, (store) => store.get(id));
    if (!stored) return undefined;
    const { payload } = stored, recovery = await readRecovery(payload.projectPath);
    return { payload, memory: stored.sync ?? {}, unsaved: Boolean(recovery && recovery.modifiedAt > payload.modifiedAt && differs(recovery, payload.screenplay, payload.projectData)) };
  },
  remember: (id, update) => change(id, (stored, put) => {
    if (!stored) return; // deleted meanwhile
    const sync = update(stored.sync ?? {});
    put({ ...stored, sync, payload: { ...stored.payload, manifest: { ...stored.payload.manifest, storageMode: sync.base ? "google-drive" : "local" } } });
  }),
  replace: (remote, sync, comparedAt) => change(remote.manifest.projectId, (stored, put) => {
    if (stored?.payload.modifiedAt !== comparedAt) return false;
    put({ payload: remote, pinned: stored?.pinned ?? false, lastOpenedAt: stored?.lastOpenedAt ?? new Date().toISOString(), sync });
    return true;
  }),
  keepBoth: (remote, sync, comparedAt) => change(remote.manifest.projectId, (stored, put) => {
    if (stored?.payload.modifiedAt !== comparedAt) return undefined;
    const when = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(":", ".");
    const mine = stored.payload, projectId = crypto.randomUUID(), title = `${mine.manifest.title} (this device, ${when})`;
    put({ pinned: false, lastOpenedAt: stored.lastOpenedAt, payload: { ...mine, manifest: { ...mine.manifest, projectId, title, storageMode: "local" }, projectPath: `browser://${projectId}/${projectFolderName(title)}` } });
    put({ ...stored, payload: remote, sync });
    return title;
  }),
  exclusively: withProject,
};
