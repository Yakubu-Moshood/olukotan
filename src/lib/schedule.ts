import type { Schedule, ShootDay } from "../types";
import type { SceneBreakdown } from "./breakdown";
import { formatEighths } from "./scene-index";

/**
 * Stripboard and shooting schedule. The schedule only stores scene ids per shoot day; everything
 * on a strip (location, day/night, pages, cast) is read live from the script, so rewrites flow through.
 */

export const DEFAULT_EIGHTHS_PER_DAY = 5 * 8;
export const emptySchedule = (): Schedule => ({ days: [], eighthsPerDay: DEFAULT_EIGHTHS_PER_DAY });
const newDayId = () => `day-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export interface Strip {
  sheet: SceneBreakdown;
  sceneId: string;
  /** The set the crew moves to: the heading's location before any " - " sub-location. */
  set: string;
  night: boolean;
  ext: boolean;
  /** Cast numbers on this strip, smallest first. */
  cast: number[];
}

export interface BoardDay { day: ShootDay; number: number; date?: Date; strips: Strip[]; eighths: number; cast: number[] }
export interface Board { days: BoardDay[]; unscheduled: Strip[]; castList: { number: number; name: string; scenes: number }[] }

export const setOf = (location?: string) => (location ?? "").split(/\s+-\s+/u)[0].trim().toLocaleUpperCase("en-GB") || "—";

/** Cast numbers the way a 1st AD gives them: most scenes first, then order of appearance. */
export function castNumbers(sheets: SceneBreakdown[]) {
  const seen = new Map<string, { name: string; scenes: number; first: number }>();
  sheets.forEach((sheet, index) => {
    for (const entry of sheet.categories.find((category) => category.id === "cast")?.entries ?? []) {
      const key = entry.item.name.toLocaleUpperCase("en-GB");
      const row = seen.get(key) ?? { name: entry.item.name, scenes: 0, first: index };
      row.scenes++; seen.set(key, row);
    }
  });
  return [...seen.values()].sort((a, b) => b.scenes - a.scenes || a.first - b.first).map((row, index) => ({ number: index + 1, name: row.name, scenes: row.scenes }));
}

export function shootDates(schedule: Schedule, count: number): (Date | undefined)[] {
  if (!schedule.startDate || !/^\d{4}-\d{2}-\d{2}$/u.test(schedule.startDate)) return Array.from({ length: count }, () => undefined);
  const off = new Set(schedule.daysOff ?? []);
  if (off.size >= 7) off.clear();
  const [y, m, d] = schedule.startDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const out: Date[] = [];
  while (out.length < count) { if (!off.has(date.getUTCDay())) out.push(new Date(date)); date.setUTCDate(date.getUTCDate() + 1); }
  return out;
}

export function buildBoard(sheets: SceneBreakdown[], schedule: Schedule | undefined): Board {
  const castList = castNumbers(sheets);
  const numberOf = new Map(castList.map((row) => [row.name.toLocaleUpperCase("en-GB"), row.number]));
  const strips = new Map<string, Strip>();
  for (const sheet of sheets) {
    if (sheet.scene.omitted) continue;
    const cast = (sheet.categories.find((category) => category.id === "cast")?.entries ?? []).map((entry) => numberOf.get(entry.item.name.toLocaleUpperCase("en-GB"))!).filter(Boolean).sort((a, b) => a - b);
    strips.set(sheet.scene.sceneId, { sheet, sceneId: sheet.scene.sceneId, set: setOf(sheet.scene.location), night: sheet.dayNight === "Night" || Boolean(sheet.storyDay?.night), ext: Boolean(sheet.scene.intExt?.startsWith("EXT")), cast });
  }
  const placed = new Set<string>();
  const list = schedule?.days ?? [];
  const dates = shootDates(schedule ?? emptySchedule(), list.length);
  const days = list.map((day, index) => {
    const dayStrips = day.sceneIds.flatMap((id) => { const strip = strips.get(id); if (!strip || placed.has(id)) return []; placed.add(id); return [strip]; });
    return { day, number: index + 1, date: dates[index], strips: dayStrips, eighths: dayStrips.reduce((sum, strip) => sum + strip.sheet.scene.eighths, 0), cast: [...new Set(dayStrips.flatMap((strip) => strip.cast))].sort((a, b) => a - b) };
  });
  return { days, unscheduled: [...strips.values()].filter((strip) => !placed.has(strip.sceneId)), castList };
}

const base = (schedule?: Schedule): Schedule => schedule ?? emptySchedule();

export function addShootDay(schedule?: Schedule): Schedule { const current = base(schedule); return { ...current, days: [...current.days, { id: newDayId(), sceneIds: [] }] }; }

/** Removes a shoot day; its scenes go back to the unscheduled strips. */
export function removeShootDay(schedule: Schedule, dayId: string): Schedule { return { ...schedule, days: schedule.days.filter((day) => day.id !== dayId) }; }

/** Moves a strip into a shoot day (before another strip, or at the end), or back to unscheduled when dayId is null. */
export function moveStrip(schedule: Schedule | undefined, sceneId: string, dayId: string | null, beforeSceneId: string | null = null): Schedule {
  const current = base(schedule);
  const days = current.days.map((day) => ({ ...day, sceneIds: day.sceneIds.filter((id) => id !== sceneId) }));
  if (dayId) {
    const day = days.find((item) => item.id === dayId);
    if (day) { const at = beforeSceneId ? day.sceneIds.indexOf(beforeSceneId) : -1; day.sceneIds.splice(at < 0 ? day.sceneIds.length : at, 0, sceneId); }
  }
  return { ...current, days };
}

/** Moves a whole shoot day earlier or later. */
export function moveShootDay(schedule: Schedule, dayId: string, delta: -1 | 1): Schedule {
  const days = [...schedule.days]; const from = days.findIndex((day) => day.id === dayId); const to = from + delta;
  if (from < 0 || to < 0 || to >= days.length) return schedule;
  [days[from], days[to]] = [days[to], days[from]];
  return { ...schedule, days };
}

/**
 * Auto-schedule: puts the unscheduled strips into new shoot days, keeping each set together
 * (biggest sets first), day scenes before nights and exteriors before interiors within a set,
 * and filling each day up to the page target before starting another.
 */
export function autoSchedule(schedule: Schedule | undefined, board: Board): Schedule {
  const current = base(schedule);
  const limit = Math.max(1, current.eighthsPerDay ?? DEFAULT_EIGHTHS_PER_DAY);
  const bySet = new Map<string, Strip[]>();
  for (const strip of board.unscheduled) bySet.set(strip.set, [...(bySet.get(strip.set) ?? []), strip]);
  const sets = [...bySet.values()].sort((a, b) => b.reduce((s, x) => s + x.sheet.scene.eighths, 0) - a.reduce((s, x) => s + x.sheet.scene.eighths, 0));
  const order = sets.flatMap((group) => [...group].sort((a, b) => Number(a.night) - Number(b.night) || Number(b.ext) - Number(a.ext) || a.sheet.scene.ordinal - b.sheet.scene.ordinal));
  const days: { day: ShootDay; used: number; sets: Set<string> }[] = [];
  for (const strip of order) {
    const size = Math.max(1, strip.sheet.scene.eighths);
    // The first new day already at this set with room for the scene, else the last day if it has room, else a new day.
    const last = days.at(-1);
    const target = days.find((entry) => entry.sets.has(strip.set) && entry.used + size <= limit) ?? (last && last.used + size <= limit ? last : undefined)
      ?? (() => { const entry = { day: { id: newDayId(), sceneIds: [] as string[] }, used: 0, sets: new Set<string>() }; days.push(entry); return entry; })();
    target.day.sceneIds.push(strip.sceneId); target.used += size; target.sets.add(strip.set);
  }
  return { ...current, days: [...current.days, ...days.map((entry) => entry.day)] };
}

export const formatShootDate = (date?: Date) => date ? date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";

const csvCell = (value: unknown) => { const text = String(value ?? ""); return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text; };

/** The one-line schedule as a spreadsheet: a row per strip, with a total row per shoot day. */
export function scheduleCsv(board: Board): string {
  const rows: unknown[][] = [["Shoot Day", "Date", "Scene", "INT/EXT", "Set", "Heading", "Day/Night", "Story Day", "Pages", "Cast"]];
  const castName = new Map(board.castList.map((row) => [row.number, row.name]));
  const strip = (label: string, date: string, item: Strip) => rows.push([label, date, item.sheet.scene.number ?? item.sheet.scene.ordinal, item.sheet.scene.intExt ?? "", item.set, item.sheet.scene.heading, item.sheet.dayNight, item.sheet.storyDay?.label ?? "", item.sheet.scene.length, item.cast.map((n) => `${n}. ${castName.get(n)}`).join("; ")]);
  for (const day of board.days) {
    for (const item of day.strips) strip(`Day ${day.number}`, formatShootDate(day.date), item);
    rows.push([`End of Day ${day.number}`, formatShootDate(day.date), "", "", "", `${day.strips.length} ${day.strips.length === 1 ? "scene" : "scenes"}`, "", "", formatEighths(day.eighths), ""]);
  }
  for (const item of board.unscheduled) strip("Unscheduled", "", item);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
