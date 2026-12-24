import { migrateProjectData, type ProjectData } from "../types";

/**
 * Google Drive sync, the rules. Each device remembers a fingerprint of what it last synced. Comparing that with what is
 * here now and what is in Drive now says which side changed. Dates and clocks never decide.
 */

/** The script and the planning are fingerprinted apart, so a half-finished upload can be recognised. */
export interface Fingerprint { script: string; data: string }

/** What this device remembers about a project's last sync. */
export interface SyncMemory {
  base?: Fingerprint;
  /** Uploads this device started and hasn't seen finish. Drive may hold parts of them. */
  attempts?: Fingerprint[];
  /** The writer removed the project from Drive and chose to keep it on this device only. */
  localOnly?: boolean;
}

export type RemoteState = "missing" | "incomplete" | "complete";
export type SyncAction =
  | "none"        // both sides hold the same thing, and we know it
  | "remember"    // the same on both sides: note it as synced
  | "upload"      // only this device changed (or an upload of ours was cut off)
  | "download"    // only Drive changed
  | "keep-both"   // both changed, or there is no record of what they had in common
  | "ask-again"   // was in Drive, isn't now: never put back without asking
  | "wait";       // Drive holds a half-finished save from another device

const same = (a?: Fingerprint, b?: Fingerprint) => Boolean(a && b && a.script === b.script && a.data === b.data);

export function decideSync({ local, remote, remoteState, memory = {} }: { local?: Fingerprint; remote?: Fingerprint; remoteState: RemoteState; memory?: SyncMemory }): SyncAction {
  const { base, attempts = [], localOnly } = memory;
  if (remoteState === "incomplete" && !remote) return "wait";
  if (remoteState === "missing" || !remote) {
    if (!local || localOnly) return "none";
    return base ? "ask-again" : "upload";
  }
  // Every part in Drive is something this device put there or already had: nothing of anyone else's can be lost.
  const known = [base, ...attempts].filter((item): item is Fingerprint => Boolean(item));
  const ours = known.some((item) => item.script === remote.script) && known.some((item) => item.data === remote.data);
  if (remoteState === "incomplete") return local && ours && attempts.length ? "upload" : "wait";
  if (!local) return "download";
  if (same(local, remote)) return same(base, remote) && !attempts.length ? "none" : "remember";
  if (ours) return "upload";
  if (same(local, base)) return "download";
  return "keep-both";
}

/** JSON with keys in a fixed order and empty ones left out, so the same planning always reads the same. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item ?? null)).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function fingerprintOf(screenplay: string, data?: ProjectData): Promise<Fingerprint> {
  const [script, planning] = await Promise.all([hash(screenplay), hash(canonical(migrateProjectData(data)))]);
  return { script, data: planning };
}
