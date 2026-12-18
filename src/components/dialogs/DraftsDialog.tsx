import { useEffect, useState } from "react";
import { Copy, Eye, FileDown, GitCompare, History, RotateCcw, Save, Trash2 } from "lucide-react";
import { DRAFT_NAMES, draftSizeKb, formatDraftDate, nextDraftName, uniqueName } from "../../lib/drafts";
import { parseFountain } from "../../lib/screenplay-elements";
import type { ProjectDraft } from "../../types";
import { Field, Modal } from "./Modal";

/**
 * File → Drafts…: the writer's named drafts. Save the whole project as a draft; view, compare, restore, copy to a new
 * project, save as PDF or delete. Restoring saves the current work as a draft first, so nothing is lost.
 */
export function DraftsDialog({ drafts, currentDraftId, onTitlePage, readOnly, canCopy, onSave, onView, onCompare, onRestore, onCopy, onPdf, onDelete, onClose }: {
  drafts: ProjectDraft[]; currentDraftId?: string; onTitlePage: boolean; readOnly: boolean; canCopy: boolean;
  onSave(name: string, note: string, titlePage: boolean): void; onView(draft: ProjectDraft): void; onCompare(draft: ProjectDraft): void;
  onRestore(draft: ProjectDraft, mode: "all" | "script"): void; onCopy(draft: ProjectDraft): void; onPdf(draft: ProjectDraft): void; onDelete(draft: ProjectDraft): void; onClose(): void;
}) {
  const [name, setName] = useState(() => nextDraftName(drafts));
  // After a draft is saved, suggest the next one ("Second Draft").
  useEffect(() => setName(nextDraftName(drafts)), [drafts.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [note, setNote] = useState("");
  const [titlePage, setTitlePage] = useState(onTitlePage);
  const [restoring, setRestoring] = useState<ProjectDraft | null>(null);
  const [deleting, setDeleting] = useState<ProjectDraft | null>(null);
  const list = [...drafts].reverse();
  const current = drafts.find((draft) => draft.id === currentDraftId);

  if (restoring) return <Modal title={`Restore "${restoring.name}"?`} eyebrow="Drafts" onClose={() => setRestoring(null)} width={520}
    footer={<><button className="secondary" onClick={() => setRestoring(null)}>Cancel</button>
      <button className="secondary" onClick={() => onRestore(restoring, "script")}>Just the script</button>
      <button className="primary" onClick={() => onRestore(restoring, "all")}><RotateCcw size={15}/> Restore everything</button></>}>
    <p>Your current work is saved as a draft first (<b>Before restoring {restoring.name}</b>), so nothing is lost.</p>
    <ul className="dr-list-plain">
      <li><b>Restore everything:</b> the script, Story Idea, Profolio, Structure, Story Wall, Pitch Pack and production plans go back to {formatDraftDate(restoring.createdAt)}. Your current pictures are kept.</li>
      <li><b>Just the script:</b> only the script goes back; everything else stays as it is now.</li>
    </ul>
  </Modal>;
  if (deleting) return <Modal title={`Delete "${deleting.name}"?`} eyebrow="Drafts" onClose={() => setDeleting(null)} width={460}
    footer={<><button className="secondary" onClick={() => setDeleting(null)}>Cancel</button><button className="primary danger" onClick={() => { onDelete(deleting); setDeleting(null); }}><Trash2 size={15}/> Delete draft</button></>}>
    <p>This draft from {formatDraftDate(deleting.createdAt)} is removed from the project. It can't be undone. Your current work isn't affected.</p>
  </Modal>;

  return <Modal title="Drafts" eyebrow="File" onClose={onClose} width={760} footer={<button className="secondary" onClick={onClose}>Close</button>}>
    <p className="hint">Drafts are your own milestones. Each one keeps the whole project (script, Story Idea, Profolio, Structure, Story Wall and Pitch Pack) inside this project file, so they go to Drive and backups too. For coloured revision pages on a shooting script, use Production → Revisions instead.</p>
    {!readOnly && <section className="dr-save">
      <h4><Save size={15}/> Save the current work as a draft</h4>
      <div className="dr-picks">{DRAFT_NAMES.map((item) => <button key={item} type="button" className={name === item ? "on" : ""} onClick={() => setName(item)}>{item}</button>)}</div>
      <div className="sw-two">
        <Field label="Name"><input aria-label="Draft name" value={name} onChange={(event) => setName(event.target.value)}/></Field>
        <Field label="Note (optional)"><input aria-label="Draft note" value={note} placeholder="e.g. After the producer's notes" onChange={(event) => setNote(event.target.value)}/></Field>
      </div>
      <label className="sw-check"><input type="checkbox" checked={titlePage} onChange={(event) => setTitlePage(event.target.checked)}/> Put the draft name and date on the title page</label>
      <button className="primary" disabled={!name.trim()} onClick={() => { onSave(uniqueName(name, drafts), note, titlePage); setNote(""); }}><Save size={15}/> Save draft</button>
    </section>}
    <h4 className="dr-heading">Saved drafts{drafts.length ? ` (${drafts.length})` : ""}{current && <span> · working on: <b>{current.name}</b></span>}</h4>
    {!list.length ? <p className="hint">No drafts yet. Save one above whenever you reach a milestone.</p>
      : <ul className="dr-list">{list.map((draft) => <li key={draft.id} className={draft.id === currentDraftId ? "current" : ""}>
        <div className="dr-info"><b>{draft.name}</b>{draft.id === currentDraftId && <em>current</em>}
          <small>{formatDraftDate(draft.createdAt)}, {new Date(draft.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · {draft.pages} {draft.pages === 1 ? "page" : "pages"} · {draft.words.toLocaleString()} words · {draftSizeKb(draft)} KB</small>
          {draft.note && <p>{draft.note}</p>}</div>
        <div className="dr-actions">
          <button className="secondary" onClick={() => onView(draft)}><Eye size={14}/> View</button>
          <button className="secondary" onClick={() => onCompare(draft)}><GitCompare size={14}/> Compare</button>
          {!readOnly && <button className="secondary" onClick={() => setRestoring(draft)}><History size={14}/> Restore…</button>}
          <button className="icon-button" title="Save this draft's script as PDF" aria-label={`Save ${draft.name} as PDF`} onClick={() => onPdf(draft)}><FileDown size={15}/></button>
          {canCopy && <button className="icon-button" title="Open this draft as a new project" aria-label={`Open ${draft.name} as a new project`} onClick={() => onCopy(draft)}><Copy size={15}/></button>}
          {!readOnly && <button className="icon-button" title="Delete draft" aria-label={`Delete ${draft.name}`} onClick={() => setDeleting(draft)}><Trash2 size={15}/></button>}
        </div>
      </li>)}</ul>}
  </Modal>;
}

/** A draft's script, read-only, in screenplay layout. */
export function DraftViewer({ draft, onClose }: { draft: ProjectDraft; onClose(): void }) {
  const doc = parseFountain(draft.screenplay);
  return <Modal title={draft.name} eyebrow={`Draft · ${formatDraftDate(draft.createdAt)} · read-only`} onClose={onClose} width={820} footer={<button className="secondary" onClick={onClose}>Close</button>}>
    <div className="dr-viewer">{doc.elements.map((element, index) => <p key={index} className={`dr-el dr-${element.type}`}>{element.text || "\u00a0"}</p>)}</div>
  </Modal>;
}
