import { Copy, MessageCircle, Printer, Share2 } from "lucide-react";
import { useMemo, useRef, useState, type Ref } from "react";
import type { SceneBreakdown } from "../lib/breakdown";
import { callSheetData, callSheetText, withCallSheet, withCastTime, withCrewCall, type CallSheetData } from "../lib/call-sheet";
import { callMessage, whatsappLink, whatsappNumber } from "../lib/contacts";
import { buildBoard, emptySchedule } from "../lib/schedule";
import { formatEighths } from "../lib/scene-index";
import { printNode } from "../lib/print-node";
import { openExternal } from "../platform";
import { PdfButton } from "./PdfButton";
import type { CallSheetDay, CallSheetProduction, Schedule } from "../types";

export function CallSheetView({ sheets, schedule, title, onChange, onOpenStripboard, onOpenContacts, onNotice, readOnly }: {
  sheets: SceneBreakdown[]; schedule?: Schedule; title: string; onChange(schedule: Schedule): void; onOpenStripboard(): void; onOpenContacts(): void; onNotice(text: string): void; readOnly?: boolean;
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
  const setLocation = (set: string, patch: { address?: string; notes?: string }) => onChange({ ...current, locations: { ...current.locations, [set]: { ...current.locations?.[set], ...patch } } });
  const text = () => callSheetText(data, current.production);
  const whatsapp = () => void openExternal(`https://wa.me/?text=${encodeURIComponent(text())}`);
  const share = async () => { try { await navigator.share({ title: `${title} — Call Sheet Day ${data.dayNumber}`, text: text() }); } catch { /* cancelled */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(text()); onNotice("Call sheet copied. Paste it into WhatsApp, email or a text."); } catch { onNotice("Couldn't copy; use Share to WhatsApp instead."); } };
  const code = current.production?.countryCode;
  const send = (phone: string, name: string, role: string, times: [string, string | undefined][]) => {
    if (!whatsappNumber(phone, code)) { onNotice(`Add a phone number for ${name} in Contacts first.`); return; }
    void openExternal(whatsappLink(callMessage(title, board, current, index, { name, role, times }), phone, code));
  };
  const sendButton = (phone: string, name: string, role: string, times: [string, string | undefined][]) =>
    <button type="button" className="icon-button cs-send" disabled={!phone} title={phone ? `Send ${name} their call on WhatsApp` : "No phone number in Contacts"} aria-label={`Send ${name || role} their call on WhatsApp`} onClick={() => send(phone, name, role, times)}><MessageCircle size={15}/></button>;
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
        <PdfButton target={page} fileName={`${title} - Call Sheet Day ${data.dayNumber}.pdf`} title={`${title} — Call Sheet, Day ${data.dayNumber}`} onNotice={onNotice}/>
        <button className="secondary" onClick={() => page.current && printNode(page.current)}><Printer size={15}/> Print</button>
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
          {data.cast.length ? <table className="cs-cast-form"><thead><tr><th>#</th><th>Character</th><th>Pick-up</th><th>Make-up</th><th>On set</th><th/></tr></thead><tbody>
            {data.cast.map((row) => <tr key={row.key}>
              <td>{row.number}</td><td>{row.character}{row.actor && <small>{row.actor}</small>}</td>
              {(["pickup", "makeup", "onSet"] as const).map((key) => <td key={key}><input aria-label={`${key === "onSet" ? "On set" : key === "makeup" ? "Make-up" : "Pick-up"} for ${row.character}`} className="cs-time" value={row[key]} placeholder={key === "onSet" ? "On set" : key === "makeup" ? "Make-up" : "Pick-up"} disabled={readOnly}
                onChange={(event) => onChange(withCastTime(current, dayId, row.key, key, event.target.value))}/></td>)}
              <td>{sendButton(row.phone, row.actor || row.character, row.character, [["pick-up", row.pickup], ["make-up", row.makeup], ["on set", row.onSet]])}</td>
            </tr>)}
          </tbody></table> : <p className="bd-empty">No speaking cast in these scenes.</p>}
          <p className="cs-hint">Times are for this day only. The green button sends that person their call on WhatsApp. Actor names and phone numbers are in <button type="button" className="link-button" onClick={onOpenContacts}>Contacts</button>.</p>
        </fieldset>
        <fieldset><legend>Crew</legend>
          {data.crew.length ? <table className="cs-cast-form cs-crew-form"><tbody>{data.crew.map((member) => <tr key={member.id}>
            <td/><td>{member.role || member.department || "Crew"}<small>{member.name}</small></td>
            <td><input aria-label={`Call for ${member.name}`} className="cs-time" placeholder={data.info.crewCall || "Call"} value={data.info.crewCalls?.[member.id] ?? ""} disabled={readOnly} onChange={(event) => onChange(withCrewCall(current, dayId, member.id, event.target.value))}/></td>
            <td>{sendButton(member.phone, member.name, member.role || member.department, [["call", member.call]])}</td>
          </tr>)}</tbody></table> : <p className="bd-empty">No crew in Contacts yet.</p>}
          <p className="cs-hint">Everyone gets the crew call unless you give them their own. <button type="button" className="link-button" onClick={onOpenContacts}>Edit contacts</button></p>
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
    {data.crew.length > 0 && <table className="cs-table"><thead><tr><th>Role</th><th>Crew</th><th>Phone</th><th>Call</th></tr></thead><tbody>
      {data.crew.map((member) => <tr key={member.id}><td>{member.role || member.department}</td><td>{member.name}</td><td>{member.phone}</td><td>{member.call}</td></tr>)}
    </tbody></table>}
    {data.needs.length > 0 && <section className="cs-box cs-needs"><h2>Requirements</h2>{data.needs.map((need) => <p key={need.label}><b>{need.label}:</b> {need.items.join(", ")}</p>)}</section>}
    {(info.notes || production.safety) && <section className="cs-box">{info.notes && <><h2>Notes</h2><p className="cs-pre">{info.notes}</p></>}{production.safety && <><h2>Safety</h2><p className="cs-pre">{production.safety}</p></>}</section>}
    {production.contacts && <section className="cs-box"><h2>Contacts</h2><p className="cs-pre">{production.contacts}</p></section>}
    {data.advance && <section className="cs-box cs-advance"><h2>Advance schedule — Day {data.advance.dayNumber}{data.advance.date ? ` · ${data.advance.date}` : ""}</h2>
      <ul>{data.advance.scenes.map((scene) => <li key={scene.number + scene.heading}>Sc. {scene.number} · {scene.heading} · {scene.dayNight} · {scene.pages} pg</li>)}</ul></section>}
  </article>;
}
