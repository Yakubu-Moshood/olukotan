import type { CallSheetDay, Schedule } from "../types";
import { BREAKDOWN_CATEGORIES } from "./breakdown";
import { formatShootDate, type Board, type BoardDay } from "./schedule";
import { formatEighths } from "./scene-index";
import { sortedCrew } from "./contacts";

/**
 * Call sheets: one per shoot day, built from the schedule (scenes, date), the breakdown (cast and
 * department needs) and the few details only the production knows (call times, addresses, actors).
 */

export interface CallSheetScene { number: string; heading: string; set: string; dayNight: string; storyDay: string; pages: string; cast: number[]; summary?: string }
export interface CallSheetCast { number: number; character: string; key: string; actor: string; phone: string; pickup: string; makeup: string; onSet: string }
export interface CallSheetData {
  title: string;
  dayNumber: number;
  totalDays: number;
  date: string;
  info: CallSheetDay;
  scenes: CallSheetScene[];
  eighths: number;
  cast: CallSheetCast[];
  /** Crew from the contact list, with their call (their own time or the crew call). */
  crew: { id: string; name: string; role: string; department: string; phone: string; call: string }[];
  locations: { set: string; address: string; notes: string }[];
  /** Department needs for the day (props, wardrobe, vehicles…), from the breakdown tags. */
  needs: { label: string; items: string[] }[];
  /** Tomorrow's scenes, for the "advance schedule" box. */
  advance?: { dayNumber: number; date: string; scenes: CallSheetScene[] };
}

export const castKey = (name: string) => name.toLocaleUpperCase("en-GB");

function scenesOf(day: BoardDay): CallSheetScene[] {
  return day.strips.map((strip) => ({
    number: String(strip.sheet.scene.number ?? strip.sheet.scene.ordinal), heading: strip.sheet.scene.heading, set: strip.set,
    dayNight: strip.night ? "N" : "D", storyDay: strip.sheet.storyDay?.label ?? "", pages: strip.sheet.scene.length, cast: strip.cast, summary: strip.sheet.scene.summary,
  }));
}

export function callSheetData(title: string, board: Board, schedule: Schedule, dayIndex: number): CallSheetData | undefined {
  const day = board.days[dayIndex]; if (!day) return undefined;
  const info = day.day.callSheet ?? {};
  const names = new Map(board.castList.map((row) => [row.number, row.name]));
  const cast = day.cast.map((number) => {
    const character = names.get(number) ?? "", key = castKey(character);
    const actor = schedule.actors?.[key] ?? {}, times = info.cast?.[key] ?? {};
    return { number, character, key, actor: actor.actor ?? "", phone: actor.phone ?? "", pickup: times.pickup ?? "", makeup: times.makeup ?? "", onSet: times.onSet ?? "" };
  });
  const sets = [...new Set(day.strips.map((strip) => strip.set))];
  const needs = BREAKDOWN_CATEGORIES.filter((category) => category.id !== "cast").flatMap((category) => {
    const items = [...new Set(day.strips.flatMap((strip) => strip.sheet.categories.find((entry) => entry.id === category.id)?.entries.map((entry) => entry.item.name) ?? []))];
    return items.length ? [{ label: category.label, items }] : [];
  });
  const crew = sortedCrew(schedule.crew).filter((member) => member.name.trim()).map((member) => ({ id: member.id, name: member.name, role: member.role ?? "", department: member.department ?? "", phone: member.phone ?? "", call: info.crewCalls?.[member.id] || info.crewCall || "" }));
  const next = board.days[dayIndex + 1];
  return {
    title, dayNumber: day.number, totalDays: board.days.length, date: formatShootDate(day.date), info, scenes: scenesOf(day), eighths: day.eighths, cast, crew,
    locations: sets.map((set) => ({ set, address: schedule.locations?.[set]?.address ?? "", notes: schedule.locations?.[set]?.notes ?? "" })),
    needs, advance: next ? { dayNumber: next.number, date: formatShootDate(next.date), scenes: scenesOf(next) } : undefined,
  };
}

/** The call sheet as a WhatsApp message (WhatsApp shows *text* as bold). */
export function callSheetText(data: CallSheetData, production: Schedule["production"] = {}): string {
  const lines: string[] = [];
  const add = (label: string, value?: string) => { if (value?.trim()) lines.push(`${label}: ${value.trim()}`); };
  lines.push(`*${data.title.toLocaleUpperCase("en-GB")} — CALL SHEET*`, `*Day ${data.dayNumber} of ${data.totalDays}*${data.date ? ` · ${data.date}` : ""}`);
  if (production.company) lines.push(production.company);
  lines.push("");
  add("Crew call", data.info.crewCall); add("Shooting call", data.info.shootingCall); add("Lunch", data.info.lunch); add("Est. wrap", data.info.wrap);
  const sky = [data.info.weather, data.info.sunrise && `sunrise ${data.info.sunrise}`, data.info.sunset && `sunset ${data.info.sunset}`].filter(Boolean).join(" · ");
  add("Weather", sky);
  lines.push("", "*LOCATIONS*");
  for (const location of data.locations) lines.push(`• ${location.set}${location.address ? ` — ${location.address}` : ""}${location.notes ? ` (${location.notes})` : ""}`);
  lines.push("", `*SCENES* (${formatEighths(data.eighths) || "0"} pages)`);
  for (const scene of data.scenes) lines.push(`• Sc ${scene.number} · ${scene.heading} · ${scene.dayNight}${scene.storyDay ? ` · ${scene.storyDay}` : ""} · ${scene.pages} pg${scene.cast.length ? ` · Cast ${scene.cast.join(", ")}` : ""}`);
  if (data.cast.length) {
    lines.push("", "*CAST*");
    for (const row of data.cast) {
      const times = [row.pickup && `pick-up ${row.pickup}`, row.makeup && `make-up ${row.makeup}`, row.onSet && `on set ${row.onSet}`].filter(Boolean).join(", ");
      lines.push(`${row.number}. ${row.character}${row.actor ? ` (${row.actor})` : ""}${times ? ` — ${times}` : ""}`);
    }
  }
  const ownCalls = data.crew.filter((member) => member.call && member.call !== data.info.crewCall);
  if (ownCalls.length) { lines.push("", "*CREW CALLS*"); for (const member of ownCalls) lines.push(`${member.role || member.department || "Crew"}: ${member.name} — ${member.call}`); }
  if (data.needs.length) { lines.push("", "*REQUIREMENTS*"); for (const need of data.needs) lines.push(`${need.label}: ${need.items.join(", ")}`); }
  if (data.info.notes?.trim()) lines.push("", "*NOTES*", data.info.notes.trim());
  if (production.safety?.trim()) lines.push("", "*SAFETY*", production.safety.trim());
  if (production.hospital?.trim()) lines.push("", `*Nearest hospital:* ${production.hospital.trim()}`);
  const crew = [production.director && `Director: ${production.director}`, production.producer && `Producer: ${production.producer}`, production.firstAd && `1st AD: ${production.firstAd}`].filter(Boolean) as string[];
  const keyCrew = data.crew.filter((member) => member.phone).map((member) => `${member.role || member.department || "Crew"}: ${member.name} ${member.phone}`);
  if (crew.length || keyCrew.length || production.contacts?.trim()) lines.push("", "*CONTACTS*", ...crew, ...keyCrew, ...(production.contacts?.trim() ? [production.contacts.trim()] : []));
  if (data.advance) {
    lines.push("", `*ADVANCE — Day ${data.advance.dayNumber}*${data.advance.date ? ` · ${data.advance.date}` : ""}`);
    for (const scene of data.advance.scenes) lines.push(`• Sc ${scene.number} · ${scene.heading} · ${scene.pages} pg`);
  }
  return lines.join("\n");
}

/** Updates one shoot day's call-sheet details. */
export function withCallSheet(schedule: Schedule, dayId: string, patch: Partial<CallSheetDay>): Schedule {
  return { ...schedule, days: schedule.days.map((day) => day.id === dayId ? { ...day, callSheet: { ...day.callSheet, ...patch } } : day) };
}

export function withCrewCall(schedule: Schedule, dayId: string, crewId: string, value: string): Schedule {
  const day = schedule.days.find((item) => item.id === dayId);
  const crewCalls = { ...day?.callSheet?.crewCalls }; if (value) crewCalls[crewId] = value; else delete crewCalls[crewId];
  return withCallSheet(schedule, dayId, { crewCalls });
}

export function withCastTime(schedule: Schedule, dayId: string, key: string, field: "pickup" | "makeup" | "onSet", value: string): Schedule {
  const day = schedule.days.find((item) => item.id === dayId);
  const cast = { ...day?.callSheet?.cast, [key]: { ...day?.callSheet?.cast?.[key], [field]: value || undefined } };
  return withCallSheet(schedule, dayId, { cast });
}
