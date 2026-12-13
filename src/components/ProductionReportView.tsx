import { CalendarArrowDown, Copy, MessageCircle, Printer, Undo2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { SceneBreakdown } from "../lib/breakdown";
import { printNode } from "../lib/print-node";
import { dayProgress, differenceText, moveUnfinished, reportText, shootProgress, STATUS_LABEL, withReport, withSceneNote, withSceneStatus } from "../lib/production-report";
import { buildBoard, emptySchedule } from "../lib/schedule";
import { formatEighths } from "../lib/scene-index";
import { openExternal } from "../platform";
import { PdfButton } from "./PdfButton";
import type { DayReport, SceneShootStatus, Schedule, Shot } from "../types";

const STATUSES: SceneShootStatus[] = ["complete", "part", "not-shot"];
const pages = (eighths: number) => formatEighths(eighths) || "0";

/** Production → Schedule → Production Report: what actually got shot each day, and where the shoot stands. */
export function ProductionReportView({ sheets, schedule, shots, title, onChange, onOpenStripboard, onNotice, readOnly }: {
  sheets: SceneBreakdown[]; schedule?: Schedule; shots?: Shot[]; title: string; onChange(schedule: Schedule): void; onOpenStripboard(): void; onNotice(text: string): void; readOnly?: boolean;
}) {
  const current = schedule ?? emptySchedule();
  const board = useMemo(() => buildBoard(sheets, schedule), [sheets, schedule]);
  // Open on the first day not yet reported.
  const [dayIndex, setDayIndex] = useState(() => Math.max(0, (schedule?.days ?? []).findIndex((day) => !day.report?.filed)));
  const index = Math.min(dayIndex, Math.max(0, board.days.length - 1));
  const day = useMemo(() => dayProgress(board, index, shots), [board, index, shots]);
  const progress = useMemo(() => shootProgress(board, schedule), [board, schedule]);
  const page = useRef<HTMLElement>(null);

  if (!board.days.length || !day) return <section className="callsheet-view"><div className="bd-header"><div><h2>Production Report</h2><p>Reports are filed against shoot days.</p></div></div>
    <p className="bd-empty">There are no shoot days yet. Open the Stripboard and add shoot days first. <button className="secondary" onClick={onOpenStripboard}>Open Stripboard</button></p></section>;

  const dayId = board.days[index].day.id;
  const report: DayReport = board.days[index].day.report ?? {};
  const callSheet = board.days[index].day.callSheet ?? {};
  const unfinished = day.scenes.filter((scene) => scene.status !== "complete" && board.days[index].strips.some((strip) => strip.sceneId === scene.sceneId)).length;
  const text = () => reportText(title, day, report, progress, board.days.length);
  const time = (label: string, key: "crewCall" | "firstShot" | "lunch" | "wrap", planned?: string) => <label>{label}
    <input value={report[key] ?? ""} placeholder={planned ? `Called ${planned}` : ""} disabled={readOnly} onChange={(event) => onChange(withReport(current, dayId, { [key]: event.target.value || undefined }))}/></label>;
  const carry = (to: "next" | "unscheduled") => {
    const result = moveUnfinished(current, dayId, to); onChange(result.schedule);
    onNotice(result.moved ? `${result.moved} ${result.moved === 1 ? "scene" : "scenes"} moved ${to === "next" ? `to Day ${day.dayNumber + 1}` : "back to Unscheduled"}.` : "Every scene on this day is complete.");
  };
  const percent = progress.totalEighths ? Math.round((progress.shotEighths / progress.totalEighths) * 100) : 0;

  return <section className="callsheet-view" aria-label="Production report">
    <header className="bd-header">
      <div><h2>Production Report</h2><p>Record what was shot each day; the stripboard and progress update from it.</p></div>
      <div className="bd-tabs">
        <select aria-label="Shoot day" value={index} onChange={(event) => setDayIndex(Number(event.target.value))}>
          {board.days.map((item, i) => <option key={item.day.id} value={i}>Day {item.number}{item.date ? ` · ${item.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}{item.day.report?.filed ? " ✓" : ""}</option>)}
        </select>
        <PdfButton target={page} fileName={`${title} - Production Report Day ${day.dayNumber}.pdf`} title={`${title} — Production Report, Day ${day.dayNumber}`} onNotice={onNotice}/>
        <button className="secondary" onClick={() => page.current && printNode(page.current)}><Printer size={15}/> Print</button>
        <button className="secondary" onClick={() => void openExternal(`https://wa.me/?text=${encodeURIComponent(text())}`)}><MessageCircle size={15}/> Share to WhatsApp</button>
        <button className="secondary" onClick={() => void navigator.clipboard.writeText(text()).then(() => onNotice("Report copied."), () => onNotice("Couldn't copy; use Share to WhatsApp instead."))}><Copy size={15}/> Copy text</button>
      </div>
    </header>
    <div className="cs-body">
      <form className="cs-form" onSubmit={(event) => event.preventDefault()}>
        <fieldset><legend>Day {day.dayNumber} times</legend>
          <div className="cs-grid">{time("Crew call", "crewCall", callSheet.crewCall)}{time("First shot", "firstShot", callSheet.shootingCall)}{time("Lunch", "lunch", callSheet.lunch)}{time("Wrap", "wrap", callSheet.wrap)}</div>
        </fieldset>
        <fieldset><legend>Scenes</legend>
          {day.scenes.map((scene) => <div key={scene.sceneId} className="pr-scene">
            <div className="pr-scene-head"><b>{scene.number}</b><span>{scene.heading}</span><small>{pages(scene.eighths)} pg{scene.shots ? ` · ${scene.shotsDone}/${scene.shots} shots` : ""}</small></div>
            <div className="pr-status" role="radiogroup" aria-label={`Scene ${scene.number} status`}>
              {STATUSES.map((status) => <button key={status} type="button" role="radio" aria-checked={scene.status === status} disabled={readOnly} className={`pr-${status} ${scene.status === status ? "active" : ""}`}
                onClick={() => onChange(withSceneStatus(current, dayId, scene.sceneId, scene.status === status ? undefined : status))}>{STATUS_LABEL[status]}</button>)}
            </div>
            {scene.status && scene.status !== "complete" && <input className="pr-note" aria-label={`Why scene ${scene.number} wasn't finished`} placeholder="Why? (e.g. lost the light, actor late)" value={scene.note ?? ""} disabled={readOnly}
              onChange={(event) => onChange(withSceneNote(current, dayId, scene.sceneId, event.target.value))}/>}
          </div>)}
          {!readOnly && unfinished > 0 && <div className="pr-carry">
            <button type="button" className="secondary" onClick={() => carry("next")}><CalendarArrowDown size={15}/> Move {unfinished} unfinished to Day {day.dayNumber + 1}</button>
            <button type="button" className="secondary" onClick={() => carry("unscheduled")}><Undo2 size={15}/> Back to Unscheduled</button>
          </div>}
        </fieldset>
        <fieldset><legend>Notes</legend>
          <textarea rows={3} aria-label="Report notes" value={report.notes ?? ""} disabled={readOnly} placeholder="Delays, incidents, equipment, anything the producer should know." onChange={(event) => onChange(withReport(current, dayId, { notes: event.target.value || undefined }))}/>
        </fieldset>
        <label className="pr-filed"><input type="checkbox" checked={Boolean(report.filed)} disabled={readOnly} onChange={(event) => onChange(withReport(current, dayId, { filed: event.target.checked || undefined }))}/>
          Day {day.dayNumber} is reported (counts towards the shoot's progress)</label>
      </form>
      <div className="cs-preview">
        <div className="pr-cards">
          <div className="pr-card"><span>Today</span><b>{pages(day.completed)} / {pages(day.planned)}</b><small>pages complete</small></div>
          <div className={`pr-card ${progress.difference < 0 ? "behind" : progress.difference > 0 ? "ahead" : ""}`}><span>Shoot to date</span><b>{progress.daysFiled ? differenceText(progress.difference) : "—"}</b><small>{progress.daysFiled} of {progress.daysScheduled} days reported</small></div>
          <div className="pr-card"><span>Shot</span><b>{pages(progress.shotEighths)} / {pages(progress.totalEighths)}</b><small>pages · {progress.scenesComplete}/{progress.scenesTotal} scenes</small><i className="pr-bar"><i style={{ width: `${percent}%` }}/></i></div>
          <div className="pr-card"><span>At this pace</span><b>{progress.daysNeeded !== undefined ? `${progress.daysNeeded} ${progress.daysNeeded === 1 ? "day" : "days"}` : "—"}</b><small>{progress.daysNeeded !== undefined ? `more needed · ${progress.daysScheduled - progress.daysFiled} scheduled` : "file a day to see"}</small></div>
        </div>
        <article ref={page} className="cs-page pr-page">
          <header className="cs-top"><div className="cs-left"><p>{current.production?.company}</p></div>
            <div className="cs-centre"><h1>{title}</h1><p className="cs-label">Production Report</p></div>
            <div className="cs-right"><p className="cs-dayof">Day {day.dayNumber} of {board.days.length}</p>{day.date && <p>{day.date}</p>}</div></header>
          <section className="cs-box"><p>{[["Crew call", report.crewCall], ["First shot", report.firstShot], ["Lunch", report.lunch], ["Wrap", report.wrap]].filter(([, value]) => value).map(([label, value]) => `${label} ${value}`).join(" · ") || "Times not recorded"}</p></section>
          <table className="cs-table"><thead><tr><th>Sc.</th><th>Set / description</th><th>Pages</th><th>Shots</th><th>Status</th></tr></thead><tbody>
            {day.scenes.map((scene) => <tr key={scene.sceneId}><td>{scene.number}</td><td><b>{scene.heading}</b>{scene.note && <small>{scene.note}</small>}</td><td>{pages(scene.eighths)}</td><td>{scene.shots ? `${scene.shotsDone}/${scene.shots}` : ""}</td><td>{scene.status ? STATUS_LABEL[scene.status] : "—"}</td></tr>)}
            <tr className="cs-total"><td/><td>Complete today</td><td>{pages(day.completed)} of {pages(day.planned)}</td><td>{day.shots ? `${day.shotsDone}/${day.shots}` : ""}</td><td/></tr>
          </tbody></table>
          <section className="cs-box cs-needs"><h2>Shoot to date</h2>
            <p>{pages(progress.shotEighths)} of {pages(progress.totalEighths)} pages shot ({progress.scenesComplete} of {progress.scenesTotal} scenes) · {progress.daysFiled ? differenceText(progress.difference) : "no days reported yet"}</p>
            {progress.daysNeeded !== undefined && <p>At the pace so far, about {progress.daysNeeded} more shoot {progress.daysNeeded === 1 ? "day" : "days"} (scheduled: {progress.daysScheduled - progress.daysFiled}).</p>}
          </section>
          {report.notes && <section className="cs-box"><h2>Notes</h2><p className="cs-pre">{report.notes}</p></section>}
        </article>
      </div>
    </div>
  </section>;
}
