import { parseTitlePage, serializeTitlePage } from "./pagination";
import { migrateProjectData, type ProjectData, type ProjectDraft } from "../types";

/**
 * Named drafts: the writer's own milestones ("Second Draft", "Producer's Notes"), kept inside the project so they travel
 * to Drive and backups. A draft is the whole project. Restoring always saves the current work as a draft first.
 */
export const DRAFT_NAMES = ["First Draft", "Second Draft", "Third Draft", "Producer's Notes", "Polish", "Shooting Script"];

const uid = () => `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Project data as JSON for a draft: without other drafts, production snapshots or pictures (kept small). */
export function snapshotData(data: ProjectData): string {
  return JSON.stringify(data, (key, value) => {
    if (key === "drafts" || key === "productionSnapshots" || key === "currentDraftId") return undefined;
    if (typeof value === "string" && value.startsWith("data:image/")) return undefined;
    return value;
  });
}

export function makeDraft(input: { name: string; note?: string; screenplay: string; data: ProjectData; pages: number; words: number }, now = new Date().toISOString()): ProjectDraft {
  return { id: uid(), name: input.name.trim() || "Draft", note: (input.note ?? "").trim(), createdAt: now, screenplay: input.screenplay, data: snapshotData(input.data), pages: input.pages, words: input.words };
}

/** A name not already used ("Second Draft" → "Second Draft (2)"). */
export function uniqueName(name: string, drafts: ProjectDraft[]): string {
  const base = name.trim() || "Draft"; let candidate = base; let n = 2;
  while (drafts.some((draft) => draft.name.toLowerCase() === candidate.toLowerCase())) candidate = `${base} (${n++})`;
  return candidate;
}

export function nextDraftName(drafts: ProjectDraft[]): string {
  const ordinals = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
  return `${ordinals[drafts.length] ?? `Draft ${drafts.length + 1}:`} Draft`.replace(": Draft", "");
}

export function formatDraftDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

/** Title page "Draft date" becomes the draft name and date on one line (e.g. "Second Draft, 18 December 2026"). */
export function stampTitlePage(preamble: string, name: string, iso: string): string {
  const fields = parseTitlePage(preamble);
  return serializeTitlePage({ ...fields, draftDate: `${name}, ${formatDraftDate(iso)}` }, preamble);
}

/** The draft's project data, read back safely. */
export function draftData(draft: ProjectDraft): ProjectData {
  return migrateProjectData(JSON.parse(draft.data));
}

/**
 * What restoring gives back. "script" swaps only the script; "all" brings back every stage too. Either way the drafts
 * list (including the safety draft) and the current pictures and production snapshots are kept.
 */
export function restoreDraft(draft: ProjectDraft, current: ProjectData, mode: "all" | "script"): { screenplay: string; data: ProjectData } {
  if (mode === "script") return { screenplay: draft.screenplay, data: { ...current, currentDraftId: draft.id } };
  const restored = draftData(draft);
  const pictures = new Map((current.profolio?.characters ?? []).map((item) => [item.id, item.picture]));
  const frames = new Map((current.shots ?? []).map((shot) => [shot.id, shot.image]));
  return {
    screenplay: draft.screenplay,
    data: {
      ...restored,
      drafts: current.drafts, currentDraftId: draft.id, draftOnTitlePage: current.draftOnTitlePage,
      productionSnapshots: current.productionSnapshots,
      ...(restored.profolio ? { profolio: { ...restored.profolio, characters: restored.profolio.characters.map((item) => pictures.get(item.id) ? { ...item, picture: pictures.get(item.id) } : item) } } : {}),
      ...(restored.pitch ? { pitch: { ...restored.pitch, images: current.pitch?.images ?? [] } } : {}),
      ...(restored.shots ? { shots: restored.shots.map((shot) => frames.get(shot.id) ? { ...shot, image: frames.get(shot.id) } : shot) } : {}),
    },
  };
}

export function draftSizeKb(draft: ProjectDraft): number { return Math.round((draft.screenplay.length + draft.data.length) / 1024); }
