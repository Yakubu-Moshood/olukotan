// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceSide } from "./lib/drive-sync";
import type { SyncMemory } from "./lib/sync-decision";
import { migrateProjectData, type ProjectData, type ProjectManifest, type ProjectPayload } from "./types";

/** A small in-memory Google Drive: files.list / get / create / upload, with checksums, and faults to order. */
interface FakeFile { id: string; name: string; mimeType: string; parents: string[]; content?: string; appProperties?: Record<string, string>; modifiedTime?: string }
let files: FakeFile[], nextId: number, requestedScope: string, writes: string[], fail: ((name: string) => number | undefined) | undefined, onWrite: ((name: string) => void) | undefined;
const checksum = (text: string) => { let sum = 7; for (const char of text) sum = (sum * 31 + char.codePointAt(0)!) | 0; return `${sum}`; };
const shown = (file: FakeFile) => ({ id: file.id, name: file.name, mimeType: file.mimeType, modifiedTime: file.modifiedTime, ...(file.content === undefined ? {} : { md5Checksum: checksum(file.content) }) });

function matches(file: FakeFile, q: string): boolean {
  const parent = q.match(/'([^']+)' in parents/u)?.[1]; if (parent && !file.parents.includes(parent)) return false;
  const mime = q.match(/mimeType='([^']+)'/u)?.[1]; if (mime && file.mimeType !== mime) return false;
  const name = q.match(/name='((?:[^'\\]|\\.)*)'/u)?.[1]; if (name !== undefined && file.name !== name.replace(/\\(.)/gu, "$1")) return false;
  const prop = q.match(/appProperties has \{ key='([^']+)' and value='([^']+)' \}/u); if (prop && file.appProperties?.[prop[1]] !== prop[2]) return false;
  return true;
}
async function fakeFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input), method = init.method ?? "GET", ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const write = (file: FakeFile, content: string) => {
    const status = fail?.(file.name); if (status) return new Response("{}", { status });
    file.content = content; file.modifiedTime = new Date().toISOString(); writes.push(file.name);
    if (!files.includes(file)) files.push(file);
    onWrite?.(file.name); return ok(shown(file));
  };
  if (method === "GET" && url.pathname.endsWith("/files")) return ok({ files: files.filter((file) => matches(file, url.searchParams.get("q") ?? "")).map(shown) });
  if (method === "POST" && url.pathname.includes("/upload/")) {
    const [, meta, content] = String(init.body).match(/\r\n\r\n(\{.*?\})\r\n--[^\r]+\r\n[^\r]+\r\n\r\n([\s\S]*)\r\n--[^\r]+--$/u)!;
    return write({ id: `f${nextId++}`, ...JSON.parse(meta) }, content);
  }
  if (method === "POST") { const file = { id: `f${nextId++}`, ...JSON.parse(String(init.body)) } as FakeFile; files.push(file); return ok(shown(file)); }
  const file = files.find((item) => item.id === url.pathname.split("/").pop())!;
  return method === "PATCH" ? write(file, String(init.body)) : new Response(file.content ?? "", { status: 200 });
}

/** A phone: its own memory of projects, the way web-store.ts keeps them. */
function phone(name = "phone") {
  const saved = new Map<string, { payload: ProjectPayload; memory: SyncMemory; unsaved: boolean }>(), open = new Set<string>(); let clock = 1;
  const side: DeviceSide = {
    ids: async () => [...saved.keys()], read: async (id) => structuredClone(saved.get(id)),
    remember: async (id, change) => { const item = saved.get(id); if (item) item.memory = change(item.memory); },
    replace: async (payload, memory, at) => { const id = payload.manifest.projectId; if (saved.get(id)?.payload.modifiedAt !== at) return false; saved.set(id, { payload, memory, unsaved: false }); return true; },
    keepBoth: async (payload, memory, at) => {
      const id = payload.manifest.projectId, mine = saved.get(id)!; if (mine.payload.modifiedAt !== at) return undefined;
      const title = `${mine.payload.manifest.title} (${name})`, copy = crypto.randomUUID();
      saved.set(copy, { payload: { ...mine.payload, manifest: { ...mine.payload.manifest, projectId: copy, title } }, memory: {}, unsaved: false });
      saved.set(id, { payload, memory, unsaved: false }); return title;
    },
    exclusively: async (id, work) => { if (open.has(id)) return false; await work(); return true; },
  };
  const edit = (id: string, change: { script?: string; idea?: string }) => {
    const item = saved.get(id) ?? { payload: { manifest: { ...manifest, projectId: id, title: "Abike" }, screenplay: "", projectData: migrateProjectData(), projectPath: "", readOnly: false, modifiedAt: 0 }, memory: {}, unsaved: false };
    item.payload = { ...item.payload, modifiedAt: clock++, screenplay: change.script ?? item.payload.screenplay, projectData: change.idea === undefined ? item.payload.projectData : planning(change.idea) };
    saved.set(id, item);
  };
  const idea = (id: string) => saved.get(id)?.payload.projectData?.idea?.dump;
  return { side, saved, open, edit, idea, script: (id: string) => saved.get(id)?.payload.screenplay, titles: () => [...saved.values()].map((item) => item.payload.manifest.title).sort() };
}
const manifest = { application: "Olukotan", schemaVersion: 1, projectId: "p-1", title: "Mortal Sin", projectType: "feature-film", author: "Yaks", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-28T10:00:00Z", primaryDocument: "screenplay.fountain", storageMode: "local", exportHistory: [] } as unknown as ProjectManifest;
const planning = (dump: string): ProjectData => ({ ...migrateProjectData(), idea: { schemaVersion: 1, dump, synopsis: "", workingTitle: "", logline: "", genre: "", setting: "", themes: "", updatedAt: "2026-12-01T00:00:00Z" } as ProjectData["idea"] });
const inDrive = (name: string) => files.find((file) => file.name === name)!;
const driveIdea = () => (JSON.parse(inDrive("screenplay-data.json").content!) as ProjectData).idea?.dump;
/** The PC saves through Google Drive for desktop: plain files, and a manifest without this app's note. updatedAt can be any clock. */
function pc(change: { script?: string; idea?: string }, updatedAt = "2020-01-01T00:00:00Z") {
  if (change.script !== undefined) inDrive("screenplay.fountain").content = change.script;
  if (change.idea !== undefined) inDrive("screenplay-data.json").content = JSON.stringify(planning(change.idea));
  const { contentFingerprint: _note, ...rest } = JSON.parse(inDrive("olukotan-project.json").content!); inDrive("olukotan-project.json").content = JSON.stringify({ ...rest, updatedAt });
}
async function start() {
  const { googleDrive } = await import("./google-drive"), { reportText, syncAfterSave, syncEverything } = await import("./lib/drive-sync");
  await googleDrive.connect("client-id");
  let answer = true; const asked: string[] = [];
  return { googleDrive, asked, say: (value: boolean) => { answer = value; },
    sync: async (device: DeviceSide) => { const report = await syncEverything(device, googleDrive, (title) => { asked.push(title); return answer; }); return { ...report, text: reportText(report) }; },
    save: (device: DeviceSide, id: string) => syncAfterSave(device, googleDrive, id) };
}

beforeEach(() => {
  vi.resetModules(); nextId = 100; requestedScope = ""; writes = []; fail = undefined; onWrite = undefined;
  // My Drive/Olukotan/Mortal Sin — written by the desktop app through Google Drive for desktop (no Drive tags).
  files = [
    { id: "root-olukotan", name: "Olukotan", mimeType: "application/vnd.google-apps.folder", parents: ["root"] },
    { id: "proj", name: "Mortal Sin", mimeType: "application/vnd.google-apps.folder", parents: ["root-olukotan"] },
    { id: "m", name: "olukotan-project.json", mimeType: "application/json", parents: ["proj"], content: JSON.stringify(manifest) },
    { id: "s", name: "screenplay.fountain", mimeType: "text/plain", parents: ["proj"], content: "INT. ROOM - DAY\n\nWritten on the PC." },
    { id: "d", name: "screenplay-data.json", mimeType: "application/json", parents: ["proj"], content: JSON.stringify(planning("PC idea")) },
  ];
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  window.google = { accounts: { oauth2: {
    initTokenClient: (config) => { requestedScope = config.scope; return { requestAccessToken: () => config.callback({ access_token: "token" }) }; },
    revoke: (_token, done) => done(),
  } } };
});

describe("Google Drive sync shares My Drive/Olukotan with the desktop app", () => {
  it("asks for full Drive access and brings projects the PC saved", async () => {
    const app = await start(), me = phone();
    expect((await app.sync(me.side)).text).toBe("1 brought from Drive.");
    expect(requestedScope).toBe("https://www.googleapis.com/auth/drive");
    expect([me.script("p-1"), me.idea("p-1")]).toEqual(["INT. ROOM - DAY\n\nWritten on the PC.", "PC idea"]);
    expect((await app.sync(me.side)).text).toBe("Everything is up to date.");
    expect(writes).toEqual([]);
  });

  it("saves phone edits into the same files, sending only what changed, and the manifest last", async () => {
    const app = await start(), me = phone(); await app.sync(me.side);
    me.edit("p-1", { idea: "Phone idea" });
    expect(await app.save(me.side, "p-1")).toBe("synced");
    expect(writes).toEqual(["screenplay-data.json", "olukotan-project.json"]);
    expect(driveIdea()).toBe("Phone idea");
    expect(files.filter((file) => file.name === "screenplay.fountain")).toHaveLength(1);
  });

  it("sends projects that were only ever on this device", async () => {
    files = []; const app = await start(), me = phone(); me.edit("p-2", { script: "EXT. ROAD - NIGHT" });
    expect((await app.sync(me.side)).uploaded).toBe(1);
    const root = files.find((file) => file.name === "Olukotan" && file.parents.includes("root"))!, folder = files.find((file) => file.parents.includes(root.id))!;
    expect(files.find((file) => file.parents.includes(folder.id) && file.name === "screenplay.fountain")?.content).toBe("EXT. ROAD - NIGHT");
  });
});

describe("work is never lost", () => {
  it("keeps planning written while Drive was not connected, when the script is the same", async () => {
    const app = await start(), me = phone(); await app.sync(me.side);
    me.edit("p-1", { idea: "PC idea, and two hours more" });
    expect((await app.sync(me.side)).uploaded).toBe(1);
    expect([me.idea("p-1"), driveIdea()]).toEqual(["PC idea, and two hours more", "PC idea, and two hours more"]);
  });

  it.each(["2020-01-01T00:00:00Z", "2099-01-01T00:00:00Z"])("keeps both when phone and PC both wrote, whatever their clocks say (%s)", async (clock) => {
    const app = await start(), me = phone(); await app.sync(me.side);
    pc({ script: "PC scene" }, clock); me.edit("p-1", { script: "Phone scene" });
    expect(await app.save(me.side, "p-1")).toBe("changed-elsewhere"); expect(await app.save(me.side, "p-1")).toBe("changed-elsewhere");
    expect(inDrive("screenplay.fountain").content).toBe("PC scene"); expect(me.script("p-1")).toBe("Phone scene");
    expect((await app.sync(me.side)).kept).toEqual(["Mortal Sin (phone)"]);
    expect([...me.saved.values()].map((item) => item.payload.screenplay).sort()).toEqual(["PC scene", "Phone scene"]);
    await app.sync(me.side); // the kept copy goes to Drive as a project of its own
    expect(files.filter((file) => file.name === "screenplay.fountain").map((file) => file.content).sort()).toEqual(["PC scene", "Phone scene"]);
    expect((await app.sync(me.side)).text).toBe("Everything is up to date.");
  });

  it("takes Drive's version when only Drive changed", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); pc({ idea: "PC again" });
    expect((await app.sync(me.side)).downloaded).toBe(1); expect(me.idea("p-1")).toBe("PC again"); expect(me.titles()).toEqual(["Mortal Sin"]);
  });

  it("projects from before this version have no record: the same is remembered, different is kept twice", async () => {
    const app = await start(), same = phone(), other = phone("old phone");
    same.edit("p-1", { script: "INT. ROOM - DAY\n\nWritten on the PC.", idea: "PC idea" }); other.edit("p-1", { script: "Old phone script", idea: "PC idea" });
    expect((await app.sync(same.side)).text).toBe("Everything is up to date."); expect(writes).toEqual([]);
    expect((await app.sync(other.side)).kept).toHaveLength(1); expect(other.script("p-1")).toContain("Written on the PC.");
  });

  it.each(["screenplay-data.json", "screenplay.fountain", "olukotan-project.json"])("recovers when the upload is cut off at %s", async (at) => {
    const app = await start(), me = phone(), other = phone("tablet"); await app.sync(me.side); await app.save(me.side, "p-1"); await app.sync(other.side);
    me.edit("p-1", { script: "First", idea: "First" }); await app.save(me.side, "p-1"); await app.sync(other.side);
    me.edit("p-1", { script: "Second", idea: "Second" }); fail = (name) => name === at ? 503 : undefined;
    await expect(app.save(me.side, "p-1")).rejects.toThrow(/503/u);
    fail = undefined;
    const seen = await app.sync(other.side); // another device never takes a half-finished save
    expect([other.script("p-1"), other.idea("p-1")]).toEqual(["First", "First"]); expect(seen.kept).toEqual([]);
    if (at !== "screenplay-data.json") expect(seen.text).toMatch(/still being saved/u);
    me.edit("p-1", { script: "Third" }); // and the first device carries on, even after writing more
    expect((await app.sync(me.side)).kept).toEqual([]);
    expect([inDrive("screenplay.fountain").content, driveIdea()]).toEqual(["Third", "Second"]);
    await app.sync(other.side); expect([other.script("p-1"), other.idea("p-1")]).toEqual(["Third", "Second"]);
  });

  it("carries on in the same folder when a first upload is cut off", async () => {
    files = []; const app = await start(), me = phone(); me.edit("p-2", { script: "New" }); fail = (name) => name === "screenplay.fountain" ? 503 : undefined;
    await expect(app.sync(me.side)).rejects.toThrow(/503/u); fail = undefined; await app.sync(me.side);
    expect(files.filter((file) => file.name === "Abike")).toHaveLength(1); expect(files.filter((file) => file.name === "screenplay-data.json")).toHaveLength(1);
  });

  it("carries on when the app closed before it could note that an upload finished", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); me.edit("p-1", { script: "Sent" });
    const remember = me.side.remember; let calls = 0; me.side.remember = async (id, change) => { if (++calls === 1) await remember(id, change); };
    await app.save(me.side, "p-1"); me.side.remember = remember; me.edit("p-1", { script: "Sent, then more" });
    expect((await app.sync(me.side)).kept).toEqual([]); expect(inDrive("screenplay.fountain").content).toBe("Sent, then more");
  });

  it("signed out: says so, changes nothing, and picks up later", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); me.edit("p-1", { idea: "Offline" });
    const real = globalThis.fetch; vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
    await expect(app.save(me.side, "p-1")).rejects.toThrow(/sign-in has ended/u); expect(app.googleDrive.connected).toBe(false);
    vi.stubGlobal("fetch", real); await app.googleDrive.connect("client-id"); await app.sync(me.side);
    expect([me.idea("p-1"), driveIdea()]).toEqual(["Offline", "Offline"]);
  });

  it("words saved while an earlier save is still going up are sent next, not dropped", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); me.edit("p-1", { idea: "One" });
    onWrite = (name) => { if (name === "screenplay-data.json") { onWrite = undefined; me.edit("p-1", { idea: "One two" }); } };
    await app.save(me.side, "p-1"); expect(me.idea("p-1")).toBe("One two");
    expect(await app.save(me.side, "p-1")).toBe("synced"); expect(driveIdea()).toBe("One two");
  });

  it("looks again before writing during a long sync", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); me.edit("p-1", { script: "Phone scene" });
    const readAll = app.googleDrive.readAll.bind(app.googleDrive); app.googleDrive.readAll = async () => { const found = await readAll(); pc({ script: "PC scene" }); return found; };
    expect((await app.sync(me.side)).text).toMatch(/changed in Drive just now/u); expect(inDrive("screenplay.fountain").content).toBe("PC scene"); expect(me.script("p-1")).toBe("Phone scene");
  });

  it("asks before putting back a project that was deleted from Drive, and remembers the answer", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); const gone = files; files = files.filter((file) => file.id === "root-olukotan");
    app.say(false); await app.sync(me.side); await app.sync(me.side); expect(app.asked).toEqual(["Mortal Sin"]); expect(me.titles()).toEqual(["Mortal Sin"]); expect(writes).toEqual([]);
    files = gone; expect((await app.sync(me.side)).text).toBe("Everything is up to date.");
  });

  it("leaves a project alone when it is open in another tab, or has unsaved work waiting", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); pc({ script: "PC scene" });
    me.open.add("p-1"); expect((await app.sync(me.side)).text).toMatch(/open in another tab/u); me.open.clear();
    me.saved.get("p-1")!.unsaved = true; expect((await app.sync(me.side)).text).toMatch(/unsaved work waiting/u); expect(me.script("p-1")).toContain("Written on the PC.");
  });

  it("changes nothing when Drive holds damaged files, or the same project twice, and says so", async () => {
    const app = await start(), me = phone(); await app.sync(me.side); const good = inDrive("screenplay-data.json").content;
    inDrive("screenplay-data.json").content = '{"idea":'; me.edit("p-1", { idea: "Mine" }); expect((await app.sync(me.side)).text).toMatch(/can't be read/u); expect(await app.save(me.side, "p-1")).toBe("trouble"); inDrive("screenplay-data.json").content = good;
    files.push({ id: "proj2", name: "Mortal Sin copy", mimeType: "application/vnd.google-apps.folder", parents: ["root-olukotan"] }, ...["m", "s", "d"].map((id) => ({ ...files.find((file) => file.id === id)!, id: `${id}2`, parents: ["proj2"] })));
    expect((await app.sync(me.side)).text).toMatch(/twice/u); expect(me.idea("p-1")).toBe("Mine"); expect(writes).toEqual([]);
  });

  it("points out a second copy that Google Drive made", async () => {
    files.push({ id: "s2", name: "screenplay (1).fountain", mimeType: "text/plain", parents: ["proj"], content: "Other" });
    expect((await (await start()).sync(phone().side)).text).toMatch(/“screenplay \(1\)\.fountain”/u);
  });
});
