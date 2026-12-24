import { projectFolderName } from "./lib/screenplay";
import { fingerprintOf, type Fingerprint } from "./lib/sync-decision";
import { migrateProjectData, type ProjectManifest, type ProjectPayload } from "./types";

declare global {
  interface Window {
    google?: { accounts: { oauth2: {
      initTokenClient(config: { client_id: string; scope: string; callback(response: { access_token?: string; error?: string }): void; error_callback?(error: { type?: string; message?: string }): void }): { requestAccessToken(options?: { prompt?: string }): void };
      revoke(token: string, done: () => void): void;
    } } };
  }
}

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
/**
 * Full Drive access, so the phone sees the same "My Drive/Olukotan" folder the desktop app writes
 * through Google Drive for desktop. (The narrower drive.file scope only sees files this web app
 * created itself.) Google shows an "unverified app" notice for this scope until the app is verified.
 */
const SCOPE = "https://www.googleapis.com/auth/drive";
/** Top-level folder in My Drive that holds Olukotan projects (shared with the desktop app). */
export const DRIVE_FOLDER = "Olukotan";
const FOLDER = "application/vnd.google-apps.folder";
const MANIFEST = "olukotan-project.json", SCRIPT = "screenplay.fountain", DATA = "screenplay-data.json";
/** A half-finished save older than this is taken as it stands (the device that began it isn't coming back). */
const SETTLED_MS = 15 * 60_000;
let accessToken = "";

/** Drive refused the sign-in: it ran out or was withdrawn. The writer has to connect again. */
export class SignedOutError extends Error { constructor() { super("The Google Drive sign-in has ended."); this.name = "SignedOutError"; } }

interface DriveFile { id: string; name: string; mimeType?: string; modifiedTime?: string; md5Checksum?: string }
/** The manifest as this app uploads it: it says what the script and planning beside it should be. The PC drops the note when it saves. */
type UploadedManifest = ProjectManifest & { contentFingerprint?: Fingerprint };

/** One project folder in Drive, as found. */
export interface RemoteProject {
  projectId: string; title: string; folderId: string;
  state: "complete" | "incomplete" | "unreadable" | "duplicate";
  files: DriveFile[];
  /** Present when the script and planning could be read. */
  payload?: ProjectPayload; fingerprint?: Fingerprint;
  /** Extra copies such as "screenplay (1).fountain" that Google Drive makes when two devices save at once. */
  extraCopies: string[];
}

async function loadIdentity() {
  if (window.google?.accounts.oauth2) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-olukotan-google]');
    if (existing) { existing.addEventListener("load", () => resolve(), { once: true }); return; }
    const script = document.createElement("script"); script.src = "https://accounts.google.com/gsi/client"; script.async = true; script.dataset.olukotanGoogle = "true";
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error("Google sign-in could not be loaded. Your copy on this device is safe.")); };
    document.head.append(script);
  });
}

async function authorise(clientId: string): Promise<void> {
  if (accessToken) return;
  if (!clientId.trim()) throw new Error("Add a Google OAuth client ID in Settings before connecting Drive.");
  await loadIdentity();
  await new Promise<void>((resolve, reject) => {
    const refused = (reason?: string) => reject(new Error(reason || "Google Drive access was not granted."));
    const client = window.google!.accounts.oauth2.initTokenClient({ client_id: clientId.trim(), scope: SCOPE,
      callback: (response) => { if (response.access_token) { accessToken = response.access_token; resolve(); } else refused(response.error); },
      error_callback: (error) => refused(error.type === "popup_closed" ? "The Google sign-in window was closed." : error.message) });
    client.requestAccessToken({ prompt: "select_account" });
  });
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  if (!accessToken) throw new SignedOutError();
  const response = await fetch(path.startsWith("http") ? path : `${API}${path}`, { ...init, headers: { Authorization: `Bearer ${accessToken}`, ...(init.headers ?? {}) } });
  if (response.status === 401) { accessToken = ""; throw new SignedOutError(); }
  if (!response.ok) throw new Error(`Google Drive could not complete the request (${response.status}). Your copy on this device is safe.`);
  return response;
}
const json = async <T>(path: string, init?: RequestInit) => await (await request(path, init)).json() as T;
const download = async (id: string) => (await request(`/files/${id}?alt=media`)).text();
const quote = (value: string) => value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");

async function list(q: string): Promise<DriveFile[]> {
  const found: DriveFile[] = []; let next = "";
  do {
    const page = await json<{ files: DriveFile[]; nextPageToken?: string }>(`/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,mimeType,modifiedTime,md5Checksum)&pageSize=1000${next && `&pageToken=${encodeURIComponent(next)}`}`);
    found.push(...page.files); next = page.nextPageToken ?? "";
  } while (next);
  return found;
}
const inFolder = (id: string) => list(`trashed=false and '${id}' in parents`);

async function createFolder(name: string, parent: string, appProperties?: Record<string, string>): Promise<DriveFile> {
  return json("/files?fields=id,name,mimeType", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent], appProperties }) });
}

/** My Drive/Olukotan (created on first save if missing). */
async function ensureRoot(create: boolean): Promise<DriveFile | undefined> {
  const found = (await list(`trashed=false and mimeType='${FOLDER}' and 'root' in parents and name='${quote(DRIVE_FOLDER)}'`))[0];
  return found || !create ? found : createFolder(DRIVE_FOLDER, "root");
}

/** Every folder that may hold projects: My Drive/Olukotan, plus "Olukotan Projects" from earlier web versions. */
async function projectRoots(): Promise<DriveFile[]> {
  const main = await ensureRoot(false);
  const legacy = await list(`trashed=false and mimeType='${FOLDER}' and appProperties has { key='olukotanRoot' and value='true' }`);
  return [...(main ? [main] : []), ...legacy.filter((folder) => folder.id !== main?.id)];
}

/** Drive folder of each project seen, by project id (folders made on the PC carry no Drive tags). */
const projectFolders = new Map<string, string>();
/** What each project's files looked like when last read or written here, so an unchanged project isn't downloaded again on every save. */
const lastSeen = new Map<string, { sums: string; fingerprint: Fingerprint }>();
const sums = (files: DriveFile[]) => {
  const values = [MANIFEST, SCRIPT, DATA].map((name) => files.find((file) => file.name === name)?.md5Checksum);
  return values.every(Boolean) ? values.join(" ") : "";
};

/** Reads one project folder. Returns undefined when the folder isn't an Olukotan project. */
async function readFolder(folder: { id: string; name: string }): Promise<RemoteProject | undefined> {
  const files = await inFolder(folder.id);
  const named = (name: string) => files.filter((file) => file.name === name);
  if (!named(MANIFEST).length) return undefined;
  let manifest: UploadedManifest;
  try { manifest = JSON.parse(await download(named(MANIFEST)[0].id)) as UploadedManifest; }
  catch (reason) {
    if (!(reason instanceof SyntaxError)) throw reason;
    return { projectId: "", title: folder.name, folderId: folder.id, files, extraCopies: [], state: "unreadable" };
  }
  if (manifest.application !== "Olukotan" || !manifest.projectId) return undefined;
  const { contentFingerprint, ...details } = manifest;
  const found: RemoteProject = { projectId: manifest.projectId, title: manifest.title, folderId: folder.id, files, state: "complete",
    extraCopies: files.filter((file) => /^(?:screenplay|screenplay-data).*[([].*\.(?:fountain|json)$/iu.test(file.name)).map((file) => file.name) };
  if ([MANIFEST, SCRIPT, DATA].some((name) => named(name).length > 1)) return { ...found, state: "duplicate" };
  if (manifest.schemaVersion !== 1) return { ...found, state: "unreadable" };
  const script = named(SCRIPT)[0], data = named(DATA)[0];
  if (!script) return { ...found, state: "incomplete" };
  const [screenplay, dataText] = await Promise.all([download(script.id), data ? download(data.id) : undefined]);
  let projectData;
  try { projectData = migrateProjectData(dataText === undefined ? undefined : JSON.parse(dataText)); }
  catch { return { ...found, state: "unreadable" }; }
  found.fingerprint = await fingerprintOf(screenplay, projectData);
  found.payload = { manifest: { ...details, storageMode: "google-drive" }, screenplay, projectData, readOnly: false,
    projectPath: `browser://${manifest.projectId}/${projectFolderName(manifest.title)}`, modifiedAt: Date.now() };
  // The manifest goes up last and says what belongs beside it. If it doesn't match, a save is still arriving.
  if (contentFingerprint && (contentFingerprint.script !== found.fingerprint.script || contentFingerprint.data !== found.fingerprint.data)) {
    const newest = Math.max(...[script, data].map((file) => Date.parse(file?.modifiedTime ?? "") || Date.now()));
    if (Date.now() - newest < SETTLED_MS) found.state = "incomplete";
  }
  if (found.state === "complete" && sums(files)) lastSeen.set(found.projectId, { sums: sums(files), fingerprint: found.fingerprint });
  return found;
}

/** Writes one file: a new one arrives whole, in a single request, so a cut-off upload never leaves an empty file behind. */
async function put(folderId: string, files: DriveFile[], name: string, mimeType: string, content: string): Promise<DriveFile> {
  const existing = files.find((file) => file.name === name), type = `${mimeType}; charset=UTF-8`, fields = "fields=id,name,mimeType,modifiedTime,md5Checksum";
  if (existing) return { ...existing, ...await json<DriveFile>(`${UPLOAD}/files/${existing.id}?uploadType=media&${fields}`, { method: "PATCH", headers: { "Content-Type": type }, body: content }) };
  const edge = `olukotan-${crypto.randomUUID()}`;
  const body = `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType, parents: [folderId] })}\r\n--${edge}\r\nContent-Type: ${type}\r\n\r\n${content}\r\n--${edge}--`;
  return { ...await json<DriveFile>(`${UPLOAD}/files?uploadType=multipart&${fields}`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body }), name };
}

export const googleDrive = {
  get connected() { return Boolean(accessToken); },
  async connect(clientId: string) { await authorise(clientId); },
  disconnect() { const token = accessToken; accessToken = ""; if (token && window.google?.accounts.oauth2) window.google.accounts.oauth2.revoke(token, () => undefined); },

  /** Every Olukotan project in Drive. Two folders holding the same project are both marked, never guessed between. */
  async readAll(): Promise<RemoteProject[]> {
    const folders = (await Promise.all((await projectRoots()).map((root) => list(`trashed=false and '${root.id}' in parents and mimeType='${FOLDER}'`)))).flat();
    const found: RemoteProject[] = [];
    for (const folder of folders) { const project = await readFolder(folder); if (project) found.push(project); }
    projectFolders.clear();
    for (const project of found) {
      if (!project.projectId) continue;
      if (found.some((other) => other !== project && other.projectId === project.projectId)) project.state = "duplicate";
      projectFolders.set(project.projectId, project.folderId);
    }
    return found;
  },

  /** One project as it is in Drive now. Without a payload when nothing changed since it was last read or written here. */
  async readOne(projectId: string): Promise<RemoteProject | undefined> {
    const folderId = projectFolders.get(projectId);
    if (!folderId) return (await this.readAll()).find((project) => project.projectId === projectId);
    const files = await inFolder(folderId), seen = lastSeen.get(projectId);
    if (seen && sums(files) === seen.sums) return { projectId, title: "", folderId, files, state: "complete", fingerprint: seen.fingerprint, extraCopies: [] };
    const found = await readFolder({ id: folderId, name: "" });
    if (!found) { projectFolders.delete(projectId); return undefined; } // moved or deleted
    return found;
  },

  /**
   * Uploads a project into its folder: planning, script, then the manifest that vouches for them. The caller has just
   * compared both sides (see lib/drive-sync.ts); this only writes.
   */
  async write(project: ProjectPayload, fingerprint: Fingerprint, remote?: RemoteProject): Promise<void> {
    const { projectId, title } = project.manifest;
    let folderId = remote?.folderId, files = remote?.files ?? [];
    if (!folderId) {
      // An earlier first upload may have been cut off before its manifest: carry on in that folder instead of making a second one.
      const started = (await list(`trashed=false and mimeType='${FOLDER}' and appProperties has { key='olukotanProjectId' and value='${quote(projectId)}' }`))[0];
      folderId = started?.id ?? (await createFolder(projectFolderName(title), (await ensureRoot(true))!.id, { olukotanProjectId: projectId })).id;
      files = started ? await inFolder(folderId) : [];
    }
    lastSeen.delete(projectId);
    const written: DriveFile[] = [];
    const keep = (name: string) => files.find((file) => file.name === name);
    written.push(remote?.fingerprint?.data === fingerprint.data && keep(DATA) || await put(folderId, files, DATA, "application/json", JSON.stringify(migrateProjectData(project.projectData), null, 2)));
    written.push(remote?.fingerprint?.script === fingerprint.script && keep(SCRIPT) || await put(folderId, files, SCRIPT, "text/plain", project.screenplay));
    const manifest: UploadedManifest = { ...project.manifest, updatedAt: new Date().toISOString(), storageMode: "google-drive", contentFingerprint: fingerprint };
    written.push(await put(folderId, files, MANIFEST, "application/json", JSON.stringify(manifest, null, 2)));
    projectFolders.set(projectId, folderId);
    if (sums(written)) lastSeen.set(projectId, { sums: sums(written), fingerprint });
  },
};
