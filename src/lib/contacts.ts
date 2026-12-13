import type { CrewMember, Schedule } from "../types";
import type { Board } from "./schedule";
import { formatShootDate } from "./schedule";

/**
 * Cast and crew contacts. Cast contacts are kept per character (so they follow the cast list);
 * crew are a list. Both feed the call sheet and the one-tap WhatsApp call-time messages.
 */

export const DEPARTMENTS = ["Direction", "Production", "Camera", "Lighting & Grip", "Sound", "Art", "Costume", "Make-up & Hair", "Continuity", "Locations", "Transport", "Catering", "Security", "Post-production", "Other"];
export const DEFAULT_COUNTRY_CODE = "234";

const newCrewId = () => `crew-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
export const addCrew = (schedule: Schedule, patch: Partial<CrewMember> = {}): { schedule: Schedule; member: CrewMember } => {
  const member: CrewMember = { id: newCrewId(), name: "", ...patch };
  return { schedule: { ...schedule, crew: [...(schedule.crew ?? []), member] }, member };
};
export const updateCrew = (schedule: Schedule, id: string, patch: Partial<CrewMember>): Schedule => ({ ...schedule, crew: (schedule.crew ?? []).map((member) => member.id === id ? { ...member, ...patch } : member) });
export const removeCrew = (schedule: Schedule, id: string): Schedule => ({ ...schedule, crew: (schedule.crew ?? []).filter((member) => member.id !== id) });

/** Crew in department order, then by name. */
export const sortedCrew = (crew: CrewMember[] = []) => [...crew].sort((a, b) => {
  const da = DEPARTMENTS.indexOf(a.department ?? "Other"), db = DEPARTMENTS.indexOf(b.department ?? "Other");
  return (da < 0 ? 99 : da) - (db < 0 ? 99 : db) || a.name.localeCompare(b.name);
});

/**
 * The phone number as WhatsApp wants it: digits with the country code, no plus or leading zero.
 * "0803 123 4567" → "2348031234567"; "+44 7700 900123" → "447700900123"; "00234…" → "234…".
 */
export function whatsappNumber(phone: string | undefined, countryCode = DEFAULT_COUNTRY_CODE): string | undefined {
  if (!phone?.trim()) return undefined;
  const plus = phone.trim().startsWith("+");
  let digits = phone.replace(/\D/gu, "");
  if (!digits) return undefined;
  if (plus) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  const code = countryCode.replace(/\D/gu, "") || DEFAULT_COUNTRY_CODE;
  if (digits.startsWith("0")) digits = digits.slice(1);
  else if (digits.startsWith(code) && digits.length > 10) return digits;
  return code + digits;
}

export const whatsappLink = (text: string, phone?: string, countryCode?: string) => {
  const number = whatsappNumber(phone, countryCode);
  return `https://wa.me/${number ?? ""}?text=${encodeURIComponent(text)}`;
};

const firstName = (name: string) => name.trim().split(/\s+/u)[0] ?? "";

export interface PersonalCall { name: string; lines: string[] }

/** A short WhatsApp message with one person's call for one shoot day. */
export function callMessage(title: string, board: Board, schedule: Schedule, dayIndex: number, person: { name: string; role: string; times: [string, string | undefined][] }): string {
  const day = board.days[dayIndex];
  const sheet = day?.day.callSheet ?? {};
  const sets = [...new Set(day?.strips.map((strip) => strip.set) ?? [])];
  const times = person.times.filter(([, value]) => value?.trim()).map(([label, value]) => `${label} ${value!.trim()}`);
  const lines = [
    `*${title}* — Day ${day?.number ?? dayIndex + 1}${day?.date ? `, ${formatShootDate(day.date)}` : ""}`,
    `Hi ${firstName(person.name) || "there"}, your call${person.role ? ` (${person.role})` : ""}: ${times.length ? times.join(", ") : sheet.crewCall ? `crew call ${sheet.crewCall}` : "time to follow"}.`,
  ];
  for (const set of sets) { const address = schedule.locations?.[set]?.address; lines.push(`Location: ${set}${address ? ` — ${address}` : ""}`); }
  if (day?.strips.length) lines.push(`Scenes: ${day.strips.map((strip) => strip.sheet.scene.number ?? strip.sheet.scene.ordinal).join(", ")}`);
  lines.push("Full call sheet to follow. Please confirm.");
  return lines.join("\n");
}

const csvCell = (value: unknown) => { const text = String(value ?? ""); return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text; };

/** The contact list as a spreadsheet: cast (by cast number) then crew (by department). */
export function contactsCsv(board: Board, schedule: Schedule): string {
  const rows: unknown[][] = [["Type", "Cast #", "Character / Role", "Name", "Department", "Phone", "Email", "Notes"]];
  for (const row of board.castList) { const contact = schedule.actors?.[row.name.toLocaleUpperCase("en-GB")] ?? {}; rows.push(["Cast", row.number, row.name, contact.actor, "", contact.phone, contact.email, contact.notes]); }
  for (const member of sortedCrew(schedule.crew)) rows.push(["Crew", "", member.role, member.name, member.department, member.phone, member.email, member.notes]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
