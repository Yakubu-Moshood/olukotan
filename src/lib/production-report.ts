import type { DayReport, SceneShootStatus, Schedule, Shot } from "../types";
import { formatShootDate, type Board } from "./schedule";
import { formatEighths } from "./scene-index";

/**
 * Daily production report: for each shoot day, which scenes were completed, part shot or not
 * shot, and how the shoot stands overall (pages shot against pages scheduled so far).
 */

export const STATUS_LABEL: Record<SceneShootStatus, string> = { complete: "Complete", part: "Part shot", "not-shot": "Not shot" };

export interface DayProgress {
  dayNumber: number; date: string; filed: boolean;
  planned: number; completed: number;
  scenes: { sceneId: string; number: string; heading: string; eighths: number; status?: SceneShootStatus; note?: string; shots: number; shotsDone: number }[];
  shots: number; shotsDone: number;
}
export interface ShootProgress {
  totalEighths: number; shotEighths: number; remainingEighths: number;
  /** Pages scheduled on the days reported so far, and how far ahead (+) or behind (−) the shoot is. */
  scheduledToDate: number; difference: number;
  daysFiled: number; daysScheduled: number;
  scenesTotal: number; scenesComplete: number;
  averagePerDay: number;
  /** Shoot days still needed at the average so far (undefined until a day is filed). */
  daysNeeded?: number;
}

/** The scenes completed anywhere in the schedule (a scene finished on a later day counts once). */
export function completedScenes(schedule?: Schedule): Set<string> {
  const done = new Set<string>();
  for (const day of schedule?.days ?? []) for (const [sceneId, status] of Object.entries(day.report?.scenes ?? {})) if (status === "complete") done.add(sceneId);
  return done;
}

export function dayProgress(board: Board, index: number, shots?: Shot[]): DayProgress | undefined {
  const day = board.days[index]; if (!day) return undefined;
  const report = day.day.report ?? {};
  // The day's scenes, plus any it reported that have since been carried to another day.
  const everywhere = new Map([...board.days.flatMap((item) => item.strips), ...board.unscheduled].map((strip) => [strip.sceneId, strip]));
  const carried = Object.keys(report.scenes ?? {}).filter((id) => !day.strips.some((strip) => strip.sceneId === id)).flatMap((id) => everywhere.get(id) ?? []);
  const scenes = [...day.strips, ...carried].map((strip) => {
    const own = (shots ?? []).filter((shot) => shot.sceneId === strip.sceneId);
    return { sceneId: strip.sceneId, number: String(strip.sheet.scene.number ?? strip.sheet.scene.ordinal), heading: strip.sheet.scene.heading, eighths: strip.sheet.scene.eighths,
      status: report.scenes?.[strip.sceneId], note: report.sceneNotes?.[strip.sceneId], shots: own.length, shotsDone: own.filter((shot) => shot.done).length };
  });
  return {
    dayNumber: day.number, date: formatShootDate(day.date), filed: Boolean(report.filed),
    planned: scenes.reduce((sum, scene) => sum + scene.eighths, 0), completed: scenes.filter((scene) => scene.status === "complete").reduce((sum, scene) => sum + scene.eighths, 0),
    scenes, shots: scenes.reduce((sum, scene) => sum + scene.shots, 0), shotsDone: scenes.reduce((sum, scene) => sum + scene.shotsDone, 0),
  };
}

export function shootProgress(board: Board, schedule?: Schedule): ShootProgress {
  const all = [...board.days.flatMap((day) => day.strips), ...board.unscheduled];
  const done = completedScenes(schedule);
  const totalEighths = all.reduce((sum, strip) => sum + strip.sheet.scene.eighths, 0);
  const shotEighths = all.filter((strip) => done.has(strip.sceneId)).reduce((sum, strip) => sum + strip.sheet.scene.eighths, 0);
  const filed = board.days.filter((day) => day.day.report?.filed);
  // Every scene that was on a filed day (counted once, even if it was carried to a later day).
  const eighthsOf = new Map(all.map((strip) => [strip.sceneId, strip.sheet.scene.eighths]));
  const planned = new Set(filed.flatMap((day) => [...day.strips.map((strip) => strip.sceneId), ...Object.keys(day.day.report?.scenes ?? {})]));
  const scheduledToDate = [...planned].reduce((sum, id) => sum + (eighthsOf.get(id) ?? 0), 0);
  const averagePerDay = filed.length ? shotEighths / filed.length : 0;
  const remainingEighths = totalEighths - shotEighths;
  return {
    totalEighths, shotEighths, remainingEighths, scheduledToDate, difference: shotEighths - scheduledToDate,
    daysFiled: filed.length, daysScheduled: board.days.length, scenesTotal: all.length, scenesComplete: all.filter((strip) => done.has(strip.sceneId)).length,
    averagePerDay, daysNeeded: filed.length && averagePerDay > 0 ? Math.ceil(remainingEighths / averagePerDay) : undefined,
  };
}

export function withReport(schedule: Schedule, dayId: string, patch: Partial<DayReport>): Schedule {
  return { ...schedule, days: schedule.days.map((day) => day.id === dayId ? { ...day, report: { ...day.report, ...patch } } : day) };
}
export function withSceneStatus(schedule: Schedule, dayId: string, sceneId: string, status: SceneShootStatus | undefined): Schedule {
  const day = schedule.days.find((item) => item.id === dayId);
  const scenes = { ...day?.report?.scenes }; if (status) scenes[sceneId] = status; else delete scenes[sceneId];
  return withReport(schedule, dayId, { scenes });
}
export function withSceneNote(schedule: Schedule, dayId: string, sceneId: string, note: string): Schedule {
  const day = schedule.days.find((item) => item.id === dayId);
  const sceneNotes = { ...day?.report?.sceneNotes }; if (note) sceneNotes[sceneId] = note; else delete sceneNotes[sceneId];
  return withReport(schedule, dayId, { sceneNotes });
}

/**
 * Carries the day's part-shot and not-shot scenes forward: to the start of the next shoot day
 * (a new day is added when this is the last), or back to unscheduled. Part-shot scenes also
 * stay listed on this day's report, which keeps its record of what happened.
 */
export function moveUnfinished(schedule: Schedule, dayId: string, to: "next" | "unscheduled"): { schedule: Schedule; moved: number } {
  const index = schedule.days.findIndex((day) => day.id === dayId); if (index < 0) return { schedule, moved: 0 };
  const day = schedule.days[index];
  const done = completedScenes(schedule);
  const unfinished = day.sceneIds.filter((id) => !done.has(id));
  if (!unfinished.length) return { schedule, moved: 0 };
  let days = schedule.days.map((item) => item.id === dayId ? { ...item, sceneIds: item.sceneIds.filter((id) => !unfinished.includes(id)) } : item);
  if (to === "next") {
    if (!days[index + 1]) days = [...days, { id: `day-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, sceneIds: [] }];
    days = days.map((item, i) => i === index + 1 ? { ...item, sceneIds: [...unfinished, ...item.sceneIds.filter((id) => !unfinished.includes(id))] } : item);
  }
  // The day's report keeps the statuses it recorded, even for scenes that have moved on.
  return { schedule: { ...schedule, days }, moved: unfinished.length };
}

const pages = (eighths: number) => formatEighths(eighths) || "0";
export const differenceText = (eighths: number) => eighths === 0 ? "on schedule" : `${pages(Math.abs(eighths))} pages ${eighths > 0 ? "ahead" : "behind"}`;

/** The report as a WhatsApp message. */
export function reportText(title: string, day: DayProgress, report: DayReport, progress: ShootProgress, totalDays: number): string {
  const lines = [`*${title.toLocaleUpperCase("en-GB")} — PRODUCTION REPORT*`, `*Day ${day.dayNumber} of ${totalDays}*${day.date ? ` · ${day.date}` : ""}`, ""];
  const times = [["Crew call", report.crewCall], ["First shot", report.firstShot], ["Lunch", report.lunch], ["Wrap", report.wrap]].filter(([, value]) => value?.trim());
  for (const [label, value] of times) lines.push(`${label}: ${value!.trim()}`);
  if (times.length) lines.push("");
  lines.push("*SCENES*");
  for (const scene of day.scenes) lines.push(`• Sc ${scene.number} · ${scene.heading} · ${pages(scene.eighths)} pg — ${scene.status ? STATUS_LABEL[scene.status] : "Not reported"}${scene.shots ? ` (${scene.shotsDone}/${scene.shots} shots)` : ""}${scene.note ? ` — ${scene.note}` : ""}`);
  lines.push("", `Pages shot today: ${pages(day.completed)} of ${pages(day.planned)} scheduled`);
  lines.push(`Shoot to date: ${pages(progress.shotEighths)} of ${pages(progress.totalEighths)} pages (${progress.scenesComplete}/${progress.scenesTotal} scenes), ${differenceText(progress.difference)}`);
  if (progress.daysNeeded !== undefined) lines.push(`At this pace: about ${progress.daysNeeded} more shoot ${progress.daysNeeded === 1 ? "day" : "days"} (${progress.daysScheduled - progress.daysFiled} scheduled)`);
  if (report.notes?.trim()) lines.push("", "*NOTES*", report.notes.trim());
  return lines.join("\n");
}
