import { useCallback, useEffect, useRef, useState } from "react";
import { CreateProjectDialog } from "./components/CreateProjectDialog";
import { Editor } from "./components/Editor";
import { Home } from "./components/Home";
import { ImportDialog } from "./components/ImportDialog";
import { RestoreBackupFileDialog } from "./components/RestoreBackupFileDialog";
import { SettingsDialog } from "./components/SettingsDialog";
import { HelpDialog } from "./components/dialogs/FileDialogs";
import { googleDrive, SignedOutError } from "./google-drive";
import { reportText, syncAfterSave, syncEverything, type SaveSync } from "./lib/drive-sync";
import { holdProject } from "./lib/project-lock";
import { CHANGED_OUTSIDE, webDevice } from "./web-store";
import { appVersion, openExternal, platform, installUpdate, saveFileAs } from "./platform";
import { backupArchive, backupFileName } from "./lib/backup";
import { differs, keepAsDraft } from "./lib/recovery";
import { checkForUpdate, updateNow, type UpdateInfo } from "./lib/updates";
import { migrateProjectData, type AppSettings, type ProjectData, type ProjectPayload, type RecentProject } from "./types";
import type { Stationery } from "./lib/stationery";
import { synchroniseSceneMetadata } from "./lib/screenplay-production";
import { parseFountain, serializeFountain } from "./lib/screenplay-elements";

/** What the status bar says after a save, for each way the Drive side can turn out. */
const DRIVE_STATUS: Record<SaveSync, string> = {
  synced: "Saved and synced to Drive",
  "changed-elsewhere": "Saved on this device · Also changed in Drive: go to Home and tap Sync now to keep both",
  "not-in-drive": "Saved on this device · Not in Drive",
  waiting: "Saved on this device · Another device is still saving to Drive",
  trouble: "Saved on this device · Drive needs a look: go to Home and tap Sync now",
};
const defaultSettings: AppSettings = { defaultProjectFolder: "", defaultAuthor: "", theme: "system", autosaveSeconds: 5, googleClientId: "", driveSyncEnabled: false };
function errorText(reason: unknown) { return reason instanceof Error ? reason.message : String(reason); }

export default function App() {
  const [recents, setRecents] = useState<RecentProject[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  /** Where the next project opens: the script (default) or its Story Wall. */
  const [startView, setStartView] = useState<"script" | "storywall" | "profolio" | "idea" | "structure" | "pitch" | "world" | "review">("script");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [template, setTemplate] = useState<Stationery | null>(null);
  const [joinCode, setJoinCode] = useState<string | undefined>(undefined);
  const [editorKey, setEditorKey] = useState(0);
  const [settings, setSettings] = useState(defaultSettings);
  const [project, setProject] = useState<ProjectPayload | null>(null);
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveMessage, setDriveMessage] = useState("");
  const contentRef = useRef(content); contentRef.current = content;
  const projectRef = useRef(project); projectRef.current = project;
  const dirtyRef = useRef(false);
  const markDirty = (value: boolean) => { dirtyRef.current = value; setDirty(value); };
  /** What the files held when last opened or saved here, and the stamp that proves nobody has changed them since. */
  const lastSaved = useRef<{ content: string; data: ProjectData; stamp: number } | null>(null);
  const savingNow = useRef<Promise<boolean> | null>(null);
  const dirtySinceRef = useRef(0);
  const projectDataRef = useRef<ProjectData>(migrateProjectData());

  const refresh = useCallback(async () => { try { setRecents(await platform.recents()); } catch { setRecents([]); } }, []);
  useEffect(() => { void refresh(); void platform.settings().then((value) => setSettings({ ...defaultSettings, ...value })).catch(() => undefined); }, [refresh]);

  const enterProject = (value: ProjectPayload, join?: string, adjust?: (data: ProjectData) => ProjectData) => {
    setJoinCode(join); setEditorKey((key) => key + 1);
    markDirty(false); setMessage("");
    value.projectData = migrateProjectData(value.projectData);
    lastSaved.current = { content: value.screenplay, data: value.projectData, stamp: value.modifiedAt };
    if (adjust) { value.projectData = adjust(value.projectData); markDirty(true); }
    if (value.recovery) {
      const when = new Date(value.recovery.modifiedAt).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      if (window.confirm(`Olukotan found unsaved work from ${when}. Restore it now?\n\nIf you choose Cancel, it is kept in File → Drafts.`)) {
        value.screenplay = value.recovery.content;
        if (value.recovery.projectData) value.projectData = migrateProjectData(value.recovery.projectData);
        markDirty(true); setMessage("Recovered unsaved work");
      } else if (!value.readOnly) { value.projectData = keepAsDraft(value.recovery, value.projectData); markDirty(true); setMessage("Unsaved work kept in File → Drafts"); }
    } projectDataRef.current = value.projectData;
    contentRef.current = value.screenplay; setProject(value); setContent(value.screenplay); setCreateOpen(false);
  };

  const syncDrive = async () => {
    if (!settings.googleClientId) { setSettingsOpen(true); return; }
    setDriveBusy(true); setDriveMessage("Connecting securely…");
    try {
      await googleDrive.connect(settings.googleClientId); wasConnected.current = true; setDriveConnected(true); setDriveMessage("Comparing this device with Drive…");
      setDriveMessage(reportText(await syncEverything(webDevice, googleDrive,
        (title) => window.confirm(`“${title}” is no longer in your Google Drive. Send it there again?\n\nIf you choose Cancel, it stays on this device only.`))));
    } catch (reason) { driveTrouble(reason); }
    finally { setDriveBusy(false); await refresh(); }
  };
  /** Says what went wrong with Drive on the home screen. Work on this device is never affected. */
  const driveTrouble = (reason: unknown) => {
    if (reason instanceof SignedOutError) setDriveConnected(false);
    setDriveMessage(reason instanceof SignedOutError ? "Your Google sign-in has ended. Connect Drive again to carry on syncing. Your work is safe on this device." : errorText(reason));
  };
  /** After a save: sends the saved version to Drive in the background. Saves made meanwhile are sent together afterwards. */
  const wasConnected = useRef(false);
  const sending = useRef<{ again: boolean } | null>(null);
  const sendToDrive = async (id: string) => {
    if (sending.current) { sending.current.again = true; return; }
    const say = (text: string) => { if (projectRef.current?.manifest.projectId === id) setMessage(text); };
    const job = sending.current = { again: false };
    try {
      do { job.again = false; say("Saved on this device · Sending to Drive…"); say(DRIVE_STATUS[await syncAfterSave(webDevice, googleDrive, id)]); } while (job.again);
    } catch (reason) { driveTrouble(reason); say(reason instanceof SignedOutError ? "Saved on this device · Drive disconnected" : "Saved on this device · Couldn't reach Drive"); }
    finally { sending.current = null; }
  };

  const openFolder = async () => {
    if (platform.kind === "web") {
      if (!settings.driveSyncEnabled || !settings.googleClientId) { setSettingsOpen(true); return; }
      await syncDrive(); return;
    }
    try { const path = await platform.chooseFolder("Open an Olukotan project folder"); if (path) enterProject(await platform.openProject(path)); }
    catch (reason) { window.alert(errorText(reason)); }
  };
  const openRecent = async (path: string, view: "script" | "storywall" | "profolio" | "idea" | "structure" | "pitch" | "world" | "review" = "script") => { try { setStartView(view); enterProject(await platform.openProject(path)); } catch (reason) { window.alert(errorText(reason)); } };

  // Desktop: look for a newer installer once at start-up and offer it quietly.
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState("");
  useEffect(() => {
    void appVersion().then((version) => version ? checkForUpdate(version) : null).then(setUpdate).catch(() => undefined);
  }, []);

  /**
   * Somebody else saved this project while it was open here (another device through Drive for desktop, another window).
   * Theirs goes on screen, ours becomes a draft in it: nothing is overwritten. Returns false when it was a false alarm
   * (the files were touched, but hold what we last saved), so the save can simply go ahead.
   */
  const changedOutside = async (current: ProjectPayload): Promise<boolean> => {
    const theirs = await platform.openProject(current.projectPath), last = lastSaved.current;
    if (last && !differs({ content: last.content, projectData: last.data, modifiedAt: 0 }, theirs.screenplay, theirs.projectData)) { lastSaved.current = { ...last, stamp: theirs.modifiedAt }; return false; }
    const mine = { content: contentRef.current, projectData: projectDataRef.current, modifiedAt: Date.now() };
    await platform.writeVersion?.(current.projectPath, mine.content, mine.projectData, Math.max(1, settings.backupsToKeep ?? 20)).catch(() => undefined);
    enterProject({ ...theirs, recovery: undefined }, undefined, (data) => keepAsDraft(mine, data, "My version", "The project was changed on another device or in another window while this was being written."));
    window.alert(`“${current.manifest.title}” was changed on another device or in another window while it was open here.\n\nThat version is now on screen. Yours is safe in File → Drafts, as “My version”.`);
    return true;
  };

  const saveOnce = async (current: ProjectPayload): Promise<boolean> => {
    setSaving(true); setMessage("");
    try {
      const saved = { content: contentRef.current, data: projectDataRef.current };
      const store = () => platform.save(current.projectPath, saved.content, lastSaved.current?.stamp ?? current.modifiedAt, saved.data);
      let stamp: number;
      try { stamp = await store(); }
      catch (reason) {
        if (!errorText(reason).includes(CHANGED_OUTSIDE)) throw reason;
        if (await changedOutside(current)) return false;
        stamp = await store();
      }
      if (projectRef.current?.projectPath === current.projectPath) {
        lastSaved.current = { ...saved, stamp };
        const updatedAt = new Date().toISOString();
        setProject((now) => now?.projectPath === current.projectPath ? { ...now, modifiedAt: stamp, recovery: undefined, manifest: { ...now.manifest, updatedAt } } : now);
        // Words typed while the save was running are not in it: they stay unsaved, and the next save picks them up.
        if (contentRef.current === saved.content && projectDataRef.current === saved.data) markDirty(false); else dirtySinceRef.current = Date.now();
      }
      setMessage(platform.kind !== "web" ? "Saved locally" : wasConnected.current && !googleDrive.connected ? "Saved on this device · Drive disconnected" : "Saved on this device");
      if (platform.kind === "web" && settings.driveSyncEnabled && googleDrive.connected) void sendToDrive(current.manifest.projectId);
      void refresh();
      return true;
    } catch (reason) { setMessage("Save stopped"); window.alert(errorText(reason)); return false; }
    finally { setSaving(false); }
  };
  const saveOnceRef = useRef(saveOnce); saveOnceRef.current = saveOnce;
  /** Saves the open project, one save at a time. Resolves true when saved (or nothing needed saving), false when the save failed. */
  const save = useCallback(async (): Promise<boolean> => {
    while (savingNow.current) await savingNow.current;
    const current = projectRef.current;
    if (!current || !dirtyRef.current || current.readOnly) return true;
    const run = saveOnceRef.current(current); savingNow.current = run;
    try { return await run; } finally { savingNow.current = null; }
  }, []);

  useEffect(() => {
    if (!project || !dirty || project.readOnly) return;
    const recoveryTimer = window.setTimeout(() => { void platform.recover(project.projectPath, contentRef.current, projectDataRef.current).then(() => setMessage("Recovery copy updated"), () => undefined); }, 1500);
    // Save after a pause in typing, but never leave changes unsaved for more than 60 seconds.
    if (!dirtySinceRef.current) dirtySinceRef.current = Date.now();
    const deadline = Math.max(0, 60_000 - (Date.now() - dirtySinceRef.current));
    const saveTimer = window.setTimeout(() => { void save(); }, Math.min(settings.autosaveSeconds * 1000, deadline));
    return () => { clearTimeout(recoveryTimer); clearTimeout(saveTimer); };
  }, [content, dirty, project, save, settings.autosaveSeconds]);
  useEffect(() => { if (!dirty) dirtySinceRef.current = 0; }, [dirty]);

  // Web and phone: one tab writes at a time. A second one can read, so neither can save over the other.
  const openId = project?.manifest.projectId;
  useEffect(() => {
    if (!openId || platform.kind !== "web") return;
    let left = false, release: (() => void) | null = null;
    void (async () => {
      // The last screen, or a sync, may take a moment to let go.
      for (let attempt = 0; attempt < 6 && !left && !release; attempt++) { if (attempt) await new Promise((next) => setTimeout(next, 500)); release = await holdProject(openId); }
      if (left) release?.();
      else if (!release) setProject((now) => now?.manifest.projectId === openId ? { ...now, readOnly: true, readOnlyReason: "This project is open in another tab, or still syncing, so it can't be changed here. Close it there, then open it again from Home." } : now);
    })().catch(() => undefined);
    return () => { left = true; release?.(); };
  }, [openId]);

  // Automatic backups: a timed copy in the project's versions folder whenever the script has changed.
  const projectPath = project?.projectPath; const readOnly = project?.readOnly;
  useEffect(() => {
    if (!projectPath || readOnly || !platform.writeVersion) return;
    let last = contentRef.current, lastData = projectDataRef.current;
    const minutes = Math.max(1, settings.backupMinutes ?? 15);
    const timer = window.setInterval(() => {
      if (contentRef.current === last && projectDataRef.current === lastData) return; // planning counts as a change too
      last = contentRef.current; lastData = projectDataRef.current;
      void platform.writeVersion?.(projectPath, last, projectDataRef.current, Math.max(1, settings.backupsToKeep ?? 20)).catch(() => setMessage("Automatic backup couldn't be written"));
    }, minutes * 60_000);
    return () => clearInterval(timer);
  }, [projectPath, readOnly, settings.backupMinutes, settings.backupsToKeep]);

  useEffect(() => {
    // The editor's File menu also handles Ctrl+S; only act when nothing else has.
    const handler = (event: KeyboardEvent) => { if (event.defaultPrevented) return; if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void save(); } };
    window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler);
  }, [save]);

  const pickFolder = async (title: string) => platform.kind === "web" ? "This device" : (settings.defaultProjectFolder || await platform.chooseFolder(title));
  /** Creates a project from given content (template, Save As copy, shared session) and opens it. */
  const createWith = async (title: string, folder: string, screenplay: string, data: ProjectData, join?: string) => {
    const created = await platform.createProject({ parentPath: folder, title, projectType: project?.manifest.projectType ?? "feature-film", author: settings.defaultAuthor || project?.manifest.author || "" });
    const modifiedAt = await platform.save(created.projectPath, screenplay, created.modifiedAt, data);
    await refresh();
    enterProject({ ...created, screenplay, projectData: data, modifiedAt }, join);
  };
  const applyTemplate = async (value: ProjectPayload) => {
    if (!template) return enterProject(value);
    const data = migrateProjectData(value.projectData);
    if (template.elementStyles) data.elementStyles = template.elementStyles;
    if (template.sceneHeadingSpacing) data.screenplaySettings.pagination.sceneHeadingSpacing = template.sceneHeadingSpacing;
    const prepared = synchroniseSceneMetadata(parseFountain(`Title: ${value.manifest.title}\nAuthor: ${value.manifest.author}\n\n${template.fountain}`), data);
    const screenplay = serializeFountain(prepared.document);
    const modifiedAt = await platform.save(value.projectPath, screenplay, value.modifiedAt, prepared.projectData);
    setTemplate(null);
    enterProject({ ...value, screenplay, projectData: prepared.projectData, modifiedAt });
  };

  const updateToast = update && <div className="update-toast" role="status">
    <span>{updateStatus || `Olukotan ${update.version} is available.`}</span>
    {!updateStatus && <><button className="primary" onClick={() => {
      // Inside a project, save first: installing restarts the app.
      const go = () => void updateNow(update, setUpdateStatus, { installUpdate, openExternal }).then((result) => { if (result === "downloaded") window.setTimeout(() => { setUpdate(null); setUpdateStatus(""); }, 6000); });
      if (project && dirty) { void save().then((saved) => { if (saved) go(); }); } else go();
    }}>Update now</button>
    <button className="secondary" onClick={() => setUpdate(null)}>Later</button></>}
  </div>;

  if (project) return <><Editor key={editorKey} project={project} joinCode={joinCode} settings={settings} recents={recents} initialView={startView}
    onSettingsChange={async (value) => { await platform.saveSettings(value); setSettings(value); }}
    onNew={() => { setStartView("script"); setProject(null); setCreateOpen(true); }}
    onNewFromTemplate={(value) => { setStartView("script"); setTemplate(value); setProject(null); setCreateOpen(true); }}
    onOpen={() => { setProject(null); void openFolder(); }}
    onOpenRecent={(path) => void openRecent(path)}
    onSaveAs={async (title, folder, screenplay, data) => { await createWith(title, folder, screenplay, data); }}
    onRevert={() => { void platform.discardRecovery(project.projectPath); void platform.openProject(project.projectPath).then((value) => { value.recovery = undefined; enterProject(value); }); }}
    onExit={() => { setProject(null); void refresh(); }}
    onJoinSession={async (code) => {
      try { const folder = await pickFolder("Where should the shared script be kept?"); if (!folder) return; await createWith(`Shared script ${code}`, folder, "", migrateProjectData(), code); }
      catch (reason) { window.alert(errorText(reason)); }
    }} content={content} dirty={dirty && !project.readOnly} saving={saving} message={message}
    onChange={(value) => { contentRef.current = value; setContent(value); markDirty(true); setMessage(""); }} onSave={() => save()}
    onProjectDataChange={(value) => { projectDataRef.current = value; setProject((current) => current ? { ...current, projectData: value } : current); markDirty(true); setMessage(""); }}
    onExported={(entry) => { setProject((current) => current ? { ...current, manifest: { ...current.manifest, exportHistory: [...current.manifest.exportHistory, entry] } } : current); void platform.recordExport(project.projectPath, entry); setMessage(`Exported ${entry.format.toUpperCase()}`); }}
    onHome={(decided) => { if (decided || !dirty || window.confirm("Leave the editor? Your recovery copy will remain available.")) { setProject(null); void refresh(); } }}
    onReveal={() => void platform.reveal(project.projectPath)} />{updateToast}</>;

  const webMode = platform.kind === "web";
  /** Home → Back up (web and phone): the whole project as one ZIP that Restore a backup can bring back. */
  const backUp = async (path: string) => {
    try { const value = await platform.openProject(path); await saveFileAs(backupFileName(value.manifest.title), backupArchive(value.manifest, value.screenplay, migrateProjectData(value.projectData)), "ZIP archive", ["zip"]); return true; }
    catch (reason) { window.alert(errorText(reason)); return false; }
  };
  return <><Home recents={recents} onCreate={() => { setStartView("script"); setCreateOpen(true); }} onCreateStory={() => { setStartView("storywall"); setCreateOpen(true); }} onCreateIdea={() => { setStartView("idea"); setCreateOpen(true); }} onCreateCast={() => { setStartView("profolio"); setCreateOpen(true); }} onCreateWorld={() => { setStartView("world"); setCreateOpen(true); }} onCreateStructure={() => { setStartView("structure"); setCreateOpen(true); }} onCreatePitch={() => { setStartView("pitch"); setCreateOpen(true); }} onCreateReview={() => { setStartView("review"); setCreateOpen(true); }} onOpenProfolio={(path) => void openRecent(path, "profolio")} onImport={() => setImportOpen(true)} onOpen={() => void openFolder()} onOpenRecent={(path) => void openRecent(path)} onOpenStoryWall={(path) => void openRecent(path, "storywall")}
    onRemove={(id) => void platform.removeRecent(id).then(refresh)} onPin={(item) => void platform.pinRecent(item.projectId, !item.pinned).then(refresh)} onReveal={(path) => webMode ? backUp(path) : platform.reveal(path).then(() => true)} onRestore={() => setRestoreOpen(true)} onSettings={() => setSettingsOpen(true)} onHelp={() => setHelpOpen(true)} webMode={webMode}
    drive={{ configured: settings.driveSyncEnabled && Boolean(settings.googleClientId), connected: driveConnected, busy: driveBusy, message: driveMessage, onConnect: () => void syncDrive(), onSync: () => void syncDrive() }} />
    {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)}/>}
    {createOpen && <CreateProjectDialog onClose={() => { setCreateOpen(false); setTemplate(null); }} onCreated={(value) => void applyTemplate(value)} defaultAuthor={settings.defaultAuthor} defaultFolder={settings.defaultProjectFolder || (webMode ? "This device" : "")} webMode={webMode}/>} 
    {importOpen && <ImportDialog onClose={() => setImportOpen(false)} defaultAuthor={settings.defaultAuthor} defaultFolder={settings.defaultProjectFolder || (webMode ? "This device" : "")} onImported={(value) => { setImportOpen(false); enterProject(value); void refresh(); }}/>}
    {restoreOpen && <RestoreBackupFileDialog onClose={() => setRestoreOpen(false)} defaultFolder={settings.defaultProjectFolder || (webMode ? "This device" : "")} onRestored={(value) => { setRestoreOpen(false); setStartView("script"); enterProject(value); void refresh(); }}/>}
    {settingsOpen && <SettingsDialog initial={settings} onClose={() => setSettingsOpen(false)} webMode={webMode} onSave={async (value) => { await platform.saveSettings(value); setSettings(value); setSettingsOpen(false); }}/>}{updateToast}</>;
}
