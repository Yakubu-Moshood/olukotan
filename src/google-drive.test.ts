// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { migrateProjectData, type ProjectManifest } from "./types";

/** A tiny in-memory Google Drive: enough of files.list / get / create / media upload for the sync code. */
interface FakeFile { id: string; name: string; mimeType: string; parents: string[]; content?: string; appProperties?: Record<string, string>; trashed?: boolean }
let files: FakeFile[]; let nextId: number; let requestedScope = "";

function matches(file: FakeFile, q: string): boolean {
  if (/trashed=false/u.test(q) && file.trashed) return false;
  const parent = q.match(/'([^']+)' in parents/u)?.[1]; if (parent && !file.parents.includes(parent)) return false;
  const mime = q.match(/mimeType='([^']+)'/u)?.[1]; if (mime && file.mimeType !== mime) return false;
  const name = q.match(/name='((?:[^'\\]|\\.)*)'/u)?.[1]; if (name !== undefined && file.name !== name.replace(/\\(.)/gu, "$1")) return false;
  const prop = q.match(/appProperties has \{ key='([^']+)' and value='([^']+)' \}/u); if (prop && file.appProperties?.[prop[1]] !== prop[2]) return false;
  return true;
}

function fakeFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input); const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  if (url.pathname.endsWith("/files") && (init.method ?? "GET") === "GET") return json({ files: files.filter((file) => matches(file, url.searchParams.get("q") ?? "")) });
  if (url.pathname.endsWith("/files") && init.method === "POST") {
    const body = JSON.parse(String(init.body)); const file: FakeFile = { id: `f${nextId++}`, name: body.name, mimeType: body.mimeType, parents: body.parents, appProperties: body.appProperties };
    files.push(file); return json(file);
  }
  const id = url.pathname.split("/").pop()!; const file = files.find((item) => item.id === id)!;
  if (init.method === "PATCH") { file.content = String(init.body); return json({ id }); }
  return Promise.resolve(new Response(file.content ?? "", { status: 200 }));
}

const manifest = (updatedAt: string): ProjectManifest => ({ application: "Olukotan", schemaVersion: 1, projectId: "p-1", title: "Mortal Sin", projectType: "feature-film", author: "Yaks", createdAt: "2026-11-01T00:00:00Z", updatedAt, storageMode: "local", exportHistory: [] } as unknown as ProjectManifest);

beforeEach(() => {
  vi.resetModules(); nextId = 100; requestedScope = "";
  // My Drive/Olukotan/Mortal Sin — written by the desktop app through Google Drive for desktop (no Drive tags).
  files = [
    { id: "root-olukotan", name: "Olukotan", mimeType: "application/vnd.google-apps.folder", parents: ["root"] },
    { id: "proj", name: "Mortal Sin", mimeType: "application/vnd.google-apps.folder", parents: ["root-olukotan"] },
    { id: "m", name: "olukotan-project.json", mimeType: "application/json", parents: ["proj"], content: JSON.stringify(manifest("2026-11-28T10:00:00Z")) },
    { id: "s", name: "screenplay.fountain", mimeType: "text/plain", parents: ["proj"], content: "INT. ROOM - DAY\n\nWritten on the PC." },
    { id: "d", name: "screenplay-data.json", mimeType: "application/json", parents: ["proj"], content: JSON.stringify(migrateProjectData()) },
  ];
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  window.google = { accounts: { oauth2: {
    initTokenClient: (config) => { requestedScope = config.scope; return { requestAccessToken: () => config.callback({ access_token: "token" }) }; },
    revoke: (_token, done) => done(),
  } } };
});

describe("Google Drive sync shares My Drive/Olukotan with the desktop app", () => {
  it("asks for full Drive access and finds projects the desktop app saved", async () => {
    const { googleDrive } = await import("./google-drive");
    const projects = await googleDrive.pull("client-id");
    expect(requestedScope).toBe("https://www.googleapis.com/auth/drive");
    expect(projects.map((project) => [project.manifest.title, project.screenplay])).toEqual([["Mortal Sin", "INT. ROOM - DAY\n\nWritten on the PC."]]);
  });

  it("saves phone edits back into the same files, so the PC sees them", async () => {
    const { googleDrive } = await import("./google-drive");
    const [project] = await googleDrive.pull("client-id");
    await googleDrive.push("client-id", project, "INT. ROOM - DAY\n\nEdited on the phone.");
    expect(files.find((file) => file.id === "s")!.content).toBe("INT. ROOM - DAY\n\nEdited on the phone.");
    expect(files.filter((file) => file.name === "screenplay.fountain")).toHaveLength(1); // no duplicate project or file
    expect(JSON.parse(files.find((file) => file.id === "m")!.content!).projectId).toBe("p-1");
  });

  it("refuses to overwrite a newer save from the PC", async () => {
    const { googleDrive } = await import("./google-drive");
    const [project] = await googleDrive.pull("client-id");
    files.find((file) => file.id === "m")!.content = JSON.stringify(manifest("2026-11-28T12:00:00Z")); // saved again on the PC
    await expect(googleDrive.push("client-id", project, "phone text")).rejects.toThrow(/newer version/u);
    expect(files.find((file) => file.id === "s")!.content).toBe("INT. ROOM - DAY\n\nWritten on the PC.");
  });

  it("creates My Drive/Olukotan for a project first made on the phone", async () => {
    files = [];
    const { googleDrive } = await import("./google-drive");
    const project = { manifest: { ...manifest("2026-11-28T10:00:00Z"), projectId: "p-2", title: "Abike" }, screenplay: "", projectData: migrateProjectData(), projectPath: "browser://p-2/Abike", readOnly: false, modifiedAt: 0 };
    await googleDrive.push("client-id", project, "EXT. ROAD - NIGHT");
    const root = files.find((file) => file.name === "Olukotan" && file.parents.includes("root"));
    expect(root).toBeDefined();
    const folder = files.find((file) => file.parents.includes(root!.id))!;
    expect(files.find((file) => file.parents.includes(folder.id) && file.name === "screenplay.fountain")?.content).toBe("EXT. ROAD - NIGHT");
  });
});
