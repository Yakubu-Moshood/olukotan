import type { Shot } from "../types";
import type { SceneRow } from "./scene-index";

/** Shot lists and storyboards: shots belong to a scene and are labelled from its number (12A, 12B…). */

export const SHOT_SIZES = ["EWS", "WS", "FS", "MWS", "MS", "MCU", "CU", "ECU", "Insert", "Two-shot", "OTS", "POV"];
export const SHOT_ANGLES = ["Eye level", "High", "Low", "Overhead", "Dutch", "Ground level", "Shoulder"];
export const SHOT_MOVES = ["Static", "Pan", "Tilt", "Push in", "Pull out", "Tracking", "Handheld", "Gimbal", "Jib / crane", "Drone", "Zoom"];
export const LENSES = ["18mm", "24mm", "28mm", "35mm", "50mm", "85mm", "100mm", "135mm"];

const newShotId = () => `shot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** A, B … Z, AA, AB … */
export function shotLetter(index: number): string {
  let n = index + 1, out = "";
  while (n > 0) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26); }
  return out;
}

export const shotsFor = (shots: Shot[] | undefined, sceneId: string) => (shots ?? []).filter((shot) => shot.sceneId === sceneId);
export const shotLabel = (scene: Pick<SceneRow, "number" | "ordinal">, index: number) => `${scene.number ?? scene.ordinal}${shotLetter(index)}`;

export function addShot(shots: Shot[] | undefined, sceneId: string, after?: string, patch: Partial<Shot> = {}): { shots: Shot[]; shot: Shot } {
  const list = shots ?? [];
  const shot: Shot = { id: newShotId(), sceneId, ...patch };
  const at = after ? list.findIndex((item) => item.id === after) : -1;
  if (at >= 0) return { shots: [...list.slice(0, at + 1), shot, ...list.slice(at + 1)], shot };
  // At the end of the scene's shots (the list keeps scenes' shots together in insertion order).
  const last = list.map((item) => item.sceneId).lastIndexOf(sceneId);
  return { shots: last < 0 ? [...list, shot] : [...list.slice(0, last + 1), shot, ...list.slice(last + 1)], shot };
}

export const updateShot = (shots: Shot[] | undefined, id: string, patch: Partial<Shot>) => (shots ?? []).map((shot) => shot.id === id ? { ...shot, ...patch } : shot);
export const removeShot = (shots: Shot[] | undefined, id: string) => (shots ?? []).filter((shot) => shot.id !== id);
export function duplicateShot(shots: Shot[] | undefined, id: string) {
  const source = (shots ?? []).find((shot) => shot.id === id); if (!source) return { shots: shots ?? [], shot: undefined };
  const { id: _id, done: _done, ...rest } = source;
  return addShot(shots, source.sceneId, id, rest);
}

/** Moves a shot one place earlier or later within its scene. */
export function moveShot(shots: Shot[] | undefined, id: string, delta: -1 | 1): Shot[] {
  const list = [...(shots ?? [])]; const from = list.findIndex((shot) => shot.id === id); if (from < 0) return list;
  let to = from + delta;
  while (to >= 0 && to < list.length && list[to].sceneId !== list[from].sceneId) to += delta;
  if (to < 0 || to >= list.length) return list;
  [list[from], list[to]] = [list[to], list[from]];
  return list;
}

/** Shots whose scene no longer exists (the scene was deleted from the script). */
export const orphanShots = (shots: Shot[] | undefined, rows: SceneRow[]) => { const ids = new Set(rows.map((row) => row.sceneId)); return (shots ?? []).filter((shot) => !ids.has(shot.sceneId)); };

const csvCell = (value: unknown) => { const text = String(value ?? ""); return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text; };

/** The shot list as a spreadsheet, in script order (or the order given, e.g. the shooting order). */
export function shotListCsv(rows: SceneRow[], shots: Shot[] | undefined): string {
  const out: unknown[][] = [["Shot", "Scene", "Heading", "Size", "Angle", "Movement", "Lens", "Equipment", "Description", "Cast", "Notes", "Storyboard", "Done"]];
  for (const row of rows) shotsFor(shots, row.sceneId).forEach((shot, index) => out.push([shotLabel(row, index), row.number ?? row.ordinal, row.heading, shot.size, shot.angle, shot.movement, shot.lens, shot.equipment, shot.description, shot.cast, shot.notes, shot.image ? "Yes" : "", shot.done ? "Yes" : ""]));
  return out.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** Approximate stored size of the storyboard frames, in kilobytes. */
export const storyboardKb = (shots: Shot[] | undefined) => Math.round((shots ?? []).reduce((sum, shot) => sum + (shot.image?.length ?? 0), 0) * 0.75 / 1024);

/**
 * Storyboard frames are kept small (640 px wide JPEG, ~30–60 KB) because they are saved inside the
 * project and synced with it. Returns a data URL.
 */
export async function frameFromImage(source: CanvasImageSource & { width: number; height: number }, maxWidth = 640): Promise<string> {
  const ratio = 16 / 9, width = Math.min(maxWidth, source.width), height = Math.round(width / ratio);
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d")!; context.fillStyle = "#fff"; context.fillRect(0, 0, width, height);
  // Cover the 16:9 frame, cropping the middle of the picture.
  const scale = Math.max(width / source.width, height / source.height);
  const w = source.width * scale, h = source.height * scale;
  context.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return canvas.toDataURL("image/jpeg", 0.72);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error("That picture couldn't be opened.")); image.src = src; });
}
