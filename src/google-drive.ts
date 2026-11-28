import { projectFolderName } from "./lib/screenplay";
import { migrateProjectData, type ProjectManifest, type ProjectPayload } from "./types";

declare global {
  interface Window {
    google?: { accounts: { oauth2: {
      initTokenClient(config: { client_id: string; scope: string; callback(response: { access_token?: string; error?: string }): void }): { requestAccessToken(options?: { prompt?: string }): void };
      revoke(token: string, done: () => void): void;
    } } };
  }
}

const API = "https://www.googleapis.com/drive/v3";
/**
 * Full Drive access, so the phone sees the same "My Drive/Olukotan" folder the desktop app writes
 * through Google Drive for desktop. (The narrower drive.file scope only sees files this web app
 * created itself.) Google shows an "unverified app" notice for this scope until the app is verified.
 */
const SCOPE = "https://www.googleapis.com/auth/drive";
/** Top-level folder in My Drive that holds Olukotan projects (shared with the desktop app). */
export const DRIVE_FOLDER = "Olukotan";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
let accessToken = "";

interface DriveFile { id: string; name: string; mimeType?: string; modifiedTime?: string }

async function loadIdentity() {
  if (window.google?.accounts.oauth2) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-olukotan-google]');
    if (existing) { existing.addEventListener("load", () => resolve(), { once: true }); return; }
    const script = document.createElement("script"); script.src = "https://accounts.google.com/gsi/client"; script.async = true; script.dataset.olukotanGoogle = "true";
    script.onload = () => resolve(); script.onerror = () => reject(new Error("Google sign-in could not be loaded. Your offline copy is still safe.")); document.head.append(script);
  });
}

async function authorise(clientId: string): Promise<string> {
  if (accessToken) return accessToken;
  if (!clientId.trim()) throw new Error("Add a Google OAuth client ID in Settings before connecting Drive.");
  await loadIdentity();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({ client_id: clientId.trim(), scope: SCOPE,
      callback: (response) => { if (response.access_token) { accessToken = response.access_token; resolve(accessToken); } else reject(new Error(response.error || "Google Drive access was not granted.")); } });
    client.requestAccessToken({ prompt: "select_account" });
  });
}

async function driveFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path.startsWith("http") ? path : `${API}${path}`, { ...init, headers: { Authorization: `Bearer ${accessToken}`, ...(init.headers ?? {}) } });
  if (!response.ok) { if (response.status === 401) accessToken = ""; throw new Error(`Google Drive could not complete the request (${response.status}). Your local copy was not changed.`); }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

async function list(q: string): Promise<DriveFile[]> {
  const result = await driveFetch<{ files: DriveFile[] }>(`/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,modifiedTime)&pageSize=1000`); return result.files;
}

async function createMetadata(name: string, mimeType: string, parents: string[], appProperties?: Record<string,string>): Promise<DriveFile> {
  return driveFetch("/files?fields=id,name,mimeType", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType, parents, appProperties }) });
}

const FOLDER = "application/vnd.google-apps.folder";
const quote = (value: string) => value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");

/** My Drive/Olukotan (created on first save if missing). */
async function ensureRoot(create: boolean): Promise<DriveFile | undefined> {
  const found = (await list(`trashed=false and mimeType='${FOLDER}' and 'root' in parents and name='${quote(DRIVE_FOLDER)}'`))[0];
  if (found || !create) return found;
  return createMetadata(DRIVE_FOLDER, FOLDER, ["root"]);
}

/** Every folder that may hold projects: My Drive/Olukotan, plus "Olukotan Projects" from earlier web versions. */
async function projectRoots(): Promise<DriveFile[]> {
  const main = await ensureRoot(false);
  const legacy = await list(`trashed=false and mimeType='${FOLDER}' and appProperties has { key='olukotanRoot' and value='true' }`);
  return [...(main ? [main] : []), ...legacy.filter((folder) => folder.id !== main?.id)];
}

/** Drive folder id of each project seen, by project id (desktop-made folders carry no Drive tags). */
const projectFolders = new Map<string, string>();

async function readManifest(folderId: string): Promise<{ manifest: ProjectManifest; files: DriveFile[] } | undefined> {
  const files = await list(`trashed=false and '${folderId}' in parents`);
  const manifestFile = files.find((file) => file.name === "olukotan-project.json");
  if (!manifestFile) return undefined;
  try {
    const manifest = JSON.parse(await downloadText(manifestFile.id)) as ProjectManifest;
    return manifest.application === "Olukotan" ? { manifest, files } : undefined;
  } catch { return undefined; }
}

async function findProjectFolder(projectId: string): Promise<string | undefined> {
  const cached = projectFolders.get(projectId); if (cached) return cached;
  for (const root of await projectRoots()) {
    for (const folder of await list(`trashed=false and '${root.id}' in parents and mimeType='${FOLDER}'`)) {
      const found = await readManifest(folder.id);
      if (found) projectFolders.set(found.manifest.projectId, folder.id);
      if (found?.manifest.projectId === projectId) return folder.id;
    }
  }
  return undefined;
}

async function uploadText(folderId: string, name: string, mimeType: string, content: string) {
  const existing = (await list(`trashed=false and '${folderId}' in parents and name='${quote(name)}'`))[0];
  const file = existing ?? await createMetadata(name, mimeType, [folderId]);
  await driveFetch(`${UPLOAD}/files/${file.id}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": `${mimeType}; charset=utf-8` }, body: content });
}

async function downloadText(id: string): Promise<string> {
  const response = await fetch(`${API}/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new Error(`A Google Drive project file could not be downloaded (${response.status}).`); return response.text();
}

export const googleDrive = {
  get connected() { return Boolean(accessToken); },
  async connect(clientId: string) { await authorise(clientId); },
  disconnect() { const token = accessToken; accessToken = ""; if (token && window.google?.accounts.oauth2) window.google.accounts.oauth2.revoke(token, () => undefined); },
  async push(clientId: string, project: ProjectPayload, screenplay: string) {
    await authorise(clientId);
    const existingId = await findProjectFolder(project.manifest.projectId);
    const folder: DriveFile = existingId ? { id: existingId, name: "" } : await createMetadata(projectFolderName(project.manifest.title), FOLDER, [(await ensureRoot(true))!.id], { olukotanProjectId: project.manifest.projectId });
    projectFolders.set(project.manifest.projectId, folder.id);
    if (existingId) {
      const remote = await readManifest(folder.id);
      // Never overwrite a newer save from the desktop app (or another phone).
      if (remote && Date.parse(remote.manifest.updatedAt) > Date.parse(project.manifest.updatedAt)) {
        throw new Error("Google Drive contains a newer version of this project. Sync from Drive before uploading; your local copy remains safe.");
      }
    }
    const manifest: ProjectManifest = { ...project.manifest, updatedAt: new Date().toISOString(), storageMode: "google-drive" };
    await uploadText(folder.id, "olukotan-project.json", "application/json", JSON.stringify(manifest, null, 2));
    await uploadText(folder.id, "screenplay.fountain", "text/plain", screenplay);
    await uploadText(folder.id, "screenplay-data.json", "application/json", JSON.stringify(migrateProjectData(project.projectData), null, 2));
    return { ...project, manifest, screenplay, projectData: migrateProjectData(project.projectData), modifiedAt: Date.parse(manifest.updatedAt), recovery: undefined } satisfies ProjectPayload;
  },
  async pull(clientId: string): Promise<ProjectPayload[]> {
    await authorise(clientId);
    const folders = (await Promise.all((await projectRoots()).map((root) => list(`trashed=false and '${root.id}' in parents and mimeType='${FOLDER}'`)))).flat();
    const projects: ProjectPayload[] = [];
    for (const folder of folders) {
      const found = await readManifest(folder.id); if (!found) continue;
      const { manifest, files } = found;
      const screenplayFile = files.find((file) => file.name === "screenplay.fountain");
      if (!screenplayFile || manifest.schemaVersion !== 1) continue;
      projectFolders.set(manifest.projectId, folder.id);
      try {
        manifest.storageMode = "google-drive"; const screenplay = await downloadText(screenplayFile.id);
        const dataFile = files.find((file) => file.name === "screenplay-data.json");
        const projectData = dataFile ? migrateProjectData(JSON.parse(await downloadText(dataFile.id))) : migrateProjectData();
        projects.push({ manifest, screenplay, projectData, projectPath: `browser://${manifest.projectId}/${projectFolderName(manifest.title)}`, readOnly: false, modifiedAt: Date.parse(manifest.updatedAt) || Date.now() });
      } catch { continue; }
    }
    return projects;
  }
};
