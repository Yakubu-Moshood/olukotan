import { useRef, useState } from "react";
import { AlertTriangle, ArchiveRestore, FolderOpen, X } from "lucide-react";
import { platform } from "../platform";
import { backupContents, readBackup, type Backup } from "../lib/backup";
import type { ProjectPayload } from "../types";

const day = (iso: string) => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }); };

/** Home → Restore a backup: choose a backup ZIP, see what is in it, and bring it back as a new project. Nothing is replaced. */
export function RestoreBackupFileDialog({ onClose, onRestored, defaultFolder }: { onClose(): void; onRestored(project: ProjectPayload): void; defaultFolder: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [title, setTitle] = useState("");
  const [folder, setFolder] = useState(defaultFolder);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const webMode = platform.kind === "web";

  const read = async (file?: File) => {
    if (!file) return;
    setError(""); setBackup(null);
    try {
      const found = await readBackup(new Uint8Array(await file.arrayBuffer()));
      setBackup(found); setTitle(`${found.manifest.title} (restored ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })})`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const restore = async () => {
    if (!backup) return;
    if (!folder) { setError("Choose where the restored project folder should be created."); return; }
    setBusy(true); setError("");
    try {
      const { manifest, screenplay, projectData } = backup;
      const created = await platform.createProject({ parentPath: folder, title: title.trim() || manifest.title, projectType: manifest.projectType, author: manifest.author });
      const modifiedAt = await platform.save(created.projectPath, screenplay, created.modifiedAt, projectData);
      onRestored({ ...created, screenplay, projectData, modifiedAt });
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setBusy(false); }
  };

  return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal import-dialog" role="dialog" aria-modal="true" aria-labelledby="restore-title" onMouseDown={(event) => event.stopPropagation()}>
    <button className="icon-button modal-close" onClick={onClose} aria-label="Close"><X size={19}/></button>
    <p className="eyebrow">Backup</p><h2 id="restore-title">Restore a backup</h2>
    <p className="modal-intro">Choose a ZIP made with File → Backup. It comes back as a new project, so nothing you have now is replaced.</p>
    <input ref={input} type="file" accept=".zip,application/zip" hidden aria-label="Backup file" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }}/>
    <button className={backup ? "secondary" : "primary"} onClick={() => input.current?.click()}><ArchiveRestore size={17}/> {backup ? "Choose another file" : "Choose backup…"}</button>
    {backup && <div className="import-preview">
      <dl><div><dt>Project</dt><dd>{backup.manifest.title}</dd></div>{day(backup.manifest.updatedAt) && <div><dt>Last saved</dt><dd>{day(backup.manifest.updatedAt)}</dd></div>}</dl>
      <p>{backupContents(backup).join(", ")}</p>
      {!backup.hasPlanning && <p className="import-warning"><AlertTriangle size={14}/> This backup holds only the script. It has no Story Idea, characters, Story Wall or other planning.</p>}
      <label>Project title<input value={title} onChange={(event) => setTitle(event.target.value)}/></label>
      {!webMode && <label>Project location<div className="path-picker"><input readOnly value={folder} placeholder="Choose a local or Google Drive folder"/><button type="button" className="secondary" onClick={async () => { const path = await platform.chooseFolder("Choose where to create the restored project"); if (path) setFolder(path); }}><FolderOpen size={17}/> Choose</button></div></label>}
    </div>}
    {error && <div className="error" role="alert">{error}</div>}
    <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!backup || busy} onClick={() => void restore()}>{busy ? "Restoring…" : "Restore as a new project"}</button></div>
  </section></div>;
}
