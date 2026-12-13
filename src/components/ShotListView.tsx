import { ArrowDown, ArrowUp, Check, Copy, Download, ImagePlus, LayoutGrid, List, PenLine, Plus, Printer, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { printNode } from "../lib/print-node";
import type { SceneRow } from "../lib/scene-index";
import { addShot, duplicateShot, frameFromImage, LENSES, loadImage, moveShot, removeShot, SHOT_ANGLES, SHOT_MOVES, SHOT_SIZES, shotLabel, shotsFor, storyboardKb, updateShot } from "../lib/shots";
import type { Shot } from "../types";
import { SketchDialog } from "./dialogs/SketchDialog";
import { PdfButton } from "./PdfButton";

/** Shot list and storyboard: shots planned under each scene, as a list or as frames. */
export function ShotListView({ rows, shots, title, onChange, onJump, onExport, onNotice, readOnly }: {
  rows: SceneRow[]; title: string; shots?: Shot[]; onChange(shots: Shot[]): void; onJump(elementIndex: number): void; onExport(): void; onNotice(text: string): void; readOnly?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [mode, setMode] = useState<"list" | "board">("list");
  const [sketch, setSketch] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement>(null); const uploadFor = useRef<string | null>(null);
  const printable = useRef<HTMLDivElement>(null);
  const live = rows.filter((row) => !row.omitted);
  const scene = live[Math.min(selected, live.length - 1)];
  const sceneShots = scene ? shotsFor(shots, scene.sceneId) : [];
  const total = shots?.length ?? 0, kb = storyboardKb(shots);
  const withShots = useMemo(() => live.filter((row) => shotsFor(shots, row.sceneId).length), [live, shots]);

  if (!scene) return <section className="shotlist-view"><p className="bd-empty">Add a scene heading to start a shot list.</p></section>;
  const set = (id: string, patch: Partial<Shot>) => onChange(updateShot(shots, id, patch));
  const add = () => onChange(addShot(shots, scene.sceneId).shots);
  const pickPicture = (id: string) => { uploadFor.current = id; upload.current?.click(); };
  const onPicture = async (file?: File) => {
    const id = uploadFor.current; if (!file || !id) return;
    try {
      const url = URL.createObjectURL(file);
      try { set(id, { image: await frameFromImage(await loadImage(url)) }); } finally { URL.revokeObjectURL(url); }
    } catch (error) { onNotice(error instanceof Error ? error.message : String(error)); }
    if (upload.current) upload.current.value = "";
  };
  const sketchShot = sketch ? sceneShots.find((shot) => shot.id === sketch) ?? shots?.find((shot) => shot.id === sketch) : undefined;
  const label = (index: number) => shotLabel(scene, index);
  const options = (id: string, list: string[]) => <datalist id={id}>{list.map((value) => <option key={value} value={value}/>)}</datalist>;

  const frame = (shot: Shot, index: number) => <figure className="sl-frame">
    {shot.image ? <img src={shot.image} alt={`Storyboard frame for shot ${label(index)}`}/> : <div className="sl-blank">No frame yet</div>}
    {!readOnly && <div className="sl-frame-actions">
      <button type="button" className="icon-button" onClick={() => setSketch(shot.id)} title="Draw a sketch" aria-label={`Sketch shot ${label(index)}`}><PenLine size={15}/></button>
      <button type="button" className="icon-button" onClick={() => pickPicture(shot.id)} title="Add a picture (photo, reference still)" aria-label={`Add a picture to shot ${label(index)}`}><ImagePlus size={15}/></button>
      {shot.image && <button type="button" className="icon-button" onClick={() => set(shot.id, { image: undefined })} title="Remove the frame" aria-label={`Remove the frame from shot ${label(index)}`}><X size={15}/></button>}
    </div>}
  </figure>;

  const tools = (shot: Shot, index: number) => !readOnly && <span className="sl-shot-tools">
    <button type="button" className={`icon-button ${shot.done ? "done" : ""}`} aria-pressed={Boolean(shot.done)} title={shot.done ? "Shot (got it)" : "Mark as shot"} aria-label={`Mark shot ${label(index)} as shot`} onClick={() => set(shot.id, { done: !shot.done })}><Check size={15}/></button>
    <button type="button" className="icon-button" title="Move earlier" aria-label={`Move shot ${label(index)} earlier`} disabled={index === 0} onClick={() => onChange(moveShot(shots, shot.id, -1))}><ArrowUp size={15}/></button>
    <button type="button" className="icon-button" title="Move later" aria-label={`Move shot ${label(index)} later`} disabled={index === sceneShots.length - 1} onClick={() => onChange(moveShot(shots, shot.id, 1))}><ArrowDown size={15}/></button>
    <button type="button" className="icon-button" title="Duplicate" aria-label={`Duplicate shot ${label(index)}`} onClick={() => onChange(duplicateShot(shots, shot.id).shots)}><Copy size={15}/></button>
    <button type="button" className="icon-button" title="Delete" aria-label={`Delete shot ${label(index)}`} onClick={() => onChange(removeShot(shots, shot.id))}><Trash2 size={15}/></button>
  </span>;

  return <section className="shotlist-view" aria-label="Shot list">
    <header className="bd-header">
      <div><h2>Shot List</h2><p>{total} {total === 1 ? "shot" : "shots"} in {withShots.length} {withShots.length === 1 ? "scene" : "scenes"}{kb ? ` · storyboard ${kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`}` : ""}</p></div>
      <div className="bd-tabs">
        <button role="tab" aria-selected={mode === "list"} className={mode === "list" ? "active" : ""} onClick={() => setMode("list")}><List size={15}/> List</button>
        <button role="tab" aria-selected={mode === "board"} className={mode === "board" ? "active" : ""} onClick={() => setMode("board")}><LayoutGrid size={15}/> Storyboard</button>
        <PdfButton target={printable} disabled={!total} fileName={`${title} - Storyboard.pdf`} title={`${title} — Storyboard`} onNotice={onNotice}/>
        <button className="secondary" disabled={!total} onClick={() => printable.current && printNode(printable.current)}><Printer size={15}/> Print</button>
        <button className="secondary" disabled={!total} onClick={onExport}><Download size={15}/> Export CSV</button>
      </div>
    </header>
    <div className="bd-body">
      <nav className="bd-scenes" aria-label="Scenes">
        {live.map((row, index) => { const count = shotsFor(shots, row.sceneId).length; return <button key={row.sceneId} className={`bd-scene ${index === selected ? "active" : ""} ${row.intExt?.startsWith("EXT") ? "ext" : "int"} ${/NIGHT|EVENING|DUSK/iu.test(row.timeOfDay ?? "") ? "night" : "day"}`} onClick={() => setSelected(index)}>
          <b>{row.number ?? row.ordinal}</b><span>{row.heading}</span><small>{row.length ? `${row.length} pg · ` : ""}{count ? `${count} ${count === 1 ? "shot" : "shots"}` : "no shots"}</small>
        </button>; })}
      </nav>
      <article className="sl-scene">
        <header className="sl-scene-head">
          <div className="bd-sheet-title"><span className="bd-number">{scene.number ?? scene.ordinal}</span><h3>{scene.heading}</h3></div>
          {scene.summary && <p className="bd-summary">{scene.summary}</p>}
          <div className="sl-scene-actions">
            <button className="secondary" onClick={() => onJump(scene.elementIndex)}>Go to scene</button>
            {!readOnly && <button className="primary" onClick={add}><Plus size={15}/> Add shot</button>}
          </div>
        </header>
        {!sceneShots.length ? <p className="bd-empty">No shots planned for this scene yet.{!readOnly && " Press Add shot, then choose the size, angle and movement and describe what we see."}</p>
          : mode === "list" ? <ol className="sl-list">
            {sceneShots.map((shot, index) => <li key={shot.id} className={`sl-shot ${shot.done ? "is-done" : ""}`}>
              <div className="sl-shot-head"><b className="sl-label">{label(index)}</b>{tools(shot, index)}</div>
              <div className="sl-shot-body">
                {frame(shot, index)}
                <div className="sl-fields">
                  <label>Size<input list="sl-sizes" value={shot.size ?? ""} disabled={readOnly} onChange={(event) => set(shot.id, { size: event.target.value || undefined })}/></label>
                  <label>Angle<input list="sl-angles" value={shot.angle ?? ""} disabled={readOnly} onChange={(event) => set(shot.id, { angle: event.target.value || undefined })}/></label>
                  <label>Movement<input list="sl-moves" value={shot.movement ?? ""} disabled={readOnly} onChange={(event) => set(shot.id, { movement: event.target.value || undefined })}/></label>
                  <label>Lens<input list="sl-lenses" value={shot.lens ?? ""} disabled={readOnly} onChange={(event) => set(shot.id, { lens: event.target.value || undefined })}/></label>
                  <label className="wide">What we see<textarea rows={2} value={shot.description ?? ""} disabled={readOnly} placeholder="e.g. Abayomi turns from the window as the ambulance doors slam." onChange={(event) => set(shot.id, { description: event.target.value || undefined })}/></label>
                  <label>Cast<input list={`sl-cast-${scene.sceneId}`} value={shot.cast ?? ""} disabled={readOnly} onChange={(event) => set(shot.id, { cast: event.target.value || undefined })}/></label>
                  <label>Equipment<input value={shot.equipment ?? ""} disabled={readOnly} placeholder="Gimbal, slider…" onChange={(event) => set(shot.id, { equipment: event.target.value || undefined })}/></label>
                  <label className="wide">Notes<input value={shot.notes ?? ""} disabled={readOnly} onChange={(event) => set(shot.id, { notes: event.target.value || undefined })}/></label>
                </div>
              </div>
            </li>)}
          </ol>
          : <div className="sl-board">
            {sceneShots.map((shot, index) => <div key={shot.id} className={`sl-card ${shot.done ? "is-done" : ""}`}>
              <div className="sl-shot-head"><b className="sl-label">{label(index)}</b><span className="sl-spec">{[shot.size, shot.angle, shot.movement, shot.lens].filter(Boolean).join(" · ")}</span></div>
              {frame(shot, index)}
              <p>{shot.description || <em>No description</em>}</p>
            </div>)}
          </div>}
        {options("sl-sizes", SHOT_SIZES)}{options("sl-angles", SHOT_ANGLES)}{options("sl-moves", SHOT_MOVES)}{options("sl-lenses", LENSES)}{options(`sl-cast-${scene.sceneId}`, scene.characters)}
      </article>
    </div>
    <input ref={upload} type="file" accept="image/*" hidden onChange={(event) => void onPicture(event.target.files?.[0])}/>
    {sketchShot && <SketchDialog title={label(Math.max(0, sceneShots.findIndex((shot) => shot.id === sketchShot.id)))} image={sketchShot.image}
      onSave={(image) => { set(sketchShot.id, { image }); setSketch(null); }} onClose={() => setSketch(null)}/>}
    <div ref={printable} className="sl-print" aria-hidden="true">
      <h1 className="sl-print-title">{title} — Storyboard</h1>
      {withShots.map((row) => <section key={row.sceneId} className="sl-print-scene">
        <h2>{row.number ?? row.ordinal}. {row.heading}</h2>
        <div className="sl-print-grid">{shotsFor(shots, row.sceneId).map((shot, index) => <div key={shot.id} className="sl-print-card">
          {shot.image ? <img src={shot.image} alt=""/> : <div className="sl-blank"/>}
          <p><b>{shotLabel(row, index)}</b> {[shot.size, shot.angle, shot.movement, shot.lens].filter(Boolean).join(" · ")}</p>
          {shot.description && <p>{shot.description}</p>}
          {shot.notes && <p className="sl-print-notes">{shot.notes}</p>}
        </div>)}</div>
      </section>)}
    </div>
  </section>;
}
