import { useEffect, useState } from "react";
import { Download, FolderOpen, RefreshCw, X } from "lucide-react";
import { appVersion, desktop, installUpdate, openExternal } from "../platform";
import { checkForUpdate, checkForWebUpdate, RELEASES_PAGE, updateNow, type UpdateInfo } from "../lib/updates";
import type { AppSettings } from "../types";

export function SettingsDialog({ initial, onClose, onSave, webMode }: { initial: AppSettings; onClose(): void; onSave(value: AppSettings): Promise<void>; webMode: boolean }) {
  const [value, setValue] = useState(initial); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const choose = async () => { const path = await desktop.chooseFolder("Choose the default project location"); if (path) setValue({ ...value, defaultProjectFolder: path }); };
  return <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <button className="icon-button modal-close" onClick={onClose} aria-label="Close"><X size={19}/></button><p className="eyebrow">Application</p><h2 id="settings-title">Settings</h2>
    <form onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(""); try { await onSave(value); } catch (reason) { setError(String(reason)); setBusy(false); } }}>
      <label>Default author<input value={value.defaultAuthor} onChange={(e) => setValue({ ...value, defaultAuthor: e.target.value })}/></label>
      <label>Default project location<div className="path-picker"><input readOnly value={value.defaultProjectFolder}/><button className="secondary" type="button" onClick={choose}><FolderOpen size={17}/> Choose</button></div></label>
      <div className="form-row"><label>Theme<select value={value.theme} onChange={(e) => setValue({ ...value, theme: e.target.value as AppSettings["theme"] })}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <label>Autosave delay (seconds)<input type="number" min="2" max="60" value={value.autosaveSeconds} onChange={(e) => setValue({ ...value, autosaveSeconds: Number(e.target.value) })}/></label></div>
      {webMode && <fieldset className="settings-group"><legend>Google Drive</legend><label>OAuth client ID<input value={value.googleClientId} onChange={(e) => setValue({ ...value, googleClientId: e.target.value })} placeholder="000000000000-example.apps.googleusercontent.com"/></label>
        <label className="check-label"><input type="checkbox" checked={value.driveSyncEnabled} onChange={(e) => setValue({ ...value, driveSyncEnabled: e.target.checked })}/><span>Enable explicit Google Drive sync</span></label>
        <p className="hint">Google asks you to allow access to your whole Drive, because that is how the phone finds projects your PC saved. Olukotan only opens and changes its own project folders. Your sign-in is kept in memory and never stored.</p></fieldset>}
      <UpdatesSection/>
      <p className="hint">Settings stay on this computer. Telemetry is not collected.</p>{error && <div className="error">{error}</div>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button></div>
    </form>
  </section></div>;
}


/** The web and phone app: which build this copy is, and whether a newer one is out. */
function WebUpdates() {
  const [state, setState] = useState<"idle" | "checking" | "latest" | "available" | "error">("idle");
  const check = async () => {
    setState("checking");
    try { setState(await checkForWebUpdate(__OLUKOTAN_BUILD__) ? "available" : "latest"); } catch { setState("error"); }
  };
  return <>
    <div className="settings-update"><span>This copy: <b>{new Date(__OLUKOTAN_BUILD__.time).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}</b> ({__OLUKOTAN_BUILD__.commit})</span>
      <button type="button" className="secondary" disabled={state === "checking"} onClick={() => void check()}><RefreshCw size={15}/> {state === "checking" ? "Checking…" : "Check for updates"}</button></div>
    {state === "latest" && <p className="hint" role="status">You have the latest version.</p>}
    {state === "available" && <div className="settings-update available" role="status"><span>A newer version is ready. Your projects are kept.</span><button type="button" className="primary" onClick={() => window.location.reload()}>Load it now</button></div>}
    {state === "error" && <p className="error" role="status">Couldn't check. Olukotan works offline, but checking for updates needs the internet.</p>}
    <p className="hint">The web and phone version updates by itself when you close it fully and open it again.</p>
  </>;
}

/** Shows the installed version and checks for a newer one: an installer on GitHub (desktop) or a newer release of the site (web and phone). */
function UpdatesSection() {
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  const [state, setState] = useState<"idle" | "checking" | "latest" | "available" | "error">("idle");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState("");
  useEffect(() => { void appVersion().then(setVersion).catch(() => setVersion(null)); }, []);
  const check = async () => {
    if (!version) return;
    setState("checking");
    try { const found = await checkForUpdate(version); setUpdate(found); setState(found ? "available" : "latest"); }
    catch { setState("error"); }
  };
  return <fieldset className="settings-group"><legend>Updates</legend>
    {version === undefined ? <p className="hint">Checking this copy's version…</p> : !version
      ? <WebUpdates/>
      : <>
        <div className="settings-update"><span>Installed: <b>Olukotan {version}</b></span>
          <button type="button" className="secondary" disabled={state === "checking"} onClick={() => void check()}><RefreshCw size={15}/> {state === "checking" ? "Checking…" : "Check for updates"}</button></div>
        {state === "latest" && <p className="hint" role="status">You have the latest version.</p>}
        {state === "available" && update && <div className="settings-update available" role="status"><span>{progress || <><b>Olukotan {update.version}</b> is available. Update now to download and install it; Olukotan restarts when it's done, and your scripts are kept.</>}</span>
          {!progress && <button type="button" className="primary" onClick={() => void updateNow(update, setProgress, { installUpdate, openExternal })}><Download size={15}/> Update now</button>}</div>}
        {state === "error" && <p className="error" role="status">Couldn't reach GitHub. Check your internet connection, or <button type="button" className="link-button" onClick={() => void openExternal(RELEASES_PAGE)}>open the releases page</button>.</p>}
        <p className="hint">A new version is usually ready about 4 minutes after a change is merged.</p>
      </>}
  </fieldset>;
}
