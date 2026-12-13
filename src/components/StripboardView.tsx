import { ArrowDown, ArrowUp, CalendarPlus, Download, Trash2, Undo2, Wand2 } from "lucide-react";
import { useMemo, useRef, useState, type DragEvent } from "react";
import type { SceneBreakdown } from "../lib/breakdown";
import { addShootDay, autoSchedule, buildBoard, DEFAULT_EIGHTHS_PER_DAY, emptySchedule, formatShootDate, moveShootDay, moveStrip, removeShootDay, type Strip } from "../lib/schedule";
import { formatEighths } from "../lib/scene-index";
import { shortStoryDay } from "../lib/story-days";
import { completedScenes } from "../lib/production-report";
import type { Schedule } from "../types";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Stripboard: a strip per scene, dragged into shoot days. Strip colours follow the usual board
 * convention: white INT day, yellow EXT day, blue INT night, green EXT night.
 */
export function StripboardView({ sheets, schedule, onChange, onJump, onExport, onClear, readOnly }: {
  sheets: SceneBreakdown[]; schedule?: Schedule; onChange(schedule: Schedule): void; onJump(elementIndex: number): void; onExport(): void;
  /** Asks before clearing; runs `clear` if the user agrees. */
  onClear(clear: () => void): void; readOnly?: boolean;
}) {
  const board = useMemo(() => buildBoard(sheets, schedule), [sheets, schedule]);
  const shot = useMemo(() => completedScenes(schedule), [schedule]);
  const current = schedule ?? emptySchedule();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  // The board keeps its own undo list, so a wrong drag or an auto-schedule can be taken back.
  const past = useRef<Schedule[]>([]); const [undoCount, setUndoCount] = useState(0);
  const change = (next: Schedule) => { past.current = [...past.current.slice(-49), current]; setUndoCount(past.current.length); onChange(next); };
  const undo = () => { const previous = past.current.pop(); setUndoCount(past.current.length); if (previous) onChange(previous); };
  const scheduledEighths = board.days.reduce((sum, day) => sum + day.eighths, 0);
  const castName = new Map(board.castList.map((row) => [row.number, row.name]));
  const dayChoices = board.days.map((day) => ({ id: day.day.id, label: `Day ${day.number}` }));

  const drop = (event: DragEvent, dayId: string | null, beforeSceneId: string | null) => {
    event.preventDefault(); event.stopPropagation();
    const sceneId = event.dataTransfer.getData("text/olukotan-scene") || dragging;
    setDragging(null); setOver(null);
    if (sceneId && sceneId !== beforeSceneId) change(moveStrip(current, sceneId, dayId, beforeSceneId));
  };
  const allowDrop = (key: string) => (event: DragEvent) => { if (readOnly) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; if (over !== key) setOver(key); };

  const strip = (item: Strip, dayId: string | null) => {
    const scene = item.sheet.scene;
    return <div key={item.sceneId} role="listitem" className={`strip ${item.ext ? "ext" : "int"} ${item.night ? "night" : "day"} ${dragging === item.sceneId ? "dragging" : ""} ${over === `s:${item.sceneId}` ? "drop-before" : ""} ${shot.has(item.sceneId) ? "is-shot" : ""}`}
      draggable={!readOnly} onDragStart={(event) => { event.dataTransfer.setData("text/olukotan-scene", item.sceneId); event.dataTransfer.effectAllowed = "move"; setDragging(item.sceneId); }}
      onDragEnd={() => { setDragging(null); setOver(null); }} onDragOver={allowDrop(`s:${item.sceneId}`)} onDrop={(event) => drop(event, dayId, item.sceneId)}>
      <b className="strip-number" title={shot.has(item.sceneId) ? "Shot (from the production report)" : undefined}>{shot.has(item.sceneId) && "✓ "}{scene.number ?? scene.ordinal}</b>
      <span className="strip-ie">{item.ext ? "EXT" : "INT"}<br/>{item.night ? "N" : "D"}</span>
      <span className="strip-set"><button className="link" title="Go to scene" onClick={() => onJump(scene.elementIndex)}>{scene.heading}</button>{scene.summary && <small>{scene.summary}</small>}</span>
      <span className="strip-day" title={item.sheet.storyDay?.label}>{item.sheet.storyDay ? shortStoryDay(item.sheet.storyDay.label) : ""}</span>
      <span className="strip-pages">{scene.length}</span>
      <span className="strip-cast" title={item.cast.map((n) => `${n}. ${castName.get(n)}`).join("\n")}>{item.cast.join(", ")}</span>
      {!readOnly && <select className="strip-move" aria-label={`Move scene ${scene.number ?? scene.ordinal} to`} value={dayId ?? ""} onChange={(event) => change(moveStrip(current, item.sceneId, event.target.value || null))}>
        <option value="">Unscheduled</option>
        {dayChoices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
      </select>}
    </div>;
  };

  return <section className="stripboard" aria-label="Stripboard">
    <header className="bd-header sb-header">
      <div><h2>Stripboard</h2><p>{board.days.length} shoot {board.days.length === 1 ? "day" : "days"} · {formatEighths(scheduledEighths) || "0"} pages scheduled · {board.unscheduled.length} {board.unscheduled.length === 1 ? "scene" : "scenes"} unscheduled</p></div>
      {!readOnly && <div className="sb-controls">
        <label>First day<input type="date" value={current.startDate ?? ""} onChange={(event) => change({ ...current, startDate: event.target.value || undefined })}/></label>
        <label>Pages a day<input type="number" min={1} max={20} step={0.5} value={(current.eighthsPerDay ?? DEFAULT_EIGHTHS_PER_DAY) / 8} onChange={(event) => { const pages = Number(event.target.value); if (pages > 0) change({ ...current, eighthsPerDay: Math.round(pages * 8) }); }}/></label>
        <fieldset className="sb-off"><legend>Days off</legend>{WEEKDAYS.map((name, index) => <label key={name} title={`No shooting on ${name}`}><input type="checkbox" checked={(current.daysOff ?? []).includes(index)}
          onChange={(event) => change({ ...current, daysOff: event.target.checked ? [...(current.daysOff ?? []), index] : (current.daysOff ?? []).filter((day) => day !== index) })}/>{name.charAt(0)}</label>)}</fieldset>
      </div>}
      <div className="bd-tabs">
        {!readOnly && <button className="secondary" onClick={() => change(addShootDay(current))}><CalendarPlus size={15}/> Add shoot day</button>}
        {!readOnly && <button className="secondary" disabled={!board.unscheduled.length} onClick={() => change(autoSchedule(current, board))} title="Put the unscheduled scenes into new shoot days, grouped by set"><Wand2 size={15}/> Auto-schedule</button>}
        {!readOnly && board.days.length > 0 && <button className="secondary" onClick={() => onClear(() => change({ ...current, days: [] }))}>Clear</button>}
        {!readOnly && <button className="secondary" disabled={!undoCount} onClick={undo} title="Undo the last change to the board"><Undo2 size={15}/> Undo board change</button>}
        <button className="secondary" onClick={onExport}><Download size={15}/> Export CSV</button>
      </div>
    </header>
    <div className="sb-body">
      <div className="sb-column sb-unscheduled" role="list" aria-label="Unscheduled scenes" onDragOver={allowDrop("unscheduled")} onDrop={(event) => drop(event, null, null)}>
        <h3>Unscheduled <small>{board.unscheduled.length}</small></h3>
        {board.unscheduled.map((item) => strip(item, null))}
        {!board.unscheduled.length && <p className="bd-empty">Every scene is on a shoot day.</p>}
      </div>
      <div className="sb-column sb-days">
        {!board.days.length && <p className="bd-empty">Add a shoot day and drag scenes onto it, or press Auto-schedule to group the scenes by set into days of about {formatEighths(current.eighthsPerDay ?? DEFAULT_EIGHTHS_PER_DAY)} pages.</p>}
        {board.days.map((day, index) => <div key={day.day.id} className={`sb-day ${over === `d:${day.day.id}` ? "drop-into" : ""}`} role="list" aria-label={`Shoot day ${day.number}`}
          onDragOver={allowDrop(`d:${day.day.id}`)} onDrop={(event) => drop(event, day.day.id, null)}>
          {day.strips.map((item) => strip(item, day.day.id))}
          {!day.strips.length && <p className="sb-drop-hint">Drag scenes here</p>}
          <div className={`day-break ${day.eighths > (current.eighthsPerDay ?? DEFAULT_EIGHTHS_PER_DAY) ? "over" : ""}`}>
            <b>End of Day {day.number}</b>{day.date && <span>{formatShootDate(day.date)}</span>}
            <span>{day.strips.length} {day.strips.length === 1 ? "scene" : "scenes"} · {formatEighths(day.eighths) || "0"} pg</span>
            {day.cast.length > 0 && <span title={day.cast.map((n) => `${n}. ${castName.get(n)}`).join("\n")}>Cast {day.cast.join(", ")}</span>}
            {!readOnly && <span className="day-actions">
              <button className="icon-button" aria-label={`Move day ${day.number} earlier`} disabled={index === 0} onClick={() => change(moveShootDay(current, day.day.id, -1))}><ArrowUp size={14}/></button>
              <button className="icon-button" aria-label={`Move day ${day.number} later`} disabled={index === board.days.length - 1} onClick={() => change(moveShootDay(current, day.day.id, 1))}><ArrowDown size={14}/></button>
              <button className="icon-button" aria-label={`Remove day ${day.number}`} title="Remove this day (its scenes go back to Unscheduled)" onClick={() => change(removeShootDay(current, day.day.id))}><Trash2 size={14}/></button>
            </span>}
          </div>
        </div>)}
      </div>
      <aside className="sb-column sb-cast" aria-label="Cast list">
        <h3>Cast</h3>
        <ol>{board.castList.map((row) => <li key={row.number} value={row.number}>{row.name} <small>{row.scenes}</small></li>)}</ol>
      </aside>
    </div>
  </section>;
}
