import type { SceneMetadata } from "../types";
import type { SceneRow } from "./scene-index";

/**
 * Story days: which day of the story each scene happens on (Day 1, Night 1, Day 2…).
 * Worked out from the time in each scene heading, and corrected by hand where the script
 * jumps around. A scene set by hand anchors the count for the scenes after it.
 */
export interface StoryDay {
  /** "Day 2", "Night 1", "Flashback", or the writer's own label. */
  label: string;
  /** Story day number, when the label has one. */
  day?: number;
  night: boolean;
  flashback: boolean;
  /** True when the writer set it; `automatic` is what Olukotan would have said. */
  manual: boolean;
  automatic: string;
  /** Why the count moved on here, e.g. "Night to morning" or "NEXT DAY". */
  reason?: string;
  dream?: boolean;
}

// Where in the day a heading's time falls, in order. Going back to an earlier part of the day starts a new story day.
const PHASES: [RegExp, number][] = [
  [/\bLATE\s+AFTERNOON\b|\bSUNSET\b|\bDUSK\b|\bGOLDEN HOUR\b/u, 2],
  [/\bLATE\s+NIGHT\b|\bMIDNIGHT\b|\bNIGHT\b/u, 4],
  [/\bEVENING\b|\bNIGHTFALL\b/u, 3],
  [/\bDAWN\b|\bSUNRISE\b|\bMORNING\b|\bDAYBREAK\b/u, 0],
  [/\bAFTERNOON\b|\bMIDDAY\b|\bNOON\b|\bDAY\b|\bDAYTIME\b/u, 1],
];
const NIGHT_FROM = 3;
const NEW_DAY = /\bNEXT\s+(DAY|MORNING|EVENING|NIGHT)\b|\bFOLLOWING\s+(DAY|MORNING|EVENING|NIGHT)\b|\b(DAYS?|WEEKS?|MONTHS?|YEARS?)\s+LATER\b|\bTOMORROW\b/u;
const FLASHBACK = /\bFLASH\s*-?\s*BACK\b|\bTHE PAST\b|\bYEARS EARLIER\b/u;

const phaseOf = (time: string) => PHASES.find(([pattern]) => pattern.test(time))?.[1];
const timeWords = (row: Pick<SceneRow, "timeOfDay" | "heading">) => (row.timeOfDay ?? "").toLocaleUpperCase("en-GB");

/** Reads a label the writer typed or picked: "Day 3", "N2", "night 1", "Flashback". */
export function parseStoryDay(label: string): { day?: number; night: boolean; flashback: boolean } {
  const text = label.trim().toLocaleUpperCase("en-GB");
  if (FLASHBACK.test(text) || text === "FB") return { night: false, flashback: true };
  const match = text.match(/^(DAY|D|NIGHT|N)\s*(\d+)$/u);
  return match ? { day: Number(match[2]), night: match[1].startsWith("N"), flashback: false } : { night: false, flashback: false };
}

export const storyDayLabel = (day: number, night: boolean) => `${night ? "Night" : "Day"} ${day}`;
/** Short form for boards and strips: D1, N1, FB. */
export const shortStoryDay = (label: string) => {
  const parsed = parseStoryDay(label);
  return parsed.flashback ? "FB" : parsed.day ? `${parsed.night ? "N" : "D"}${parsed.day}` : label;
};

export function assignStoryDays(rows: SceneRow[], scenes: SceneMetadata[]): Map<string, StoryDay> {
  const overrides = new Map(scenes.filter((scene) => scene.storyDay?.trim()).map((scene) => [scene.sceneId, scene.storyDay!.trim()]));
  const out = new Map<string, StoryDay>();
  let day = 1, phase: number | undefined, night = false;
  for (const row of rows) {
    const time = timeWords(row), heading = row.heading.toLocaleUpperCase("en-GB");
    const sayFlashback = FLASHBACK.test(time) || FLASHBACK.test(heading);
    const scenePhase = phaseOf(time);
    // What the heading alone says, continuing the count from the scene before.
    let autoDay = day, autoPhase = phase, autoNight = night, reason: string | undefined;
    if (!sayFlashback) {
      if (NEW_DAY.test(time)) { autoDay = day + 1; autoPhase = scenePhase ?? 0; reason = time.match(NEW_DAY)![0]; }
      else if (scenePhase !== undefined) {
        if (phase !== undefined && scenePhase < phase) { autoDay = day + 1; reason = `${phase >= NIGHT_FROM ? "Night" : "Later in the day"} to ${scenePhase === 0 ? "morning" : "an earlier time of day"}`; }
        autoPhase = scenePhase;
      }
      // No time of day (CONTINUOUS, MOMENTS LATER, SAME TIME…): carries on from the scene before.
      autoNight = autoPhase !== undefined && autoPhase >= NIGHT_FROM;
    }
    const automatic = sayFlashback ? "Flashback" : storyDayLabel(autoDay, autoNight);
    const manual = overrides.get(row.sceneId);
    const dream = /\bDREAM\b/u.test(time);
    if (manual) {
      const parsed = parseStoryDay(manual);
      const label = parsed.day ? storyDayLabel(parsed.day, parsed.night) : parsed.flashback ? "Flashback" : manual;
      out.set(row.sceneId, { label, day: parsed.day, night: parsed.night, flashback: parsed.flashback, manual: true, automatic, dream });
      // A day set by hand anchors the scenes after it.
      if (parsed.day) { day = parsed.day; night = parsed.night; phase = scenePhase !== undefined && (scenePhase >= NIGHT_FROM) === parsed.night ? scenePhase : parsed.night ? 4 : 1; }
      continue;
    }
    if (sayFlashback) { out.set(row.sceneId, { label: "Flashback", night: false, flashback: true, manual: false, automatic, dream }); continue; }
    day = autoDay; phase = autoPhase; night = autoNight;
    out.set(row.sceneId, { label: automatic, day, night, flashback: false, manual: false, automatic, reason, dream });
  }
  return out;
}

export interface StoryDayGroup {
  label: string;
  day?: number;
  night: boolean;
  flashback: boolean;
  rows: SceneRow[];
  eighths: number;
  characters: string[];
}

/** Scenes grouped by story day, in story order (Day 1, Night 1, Day 2…; flashbacks and other labels last). */
export function storyDayGroups(rows: SceneRow[], days: Map<string, StoryDay>): StoryDayGroup[] {
  const groups = new Map<string, StoryDayGroup>();
  for (const row of rows) {
    const day = days.get(row.sceneId); if (!day) continue;
    const group = groups.get(day.label) ?? { label: day.label, day: day.day, night: day.night, flashback: day.flashback, rows: [], eighths: 0, characters: [] };
    group.rows.push(row); group.eighths += row.eighths;
    for (const name of row.characters) if (!group.characters.includes(name)) group.characters.push(name);
    groups.set(day.label, group);
  }
  const rank = (group: StoryDayGroup) => group.day !== undefined ? group.day * 2 + (group.night ? 1 : 0) : Number.MAX_SAFE_INTEGER - (group.flashback ? 1 : 0);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}

/** Choices for the story-day picker: every day and night up to one past the last, then Flashback. */
export function storyDayChoices(days: Map<string, StoryDay>): string[] {
  const last = Math.max(1, ...[...days.values()].map((day) => day.day ?? 0));
  const out: string[] = [];
  for (let day = 1; day <= last + 1; day++) out.push(storyDayLabel(day, false), storyDayLabel(day, true));
  return [...out, "Flashback"];
}
