import { Copy, MessageCircle, Printer, Share2 } from "lucide-react";
import { useMemo, useRef, useState, type Ref } from "react";
import type { SceneBreakdown } from "../lib/breakdown";
import { callSheetData, callSheetText, withCallSheet, withCastTime, type CallSheetData } from "../lib/call-sheet";
import { buildBoard, emptySchedule } from "../lib/schedule";
import { formatEighths } from "../lib/scene-index";
import { openExternal } from "../platform";
import type { CallSheetDay, CallSheetProduction, Schedule } from "../types";

/** Prints only the call sheet page (the system dialog also offers Save as PDF). */
function printNode(node: HTMLElement) {
  const root = document.createElement("div"); root.id = "cs-print-root"; root.append(node.cloneNode(true));
  const style = document.createElement("style");
  style.textContent = "@page { size: A4; margin: 10mm } @media print { body > *:not(#cs-print-root) { display: none !important } #cs-print-root { display: block !important } #cs-print-root .cs-page { box-shadow: none; margin: 0; width: auto; min-height: 0; padding: 0 } } #cs-print-root { display: none }";
  document.head.append(style); document.body.append(root);
  const cleanup = () => { root.remove(); style.remove(); window.removeEventListener("afterprint", cleanup); };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(cleanup, 60_000);
}

export function CallSheetView({ sheets, schedule, title, onChange, onOpenStripboard, onNotice, readOnly }: {
  sheets: SceneBreakdown[]; schedule?: Schedule; title: string; onChange(schedule: Schedule): void; onOpenStripboard(): void; onNotice(text: string): void; readOnly?: boolean;
}) {
  const current = schedule ?? emptySchedule();
  const board = useMemo(() => buildBoard(sheets, schedule), [sheets, schedule]);
  const [dayIndex, setDayIndex] = useState(0);
  const index = Math.min(dayIndex, Math.max(0, board.days.length - 1));
  const data = useMemo(() => callSheetData(title, board, current, index), [title, board, current, index]);
  const page = useRef<HTMLElement>(null);

  if (!board.days.length || !data) return <section className="callsheet-view"><div className="bd-header"><div><h2>Call Sheet</h2><p>Call sheets are made from shoot days.</p></div></div>
    <p className="bd-empty">There are no shoot days yet. Open the Stripboard, add shoot days (or press Auto-schedule), then come back here. <button className="secondary" onClick={onOpenStripboard}>Open Stripboard</button></p></section>;

  const dayId = board.days[index].day.id;
  const setDay = (patch: Partial<CallSheetDay>) => onChange(withCallSheet(current, dayId, patch));
  const setProduction = (patch: Partial<CallSheetProduction>) => onChange({ ...current, production: { ...current.production, ...patch } });
  const setActor = (key: string, patch: { actor?: string; phone?: string }) => onChange({ ...current, actors: { ...current.actors, [key]: { ...current.actors?.[key], ...patch } } });
  const setLocation = (set: string, patch: { address?: string; notes?: string }) => onChange({ ...current, locations: { ...current.locations, [set]: { ...current.locations?.[set], ...patch } } });
  const text = () => callSheetText(data, current.production);
  const whatsapp = () => void openExternal(`https://wa.me/?text=${encodeURIComponent(text())}`);
  const share = async () => { try { await navigator.share({ title: `${title} — Call Sheet Day ${data.dayNumber}`, text: text() }); } catch { /* cancelled */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(text()); onNotice("Call sheet copied. Paste it into WhatsApp, email or a text."); } catch { onNotice("Couldn't copy; use Share to WhatsApp instead."); } };
  const field = (label: string, key: keyof CallSheetDay, placeholder = "") => <label>{label}<input value={(data.info[key] as string) ?? ""} placeholder={placeholder} disabled={readOnly} onChange={(event) => setDay({ [key]: event.target.value || undefined })}/></label>;
  const prod = (label: string, key: keyof CallSheetProduction, area = false) => <label>{label}{area
    ? <textarea rows={3} value={current.production?.[key] ?? ""} disabled={readOnly} onChange={(event) => setProduction({ [key]: event.target.value || undefined })}/>
    : <input value={current.production?.[key] ?? ""} disabled={readOnly} onChange={(event) => setProduction({ [key]: event.target.value || undefined })}/>}</label>;

  return <section className="callsheet-view" aria-label="Call sheet">
    <header className="bd-header">
      <div><h2>Call Sheet</h2><p>Filled in from the stripboard and breakdown; add the times, addresses and actors below.</p></div>
      <div className="bd-tabs">
        <select aria-label="Shoot day" value={index} onChange={(event) => setDayIndex(Number(event.target.value))}>
          {board.days.map((day, i) => <option key={day.day.id} value={i}>Day {day.number}{day.date ? ` · ${day.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}</option>)}
        </select>
        <button className="secondary" onClick={() => page.current && printNode(page.current)}><Printer size={15}/> Print / Save PDF</button>
        <button className="secondary" onClick={whatsapp}><MessageCircle size={15}/> Share to WhatsApp</button>
        {typeof navigator.share === "function" && <button className="secondary" onClick={() => void share()}><Share2 size={15}/> Share…</button>}
        <button className="secondary" onClick={() => void copy()}><Copy size={15}/> Copy text</button>
      </div>
    </header>
    <div className="cs-body">
      <form className="cs-form" onSubmit={(event) => event.preventDefault()}>
        <fieldset><legend>Day {data.dayNumber} times</legend>
          <div className="cs-grid">{field("Crew call", "crewCall", "06:00")}{field("Shooting call", "shootingCall", "07:30")}{field("Lunch", "lunch", "13:00")}{field("Est. wrap", "wrap", "19:00")}
            {field("Weather", "weather", "Sunny, 31°C")}{field("Sunrise", "sunrise", "06:45")}{field("Sunset", "sunset", "18:50")}</div>
        </fieldset>
        <fieldset><legend>Cast</legend>
          {data.cast.length ? <table className="cs-cast-form"><thead><tr><th>#</th><th>Character</th><th>Actor</th><th>Phone</th><th>Pick-up</th><th>Make-up</th><th>On set</th></tr></thead><tbody>
            {data.cast.map((row) => <tr key={row.key}>
              <td>{row.number}</td><td>{row.character}</td>
              <td><input aria-label={`Actor playing ${row.character}`} value={row.actor} placeholder="Actor" disabled={readOnly} onChange={(event) => setActor(row.key, { actor: event.target.value || undefined })}/></td>
              <td><input aria-label={`Phone for ${row.character}`} value={row.phone} placeholder="Phone" disabled={readOnly} inputMode="tel" onChange={(event) => setActor(row.key, { phone: event.target.value || undefined })}/></td>
              {(["pickup", "makeup", "onSet"] as const).map((key) => <td key={key}><input aria-label={`${key === "onSet" ? "On set" : key === "makeup" ? "Make-up" : "Pick-up"} for ${row.character}`} className="cs-time" value={row[key]} placeholder={key === "onSet" ? "On set" : key === "makeup" ? "Make-up" : "Pick-up"} disabled={readOnly}
                onChange={(event) => onChange(withCastTime(current, dayId, row.key, key, event.target.value))}/></td>)}
            </tr>)}
          </tbody></table> : <p className="bd-empty">No speaking cast in these scenes.</p>}
          <p className="cs-hint">Actors and phone numbers are kept for every day; times are for this day only.</p>
        </fieldset>
        <fieldset><legend>Locations</legend>
          {data.locations.map((location) => <div key={location.set} className="cs-location"><b>{location.set}</b>
            <input aria-label={`Address for ${location.set}`} placeholder="Address" value={location.address} disabled={readOnly} onChange={(event) => setLocation(location.set, { address: event.target.value || undefined })}/>
            <input aria-label={`Notes for ${location.set}`} placeholder="Parking, gate, contact…" value={location.notes} disabled={readOnly} onChange={(event) => setLocation(location.set, { notes: event.target.value || undefined })}/>
          </div>)}
        </fieldset>
        <fieldset><legend>Notes for the day</legend>
          <textarea rows={3} aria-label="Notes for the day" value={data.info.notes ?? ""} disabled={readOnly} placeholder="e.g. Rain cover ready. Generator on site by 05:30." onChange={(event) => setDay({ notes: event.target.value || undefined })}/>
        </fieldset>
        <fieldset><legend>Production (every call sheet)</legend>
          <div className="cs-grid">{prod("Company", "company")}{prod("Director", "director")}{prod("Producer", "producer")}{prod("1st AD", "firstAd")}</div>
          {prod("Other contacts", "contacts", true)}{prod("Nearest hospital", "hospital")}{prod("Safety notes", "safety", true)}
        </fieldset>
      </form>
      <div className="cs-preview"><CallSheetPage ref={page} data={data} production={current.production ?? {}}/></div>
    </div>
  </section>;
}

function CallSheetPage({ data, production, ref }: { data: CallSheetData; production: CallSheetProduction; ref: Ref<HTMLElement> }) {
  const info = data.info;
  const times: [string, string | undefined][] = [["Crew call", info.crewCall], ["Shooting call", info.shootingCall], ["Lunch", info.lunch], ["Est. wrap", info.wrap]];
  return <article ref={ref} className="cs-page">
    <header className="cs-top">
      <div className="cs-left">
        {production.company && <p>{production.company}</p>}
        {production.director && <p>Director: <b>{production.director}</b></p>}
        {production.producer && <p>Producer: <b>{production.producer}</b></p>}
        {production.firstAd && <p>1st AD: <b>{production.firstAd}</b></p>}
      </div>
      <div className="cs-centre"><h1>{data.title}</h1><p className="cs-label">Call Sheet</p><p className="cs-call">{info.crewCall ? <>Crew call <b>{info.crewCall}</b></> : "Crew call —"}</p></div>
      <div className="cs-right"><p className="cs-dayof">Day {data.dayNumber} of {data.totalDays}</p>{data.date && <p>{data.date}</p>}
        {times.slice(1).map(([label, value]) => value ? <p key={label}>{label}: <b>{value}</b></p> : null)}
        {(info.weather || info.sunrise || info.sunset) && <p>{[info.weather, info.sunrise && `Sunrise ${info.sunrise}`, info.sunset && `Sunset ${info.sunset}`].filter(Boolean).join(" · ")}</p>}
      </div>
    </header>
    <section className="cs-box"><h2>Locations</h2>
      <ul>{data.locations.map((location) => <li key={location.set}><b>{location.set}</b>{location.address && <> — {location.address}</>}{location.notes && <em> ({location.notes})</em>}</li>)}</ul>
      {production.hospital && <p><b>Nearest hospital:</b> {production.hospital}</p>}
    </section>
    <table className="cs-table"><thead><tr><th>Sc.</th><th>Set / description</th><th>D/N</th><th>Story day</th><th>Pages</th><th>Cast</th></tr></thead><tbody>
      {data.scenes.map((scene) => <tr key={scene.number + scene.heading}><td>{scene.number}</td><td><b>{scene.heading}</b>{scene.summary && <small>{scene.summary}</small>}</td><td>{scene.dayNight}</td><td>{scene.storyDay}</td><td>{scene.pages}</td><td>{scene.cast.join(", ")}</td></tr>)}
      <tr className="cs-total"><td/><td>Total</td><td/><td/><td>{formatEighths(data.eighths) || "0"}</td><td/></tr>
    </tbody></table>
    {data.cast.length > 0 && <table className="cs-table"><thead><tr><th>#</th><th>Character</th><th>Cast</th><th>Phone</th><th>Pick-up</th><th>Make-up</th><th>On set</th></tr></thead><tbody>
      {data.cast.map((row) => <tr key={row.key}><td>{row.number}</td><td>{row.character}</td><td>{row.actor}</td><td>{row.phone}</td><td>{row.pickup}</td><td>{row.makeup}</td><td>{row.onSet}</td></tr>)}
    </tbody></table>}
    {data.needs.length > 0 && <section className="cs-box cs-needs"><h2>Requirements</h2>{data.needs.map((need) => <p key={need.label}><b>{need.label}:</b> {need.items.join(", ")}</p>)}</section>}
    {(info.notes || production.safety) && <section className="cs-box">{info.notes && <><h2>Notes</h2><p className="cs-pre">{info.notes}</p></>}{production.safety && <><h2>Safety</h2><p className="cs-pre">{production.safety}</p></>}</section>}
    {production.contacts && <section className="cs-box"><h2>Contacts</h2><p className="cs-pre">{production.contacts}</p></section>}
    {data.advance && <section className="cs-box cs-advance"><h2>Advance schedule — Day {data.advance.dayNumber}{data.advance.date ? ` · ${data.advance.date}` : ""}</h2>
      <ul>{data.advance.scenes.map((scene) => <li key={scene.number + scene.heading}>Sc. {scene.number} · {scene.heading} · {scene.dayNight} · {scene.pages} pg</li>)}</ul></section>}
  </article>;
}
