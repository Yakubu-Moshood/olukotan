import { Download, MessageCircle, Phone, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { SceneBreakdown } from "../lib/breakdown";
import { addCrew, DEFAULT_COUNTRY_CODE, DEPARTMENTS, removeCrew, updateCrew, whatsappNumber } from "../lib/contacts";
import { buildBoard, emptySchedule } from "../lib/schedule";
import { openExternal } from "../platform";
import type { Schedule } from "../types";

/** Production → Contacts: actors for each character, and the crew list. Feeds the call sheets. */
export function ContactsView({ sheets, schedule, onChange, onExport, readOnly }: {
  sheets: SceneBreakdown[]; schedule?: Schedule; onChange(schedule: Schedule): void; onExport(): void; readOnly?: boolean;
}) {
  const current = schedule ?? emptySchedule();
  const board = useMemo(() => buildBoard(sheets, schedule), [sheets, schedule]);
  const [tab, setTab] = useState<"cast" | "crew">("cast");
  const code = current.production?.countryCode || DEFAULT_COUNTRY_CODE;
  // Kept in the order added here (sorting while typing would move the row being edited).
  const crew = current.crew ?? [];
  const setActor = (key: string, patch: Record<string, string | undefined>) => onChange({ ...current, actors: { ...current.actors, [key]: { ...current.actors?.[key], ...patch } } });
  const reach = (phone?: string) => { const number = whatsappNumber(phone, code); return number ? <span className="ct-reach">
    <button type="button" className="icon-button" title="Message on WhatsApp" aria-label="Message on WhatsApp" onClick={() => void openExternal(`https://wa.me/${number}`)}><MessageCircle size={15}/></button>
    <a className="icon-button" href={`tel:+${number}`} title="Call" aria-label="Call"><Phone size={15}/></a>
  </span> : null; };
  const castFilled = board.castList.filter((row) => current.actors?.[row.name.toLocaleUpperCase("en-GB")]?.actor).length;

  return <section className="callsheet-view contacts-view" aria-label="Contacts">
    <header className="bd-header">
      <div><h2>Contacts</h2><p>{castFilled} of {board.castList.length} roles cast · {crew.length} crew · used on call sheets and for WhatsApp call times</p></div>
      <div className="bd-tabs">
        <button role="tab" aria-selected={tab === "cast"} className={tab === "cast" ? "active" : ""} onClick={() => setTab("cast")}>Cast</button>
        <button role="tab" aria-selected={tab === "crew"} className={tab === "crew" ? "active" : ""} onClick={() => setTab("crew")}>Crew</button>
        <label className="ct-code" title="Added to numbers that start with 0 when opening WhatsApp">Country code +<input value={current.production?.countryCode ?? ""} placeholder={DEFAULT_COUNTRY_CODE} inputMode="numeric" disabled={readOnly}
          onChange={(event) => onChange({ ...current, production: { ...current.production, countryCode: event.target.value.replace(/\D/gu, "") || undefined } })}/></label>
        <button className="secondary" onClick={onExport}><Download size={15}/> Export CSV</button>
      </div>
    </header>
    <div className="ct-body">
      {tab === "cast" ? <table className="ct-table ct-cast">
        <thead><tr><th>#</th><th>Character</th><th>Scenes</th><th>Actor</th><th>Phone</th><th>Email</th><th>Notes</th><th/></tr></thead>
        <tbody>{board.castList.map((row) => { const key = row.name.toLocaleUpperCase("en-GB"); const contact = current.actors?.[key] ?? {}; return <tr key={key}>
          <td>{row.number}</td><td className="ct-name">{row.name}</td><td>{row.scenes}</td>
          <td><input aria-label={`Actor playing ${row.name}`} placeholder="Actor" value={contact.actor ?? ""} disabled={readOnly} onChange={(event) => setActor(key, { actor: event.target.value || undefined })}/></td>
          <td><input aria-label={`Phone for ${row.name}`} placeholder="Phone" inputMode="tel" value={contact.phone ?? ""} disabled={readOnly} onChange={(event) => setActor(key, { phone: event.target.value || undefined })}/></td>
          <td><input aria-label={`Email for ${row.name}`} placeholder="Email" inputMode="email" value={contact.email ?? ""} disabled={readOnly} onChange={(event) => setActor(key, { email: event.target.value || undefined })}/></td>
          <td><input aria-label={`Notes for ${row.name}`} placeholder="Agent, availability…" value={contact.notes ?? ""} disabled={readOnly} onChange={(event) => setActor(key, { notes: event.target.value || undefined })}/></td>
          <td>{reach(contact.phone)}</td>
        </tr>; })}</tbody>
      </table> : <>
        <table className="ct-table">
          <thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Phone</th><th>Email</th><th>Notes</th><th/></tr></thead>
          <tbody>{crew.map((member) => <tr key={member.id}>
            <td><input aria-label="Crew name" placeholder="Name" value={member.name} disabled={readOnly} onChange={(event) => onChange(updateCrew(current, member.id, { name: event.target.value }))}/></td>
            <td><input aria-label={`Role of ${member.name || "crew member"}`} placeholder="e.g. DOP, Gaffer" list="ct-roles" value={member.role ?? ""} disabled={readOnly} onChange={(event) => onChange(updateCrew(current, member.id, { role: event.target.value || undefined }))}/></td>
            <td><select aria-label={`Department of ${member.name || "crew member"}`} value={member.department ?? ""} disabled={readOnly} onChange={(event) => onChange(updateCrew(current, member.id, { department: event.target.value || undefined }))}>
              <option value="">—</option>{DEPARTMENTS.map((department) => <option key={department}>{department}</option>)}</select></td>
            <td><input aria-label={`Phone for ${member.name || "crew member"}`} placeholder="Phone" inputMode="tel" value={member.phone ?? ""} disabled={readOnly} onChange={(event) => onChange(updateCrew(current, member.id, { phone: event.target.value || undefined }))}/></td>
            <td><input aria-label={`Email for ${member.name || "crew member"}`} placeholder="Email" inputMode="email" value={member.email ?? ""} disabled={readOnly} onChange={(event) => onChange(updateCrew(current, member.id, { email: event.target.value || undefined }))}/></td>
            <td><input aria-label={`Notes for ${member.name || "crew member"}`} placeholder="Notes" value={member.notes ?? ""} disabled={readOnly} onChange={(event) => onChange(updateCrew(current, member.id, { notes: event.target.value || undefined }))}/></td>
            <td>{reach(member.phone)}{!readOnly && <button type="button" className="icon-button" aria-label={`Remove ${member.name || "crew member"}`} title="Remove" onClick={() => onChange(removeCrew(current, member.id))}><Trash2 size={15}/></button>}</td>
          </tr>)}</tbody>
        </table>
        {!crew.length && <p className="bd-empty">No crew yet. Add the people who need call times: director, DOP, gaffer, sound, make-up, wardrobe, production manager…</p>}
        {!readOnly && <button className="primary ct-add" onClick={() => onChange(addCrew(current).schedule)}><Plus size={15}/> Add crew member</button>}
        <datalist id="ct-roles">{["Director", "Producer", "Production Manager", "1st AD", "2nd AD", "DOP", "Camera Operator", "Focus Puller", "Gaffer", "Grip", "Sound Recordist", "Boom Operator", "Art Director", "Props", "Costume Designer", "Make-up Artist", "Continuity", "Location Manager", "Driver", "Caterer", "Editor"].map((role) => <option key={role} value={role}/>)}</datalist>
      </>}
    </div>
  </section>;
}
