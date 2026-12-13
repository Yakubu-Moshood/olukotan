import { Download, ListPlus, Plus, Printer, Trash2 } from "lucide-react";
import { Fragment, useMemo, useRef, useState } from "react";
import type { SceneBreakdown } from "../lib/breakdown";
import { addLine, BUDGET_GROUPS, CURRENCIES, DEFAULT_CONTINGENCY, DEFAULT_CURRENCY, formatMoney, removeLine, topSheet, withLine, withRowRate, withStarterLines, type BudgetRow } from "../lib/budget";
import { printNode } from "../lib/print-node";
import { buildBoard, emptySchedule } from "../lib/schedule";
import { formatEighths } from "../lib/scene-index";
import type { BreakdownItem, BudgetUnit, Schedule } from "../types";
import { PdfButton } from "./PdfButton";

const UNITS: [BudgetUnit, string][] = [["day", "per day"], ["week", "per week"], ["flat", "flat"], ["item", "each"]];
const SOURCE_HINT: Record<BudgetRow["source"], string> = { cast: "days worked", crew: "shoot days", location: "days there", item: "days needed", line: "" };

/** Production → Budget: a top sheet worked out from the cast, crew, locations, breakdown and schedule. */
export function BudgetView({ sheets, schedule, items, title, onChange, onExport, onNotice, readOnly }: {
  sheets: SceneBreakdown[]; title: string; onNotice(text: string): void; schedule?: Schedule; items: BreakdownItem[]; onChange(schedule: Schedule, items: BreakdownItem[]): void; onExport(): void; readOnly?: boolean;
}) {
  const current = schedule ?? emptySchedule();
  const board = useMemo(() => buildBoard(sheets, schedule), [sheets, schedule]);
  const sheet = useMemo(() => topSheet(board, schedule, items), [board, schedule, items]);
  const [newGroup, setNewGroup] = useState("equipment");
  const printable = useRef<HTMLElement>(null);
  const money = (amount: number) => formatMoney(amount, sheet.currency);
  const set = (next: Schedule) => onChange(next, items);
  const rate = (row: BudgetRow, value: string) => { const result = withRowRate(current, items, row, value === "" ? undefined : Number(value)); onChange(result.schedule, result.items); };
  const lines = current.budget?.lines ?? [];

  return <section className="callsheet-view budget-view" aria-label="Budget">
    <header className="bd-header">
      <div><h2>Budget</h2><p>{sheet.shootDays} shoot days · {formatEighths(sheet.eighths) || "0"} pages{sheet.missing ? ` · ${sheet.missing} ${sheet.missing === 1 ? "line has" : "lines have"} no rate yet` : ""}</p></div>
      <div className="bd-tabs">
        <label className="ct-code">Currency<select aria-label="Currency" value={current.budget?.currency ?? DEFAULT_CURRENCY} disabled={readOnly} onChange={(event) => set({ ...current, budget: { ...current.budget, currency: event.target.value } })}>
          {CURRENCIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
        <label className="ct-code">Contingency<input aria-label="Contingency percent" type="number" min={0} max={50} value={current.budget?.contingency ?? DEFAULT_CONTINGENCY} disabled={readOnly}
          onChange={(event) => set({ ...current, budget: { ...current.budget, contingency: event.target.value === "" ? 0 : Math.max(0, Number(event.target.value)) } })}/>%</label>
        <PdfButton target={printable} fileName={`${title} - Budget.pdf`} title={`${title} — Budget top sheet`} onNotice={onNotice}/>
        <button className="secondary" onClick={() => printable.current && printNode(printable.current)}><Printer size={15}/> Print</button>
        <button className="secondary" onClick={onExport}><Download size={15}/> Export CSV</button>
      </div>
    </header>
    <div className="bg-body">
      <article ref={printable} className="bg-top">
        <h3>{title} — Budget top sheet</h3>
        <table className="bg-summary"><tbody>
          {sheet.sections.map((section) => <Fragment key={section.label}>
            <tr className="bg-section"><th colSpan={2}>{section.label}</th></tr>
            {sheet.groups.filter((group) => group.section === section.label && (group.total || group.rows.length)).map((group) => <tr key={group.id}><td>{group.label}</td><td>{money(group.total)}</td></tr>)}
            <tr className="bg-subtotal"><td>Total {section.label.toLowerCase()}</td><td>{money(section.total)}</td></tr>
          </Fragment>)}
          <tr className="bg-subtotal"><td>Subtotal</td><td>{money(sheet.subtotal)}</td></tr>
          <tr><td>Contingency {sheet.contingencyPercent}%</td><td>{money(sheet.contingency)}</td></tr>
          <tr className="bg-total"><td>Total budget</td><td>{money(sheet.total)}</td></tr>
        </tbody></table>
        <p className="bg-ratios">{sheet.perDay !== undefined && <>{money(sheet.perDay)} per shoot day</>}{sheet.perDay !== undefined && sheet.perPage !== undefined && " · "}{sheet.perPage !== undefined && <>{money(sheet.perPage)} per script page</>}</p>
      </article>
      <div className="bg-detail">
        {!lines.length && !readOnly && <p className="bd-empty bg-starter">Cast, crew, locations and breakdown items are listed below from the script and schedule; add their rates. Other costs (equipment, generator, catering, post) go in as lines. <button className="secondary" onClick={() => set(withStarterLines(current))}><ListPlus size={15}/> Add typical lines</button></p>}
        {sheet.groups.filter((group) => group.rows.length).map((group) => <section key={group.id} className="bg-group">
          <h4>{group.label} <span>{money(group.total)}</span></h4>
          <table className="bg-table"><tbody>
            {group.rows.map((row) => <tr key={`${row.source}:${row.id}`}>
              <td className="bg-label">{row.source === "line" ? <input aria-label="Line description" placeholder="Description" value={lines.find((line) => line.id === row.id)?.description ?? ""} disabled={readOnly} onChange={(event) => set(withLine(current, row.id, { description: event.target.value }))}/>
                : <>{row.label}{row.detail && <small>{row.detail}</small>}</>}</td>
              <td><input aria-label={`Rate for ${row.label}`} type="number" min={0} inputMode="decimal" placeholder="Rate" value={row.rate ?? ""} disabled={readOnly} onChange={(event) => rate(row, event.target.value)}/></td>
              <td>{row.source === "item" ? <select aria-label={`How ${row.label} is charged`} value={row.unit} disabled={readOnly} onChange={(event) => onChange(current, items.map((item) => item.id === row.id ? { ...item, rateUnit: event.target.value as "day" | "flat" } : item))}>
                  <option value="day">per day</option><option value="flat">flat</option></select>
                : row.source === "line" ? <select aria-label={`How ${row.label} is charged`} value={row.unit} disabled={readOnly} onChange={(event) => set(withLine(current, row.id, { unit: event.target.value as BudgetUnit }))}>
                  {UNITS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                : <span className="bg-per">per day</span>}</td>
              <td>{row.source === "line" ? <input aria-label={`Quantity for ${row.label}`} type="number" min={0} className="bg-qty" value={lines.find((line) => line.id === row.id)?.quantity ?? ""} placeholder={String(row.quantity)} disabled={readOnly}
                  onChange={(event) => set(withLine(current, row.id, { quantity: event.target.value === "" ? undefined : Math.max(0, Number(event.target.value)) }))}/>
                : <span className="bg-per" title={SOURCE_HINT[row.source]}>× {row.quantity}{row.unit === "day" ? ` ${row.quantity === 1 ? "day" : "days"}` : ""}</span>}</td>
              <td className="bg-amount">{money(row.total)}</td>
              <td>{row.source === "line" && !readOnly && <button className="icon-button" aria-label={`Remove ${row.label}`} onClick={() => set(removeLine(current, row.id))}><Trash2 size={14}/></button>}</td>
            </tr>)}
          </tbody></table>
        </section>)}
        {!readOnly && <div className="bg-add">
          <select aria-label="Account for the new line" value={newGroup} onChange={(event) => setNewGroup(event.target.value)}>{BUDGET_GROUPS.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}</select>
          <button className="primary" onClick={() => set(addLine(current, newGroup))}><Plus size={15}/> Add line</button>
        </div>}
        <p className="cs-hint">Days come from the stripboard: an actor is paid for the shoot days their character works, crew for every shoot day, a location for the days you're there, and a breakdown item for the days its scenes shoot. Crew are added in Contacts; breakdown items by tagging the script.</p>
      </div>
    </div>
  </section>;
}
