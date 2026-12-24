import { useCallback, useEffect, useRef, useState } from "react";
import { CreateProjectDialog } from "./components/CreateProjectDialog";
import { Editor } from "./components/Editor";
import { Home } from "./components/Home";
import { ImportDialog } from "./components/ImportDialog";
import { RestoreBackupFileDialog } from "./components/RestoreBackupFileDialog";
import { SettingsDialog } from "./components/SettingsDialog";
import { HelpDialog } from "./components/dialogs/FileDialogs";
import { googleDrive } from "./google-drive";
import { appVersion, openExternal, platform, installUpdate, saveFileAs } from "./platform";
import { backupArchive, backupFileName } from "./lib/backup";
import { keepAsDraft } from "./lib/recovery";
import { checkForUpdate, updateNow, type UpdateInfo } from "./lib/updates";
import { migrateProjectData, type AppSettings, type ProjectData, type ProjectPayload, type RecentProject } from "./types";
import type { Stationery } from "./lib/stationery";
import { synchroniseSceneMetadata } from "./lib/screenplay-production";
import { parseFountain, serializeFountain } from "./lib/screenplay-elements";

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
  const dirtySinceRef = useRef(0);
  const projectDataRef = useRef<ProjectData>(migrateProjectData());

  const refresh = useCallback(async () => { try { setRecents(await platform.recents()); } catch { setRecents([]); } }, []);
  useEffect(() => { void refresh(); void platform.settings().then((value) => setSettings({ ...defaultSettings, ...value })).catch(() => undefined); }, [refresh]);

  const enterProject = (value: ProjectPayload, join?: string) => {
    setJoinCode(join); setEditorKey((key) => key + 1);
    setDirty(false); setMessage("");
    value.projectData = migrateProjectData(value.projectData);
    if (value.recovery) {
      const when = new Date(value.recovery.modifiedAt).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      if (window.confirm(`Olukotan found unsaved work from ${when}. Restore it now?\n\nIf you choose Cancel, it is kept in File → Drafts.`)) {
        value.screenplay = value.recovery.content;
        if (value.recovery.projectData) value.projectData = migrateProjectData(value.recovery.projectData);
        setDirty(true); setMessage("Recovered unsaved work");
      } else if (!value.readOnly) { value.projectData = keepAsDraft(value.recovery, value.projectData); setDirty(true); setMessage("Unsaved work kept in File → Drafts"); }
    } projectDataRef.current = value.projectData;
    setProject(value); setContent(value.screenplay); setCreateOpen(false);
  };

  const syncDrive = async () => {
    if (!settings.googleClientId) { setSettingsOpen(true); return; }
    setDriveBusy(true); setDriveMessage("Connecting securely…");
    try {
      const remoteProjects = await googleDrive.pull(settings.googleClientId); setDriveConnected(true);
      let added = 0, updated = 0, conflicts = 0;
      for (const remote of remoteProjects) {
        try {
          const local = await platform.openProject(remote.projectPath);
          if (local.screenplay === remote.screenplay) { await platform.importProject(remote); continue; }
          if (remote.modifiedAt > local.modifiedAt && window.confirm(`Google Drive has a newer copy of “${remote.manifest.title}”. Replace this device's offline copy?`)) {
            await platform.importProject(remote); updated++;
          } else conflicts++;
        } catch { await platform.importProject(remote); added++; }
      }
      await refresh(); setDriveMessage(remoteProjects.length ? `${added} added, ${updated} updated${conflicts ? `, ${conflicts} kept local` : ""}.` : "Connected. No Olukotan projects are in Drive yet.");
    } catch (reason) { setDriveMessage(errorText(reason)); }
    finally { setDriveBusy(false); }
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

  /** Saves the open project. Resolves true when saved (or nothing needed saving), false when the save failed. */
  const save = useCallback(async (): Promise<boolean> => {
    if (!project || !dirty || project.readOnly) return true;
    setSaving(true); setMessage("");
    try {
      const modifiedAt = await platform.save(project.projectPath, contentRef.current, project.modifiedAt, projectDataRef.current);
      let savedProject: ProjectPayload = { ...project, screenplay: contentRef.current, projectData: projectDataRef.current, modifiedAt, recovery: undefined,
        manifest: { ...project.manifest, updatedAt: new Date(modifiedAt).toISOString() } };
      setProject(savedProject); setDirty(false); setMessage(platform.kind === "web" ? "Saved offline on this device" : "Saved locally");
      if (platform.kind === "web" && settings.driveSyncEnabled && googleDrive.connected) {
        setMessage("Saved offline · Syncing to Drive…");
        try { savedProject = await googleDrive.push(settings.googleClientId, project, contentRef.current); await platform.importProject(savedProject); setProject(savedProject); setMessage("Saved offline and synced to Drive"); }
        catch (reason) { setMessage("Saved offline · Drive sync needs attention"); window.alert(errorText(reason)); }
      }
      void refresh();
      return true;
    } catch (reason) { setMessage("Save stopped"); window.alert(errorText(reason)); return false; }
    finally { setSaving(false); }
  }, [project, dirty, refresh, settings.driveSyncEnabled, settings.googleClientId]);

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
    }} content={content} dirty={dirty} saving={saving} message={message}
    onChange={(value) => { setContent(value); setDirty(true); setMessage(""); }} onSave={() => save()}
    onProjectDataChange={(value) => { projectDataRef.current = value; setProject((current) => current ? { ...current, projectData: value } : current); setDirty(true); setMessage(""); }}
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
