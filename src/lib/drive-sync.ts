import type { RemoteProject } from "../google-drive";
import type { ProjectPayload } from "../types";
import { decideSync, fingerprintOf, type Fingerprint, type RemoteState, type SyncMemory } from "./sync-decision";

/**
 * Google Drive sync, carried out. lib/sync-decision.ts holds the rules; this reads both sides, applies them and reports
 * in plain words. One sync runs at a time. Nothing here ever changes a project that is open for writing.
 */
export interface DriveSide {
  readAll(): Promise<RemoteProject[]>;
  readOne(projectId: string): Promise<RemoteProject | undefined>;
  write(project: ProjectPayload, fingerprint: Fingerprint, remote?: RemoteProject): Promise<void>;
}
export interface DeviceSide {
  ids(): Promise<string[]>;
  /** The saved project, or undefined. unsaved: work from a crash is waiting to be restored. */
  read(id: string): Promise<{ payload: ProjectPayload; memory: SyncMemory; unsaved: boolean } | undefined>;
  remember(id: string, change: (memory: SyncMemory) => SyncMemory): Promise<void>;
  /** Puts Drive's version in place, if the saved project is still the one that was compared. False when it changed meanwhile. */
  replace(remote: ProjectPayload, memory: SyncMemory, comparedAt?: number): Promise<boolean>;
  /** The same, but this device's version stays as a project of its own, all in one step. */
  keepBoth(remote: ProjectPayload, memory: SyncMemory, comparedAt: number): Promise<string | undefined>;
  /** Runs work while no other tab or screen can open the project. False when one already has it open. */
  exclusively(id: string, work: () => Promise<void>): Promise<boolean>;
}

let queue: Promise<unknown> = Promise.resolve();
const oneAtATime = <T>(work: () => Promise<T>): Promise<T> => { const run = queue.then(work, work); queue = run.catch(() => undefined); return run; };
const stateOf = (remote?: RemoteProject): RemoteState => !remote ? "missing" : remote.state === "incomplete" ? "incomplete" : "complete";
const troubled = (remote?: RemoteProject) => remote?.state === "unreadable" || remote?.state === "duplicate";

async function upload(device: DeviceSide, drive: DriveSide, payload: ProjectPayload, local: Fingerprint, remote?: RemoteProject) {
  const id = payload.manifest.projectId;
  await device.remember(id, (memory) => ({ ...memory, localOnly: undefined, attempts: [...(memory.attempts ?? []), local] }));
  await drive.write(payload, local, remote);
  await device.remember(id, () => ({ base: local }));
}

export interface SyncReport { uploaded: number; downloaded: number; /** Titles kept as two projects. */ kept: string[]; /** Things the writer should know, in full sentences. */ notes: string[] }

/** Home → Connect Drive / Sync now: brings every project on this device and in Drive together. */
export function syncEverything(device: DeviceSide, drive: DriveSide, askToUpload: (title: string) => boolean): Promise<SyncReport> {
  return oneAtATime(async () => {
    const report: SyncReport = { uploaded: 0, downloaded: 0, kept: [], notes: [] };
    const remotes = await drive.readAll();
    for (const remote of remotes) {
      if (remote.state === "unreadable") report.notes.push(`“${remote.title}” in Drive can't be read by this version of Olukotan. Nothing was changed.`);
      if (remote.extraCopies.length) report.notes.push(`Drive also holds ${remote.extraCopies.map((name) => `“${name}”`).join(" and ")} in “${remote.title}”. Google makes a second copy when two devices save at once, so check it for missing work.`);
    }
    for (const title of new Set(remotes.filter((remote) => remote.state === "duplicate").map((remote) => remote.title)))
      report.notes.push(`Drive holds “${title}” twice, so it was left alone. Move or rename one of the copies in Drive, then sync again.`);
    const ids = new Set([...remotes.filter((remote) => remote.projectId && !troubled(remote)).map((remote) => remote.projectId), ...await device.ids()]);
    for (const id of ids) {
      const remote = remotes.find((item) => item.projectId === id);
      if (troubled(remote)) continue;
      let title = remote?.title ?? "";
      const free = await device.exclusively(id, async () => {
        const saved = await device.read(id);
        title = saved?.payload.manifest.title ?? title;
        if (saved?.unsaved) { report.notes.push(`“${title}” has unsaved work waiting. Open it first, then sync again.`); return; }
        const local = saved && await fingerprintOf(saved.payload.screenplay, saved.payload.projectData);
        const action = decideSync({ local, remote: remote?.fingerprint, remoteState: stateOf(remote), memory: saved?.memory });
        const base = { base: remote?.fingerprint };
        if (action === "remember") await device.remember(id, () => base);
        if (action === "wait") report.notes.push(`“${title}” is still being saved to Drive by another device. Nothing was changed; sync again in a minute.`);
        if (action === "upload" || (action === "ask-again" && askToUpload(title))) {
          // Reading everything can take a while: look once more, right before writing.
          const latest = remote && await drive.readOne(id);
          if (remote && (latest?.fingerprint?.script !== remote.fingerprint?.script || latest?.fingerprint?.data !== remote.fingerprint?.data)) { report.notes.push(`“${title}” changed in Drive just now. Sync again to bring it together.`); return; }
          await upload(device, drive, saved!.payload, local!, latest); report.uploaded++;
        }
        else if (action === "ask-again") await device.remember(id, () => ({ localOnly: true }));
        if (action === "download" && await device.replace(remote!.payload!, base, saved?.payload.modifiedAt)) report.downloaded++;
        if (action === "keep-both") {
          const copy = await device.keepBoth(remote!.payload!, base, saved!.payload.modifiedAt);
          if (copy) report.kept.push(copy);
        }
      });
      if (!free) report.notes.push(`“${title || "A project"}” is open in another tab, so it was left alone. Close it there, then sync again.`);
    }
    return report;
  });
}

export function reportText(report: SyncReport): string {
  const parts = [report.downloaded && `${report.downloaded} brought from Drive`, report.uploaded && `${report.uploaded} sent to Drive`].filter(Boolean).join(", ");
  const kept = report.kept.map((title) => `A project changed in two places, so both versions are kept: Drive's, and yours as “${title}”.`);
  return [parts ? `${parts}.` : !kept.length && !report.notes.length ? "Everything is up to date." : "", ...kept, ...report.notes].filter(Boolean).join(" ");
}

export type SaveSync = "synced" | "changed-elsewhere" | "not-in-drive" | "waiting" | "trouble";

/**
 * After a save while the project is open: sends that saved version to Drive, but only when Drive still holds what this
 * device last synced. The open project itself is never touched; anything else waits for Sync now on the home screen.
 */
export function syncAfterSave(device: DeviceSide, drive: DriveSide, id: string): Promise<SaveSync> {
  return oneAtATime(async () => {
    const saved = await device.read(id);
    if (!saved) return "trouble";
    const local = await fingerprintOf(saved.payload.screenplay, saved.payload.projectData), remote = await drive.readOne(id);
    if (troubled(remote)) return "trouble";
    const action = decideSync({ local, remote: remote?.fingerprint, remoteState: stateOf(remote), memory: saved.memory });
    if (action === "upload") await upload(device, drive, saved.payload, local, remote);
    if (action === "remember") await device.remember(id, () => ({ base: remote!.fingerprint }));
    if (action === "wait") return "waiting";
    if (action === "ask-again" || (action === "none" && saved.memory.localOnly)) return "not-in-drive";
    return action === "download" || action === "keep-both" ? "changed-elsewhere" : "synced";
  });
}
