import type { BreakdownItem, Budget, BudgetLine, BudgetUnit, Schedule } from "../types";
import type { Board } from "./schedule";
import { sortedCrew } from "./contacts";

/**
 * Budget top sheet. Most lines are worked out from the production: actors' day rates × the
 * shoot days their character works, crew day rates × shoot days, location fees × days at that
 * set, and breakdown items (per day they're needed, or once). Hand-typed lines cover the rest.
 */

export const CURRENCIES = [["NGN", "₦ Naira"], ["GBP", "£ Pound"], ["USD", "$ Dollar"], ["EUR", "€ Euro"], ["GHS", "₵ Cedi"], ["KES", "KSh Shilling"], ["ZAR", "R Rand"]] as const;
export const DEFAULT_CURRENCY = "NGN";
export const DEFAULT_CONTINGENCY = 10;

/** Top-sheet accounts in order, grouped above the line, below the line, post and other. */
export const BUDGET_GROUPS: { id: string; label: string; section: "Above the line" | "Production" | "Post-production" | "Other" }[] = [
  { id: "story", label: "Story & rights", section: "Above the line" },
  { id: "producers", label: "Producers & director", section: "Above the line" },
  { id: "cast", label: "Cast", section: "Above the line" },
  { id: "crew", label: "Crew", section: "Production" },
  { id: "extras", label: "Extras & stunts", section: "Production" },
  { id: "locations", label: "Locations", section: "Production" },
  { id: "art", label: "Art, props & set dressing", section: "Production" },
  { id: "wardrobe", label: "Wardrobe, make-up & hair", section: "Production" },
  { id: "equipment", label: "Camera, lighting & equipment", section: "Production" },
  { id: "power", label: "Power & generator", section: "Production" },
  { id: "transport", label: "Vehicles & transport", section: "Production" },
  { id: "effects", label: "Special & visual effects", section: "Production" },
  { id: "catering", label: "Catering", section: "Production" },
  { id: "sound", label: "Sound & music", section: "Production" },
  { id: "misc", label: "Other production costs", section: "Production" },
  { id: "post", label: "Editing, grading & post", section: "Post-production" },
  { id: "insurance", label: "Insurance, legal & admin", section: "Other" },
  { id: "other", label: "Other", section: "Other" },
];
const ITEM_GROUP: Record<string, string> = {
  cast: "cast", extras: "extras", stunts: "extras", props: "art", "set-dressing": "art", wardrobe: "wardrobe", makeup: "wardrobe", vehicles: "transport", animals: "misc",
  "special-effects": "effects", "visual-effects": "effects", sound: "sound", music: "sound", "special-equipment": "equipment", security: "misc", power: "power", notes: "misc",
};
export const groupLabel = (id: string) => BUDGET_GROUPS.find((group) => group.id === id)?.label ?? id;

export interface BudgetRow {
  /** Where the line comes from, and the id to edit its rate. */
  source: "cast" | "crew" | "location" | "item" | "line";
  id: string; group: string; label: string; detail?: string;
  rate?: number; unit: BudgetUnit; quantity: number; total: number;
}
export interface TopSheet {
  currency: string; rows: BudgetRow[];
  groups: { id: string; label: string; section: string; total: number; rows: BudgetRow[] }[];
  sections: { label: string; total: number }[];
  subtotal: number; contingencyPercent: number; contingency: number; total: number;
  shootDays: number; perDay?: number; eighths: number; perPage?: number;
  /** Rows with no rate yet (to show what's missing). */
  missing: number;
}

export function topSheet(board: Board, schedule: Schedule | undefined, items: BreakdownItem[]): TopSheet {
  const budget: Budget = schedule?.budget ?? {};
  const rows: BudgetRow[] = [];
  const days = board.days;
  const row = (value: Omit<BudgetRow, "total">) => rows.push({ ...value, total: (value.rate ?? 0) * value.quantity });

  for (const cast of board.castList) {
    const key = cast.name.toLocaleUpperCase("en-GB"), contact = schedule?.actors?.[key] ?? {};
    const worked = days.filter((day) => day.cast.includes(cast.number)).length;
    row({ source: "cast", id: key, group: "cast", label: `${cast.number}. ${cast.name}`, detail: contact.actor, rate: contact.rate, unit: "day", quantity: worked });
  }
  for (const member of sortedCrew(schedule?.crew).filter((item) => item.name.trim())) row({ source: "crew", id: member.id, group: "crew", label: member.role || member.department || "Crew", detail: member.name, rate: member.rate, unit: "day", quantity: days.length });
  const sets = [...new Set([...days.flatMap((day) => day.strips.map((strip) => strip.set)), ...board.unscheduled.map((strip) => strip.set)])];
  for (const set of sets) row({ source: "location", id: set, group: "locations", label: set, detail: schedule?.locations?.[set]?.address, rate: schedule?.locations?.[set]?.rate, unit: "day", quantity: days.filter((day) => day.strips.some((strip) => strip.set === set)).length });
  for (const item of items) {
    if (item.category === "cast" || item.category === "notes") continue; // cast are costed above; notes aren't things to buy
    const needed = days.filter((day) => day.strips.some((strip) => strip.sheet.categories.some((category) => category.entries.some((entry) => entry.item.id === item.id)))).length;
    const unit: BudgetUnit = item.rateUnit === "flat" ? "flat" : "day";
    row({ source: "item", id: item.id, group: ITEM_GROUP[item.category] ?? "misc", label: item.name, detail: undefined, rate: item.rate, unit, quantity: unit === "flat" ? 1 : needed });
  }
  for (const line of budget.lines ?? []) row({ source: "line", id: line.id, group: line.group, label: line.description || "New line", rate: line.rate, unit: line.unit ?? "flat", quantity: line.quantity ?? (line.unit === "day" ? days.length : 1) });

  const groups = BUDGET_GROUPS.map((group) => { const own = rows.filter((item) => item.group === group.id); return { ...group, total: own.reduce((sum, item) => sum + item.total, 0), rows: own }; });
  const sections = [...new Set(BUDGET_GROUPS.map((group) => group.section))].map((label) => ({ label, total: groups.filter((group) => group.section === label).reduce((sum, group) => sum + group.total, 0) }));
  const subtotal = sections.reduce((sum, section) => sum + section.total, 0);
  const contingencyPercent = budget.contingency ?? DEFAULT_CONTINGENCY;
  const contingency = Math.round(subtotal * contingencyPercent) / 100;
  const total = subtotal + contingency;
  const eighths = [...days.flatMap((day) => day.strips), ...board.unscheduled].reduce((sum, strip) => sum + strip.sheet.scene.eighths, 0);
  return {
    currency: budget.currency ?? DEFAULT_CURRENCY, rows, groups, sections, subtotal, contingencyPercent, contingency, total,
    shootDays: days.length, perDay: days.length ? total / days.length : undefined, eighths, perPage: eighths ? total / (eighths / 8) : undefined,
    missing: rows.filter((item) => !item.rate && item.quantity > 0).length,
  };
}

export const formatMoney = (amount: number, currency: string) => {
  try { return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(amount); }
  catch { return `${currency} ${Math.round(amount).toLocaleString("en-GB")}`; }
};

/** Sets the rate for a row, wherever that rate lives (actors, crew, locations, items or lines). */
export function withRowRate(schedule: Schedule, items: BreakdownItem[], row: Pick<BudgetRow, "source" | "id">, rate: number | undefined): { schedule: Schedule; items: BreakdownItem[] } {
  const value = rate !== undefined && Number.isFinite(rate) && rate > 0 ? rate : undefined;
  switch (row.source) {
    case "cast": return { schedule: { ...schedule, actors: { ...schedule.actors, [row.id]: { ...schedule.actors?.[row.id], rate: value } } }, items };
    case "crew": return { schedule: { ...schedule, crew: (schedule.crew ?? []).map((member) => member.id === row.id ? { ...member, rate: value } : member) }, items };
    case "location": return { schedule: { ...schedule, locations: { ...schedule.locations, [row.id]: { ...schedule.locations?.[row.id], rate: value } } }, items };
    case "item": return { schedule, items: items.map((item) => item.id === row.id ? { ...item, rate: value } : item) };
    case "line": return { schedule: withLine(schedule, row.id, { rate: value }), items };
  }
}

const newLineId = () => `bl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
export function addLine(schedule: Schedule, group: string): Schedule {
  return { ...schedule, budget: { ...schedule.budget, lines: [...(schedule.budget?.lines ?? []), { id: newLineId(), group, description: "", unit: "flat" }] } };
}
export function withLine(schedule: Schedule, id: string, patch: Partial<BudgetLine>): Schedule {
  return { ...schedule, budget: { ...schedule.budget, lines: (schedule.budget?.lines ?? []).map((line) => line.id === id ? { ...line, ...patch } : line) } };
}
export const removeLine = (schedule: Schedule, id: string): Schedule => ({ ...schedule, budget: { ...schedule.budget, lines: (schedule.budget?.lines ?? []).filter((line) => line.id !== id) } });

/** Suggested hand-typed lines for a Nollywood shoot, offered when the budget has none yet. */
export const STARTER_LINES: Omit<BudgetLine, "id">[] = [
  { group: "story", description: "Screenplay", unit: "flat" },
  { group: "producers", description: "Director's fee", unit: "flat" },
  { group: "equipment", description: "Camera & lens package", unit: "day" },
  { group: "equipment", description: "Lighting & grip package", unit: "day" },
  { group: "power", description: "Generator hire & diesel", unit: "day" },
  { group: "catering", description: "Meals (cast & crew)", unit: "day" },
  { group: "transport", description: "Crew transport", unit: "day" },
  { group: "post", description: "Editing", unit: "flat" },
  { group: "post", description: "Colour grade & sound mix", unit: "flat" },
  { group: "insurance", description: "Insurance & permits", unit: "flat" },
];
export const withStarterLines = (schedule: Schedule): Schedule => ({ ...schedule, budget: { ...schedule.budget, lines: [...(schedule.budget?.lines ?? []), ...STARTER_LINES.map((line) => ({ ...line, id: newLineId() }))] } });

const csvCell = (value: unknown) => { const text = String(value ?? ""); return /[",\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text; };
const UNIT_LABEL: Record<BudgetUnit, string> = { day: "day", week: "week", flat: "flat", item: "item" };

/** The top sheet and its detail as a spreadsheet. Amounts are plain numbers so they add up in Excel. */
export function budgetCsv(sheet: TopSheet): string {
  const out: unknown[][] = [["Section", "Account", "Line", "Detail", "Rate", "Per", "Qty", `Total (${sheet.currency})`]];
  for (const group of sheet.groups) for (const row of group.rows) out.push([group.section, group.label, row.label, row.detail, row.rate ?? "", UNIT_LABEL[row.unit], row.quantity, row.total]);
  out.push([], ["", "", "Subtotal", "", "", "", "", sheet.subtotal], ["", "", `Contingency ${sheet.contingencyPercent}%`, "", "", "", "", sheet.contingency], ["", "", "TOTAL", "", "", "", "", sheet.total]);
  return out.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
