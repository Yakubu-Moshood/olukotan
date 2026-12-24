import { useState } from "react";
import { ChevronDown, ClipboardCheck, Globe2, PenLine, LayoutList, Send, Lightbulb, UsersRound, Clock3, FilePlus2, FolderOpen, HardDrive, HelpCircle, Import, LayoutDashboard, Pin, RotateCcw, Search, Settings, Trash2, X } from "lucide-react";
import type { RecentProject } from "../types";
import { CloudSyncPanel } from "./CloudSyncPanel";
import { Modal } from "./dialogs/Modal";

const TOP = 3;
const ALL_KEY = "olukotan-home-all-projects";
const opened = (iso: string) => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? "earlier" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); };
const labels: Record<string,string> = { local: "Local folder", "google-drive": "Google Drive", onedrive: "OneDrive", dropbox: "Dropbox", external: "External drive", unknown: "Unknown location" };

export function Home({ recents, onCreate, onCreateStory, onCreateIdea, onCreateCast, onCreateWorld, onCreateStructure, onCreatePitch, onCreateReview, onOpenProfolio, onImport, onRestore, onOpen, onOpenRecent, onOpenStoryWall, onRemove, onPin, onReveal, onSettings, onHelp, webMode, drive }: {
  /** Opens the Help guide (the same one as Help → Olukotan Help inside a project). */
  onHelp?(): void;
  recents: RecentProject[]; onCreate(): void; onImport(): void; /** Bring back a backup ZIP as a new project. */ onRestore(): void; onOpen(): void; onOpenRecent(path: string): void;
  /** New project that opens on its Story Wall; open a recent project on its Story Wall. */
  onCreateStory?(): void; onOpenStoryWall?(path: string): void;
  /** Profolio (Character Bible): start a new project on it, or open a project on it. */
  onCreateCast?(): void;
  /** Story Idea: start a new project on the idea page (the first stage). */
  onCreateIdea?(): void;
  /** Structure: start a new project on the beat sheet. */
  onCreateStructure?(): void;
  /** World: start a new project on the world (locations, rules, history). */
  onCreateWorld?(): void;
  /** Pitch Pack: start a new project on the pitch documents. */
  onCreatePitch?(): void;
  /** Review: open a project on the self-coverage screen. */
  onCreateReview?(): void; onOpenProfolio?(path: string): void;
  /** Desktop: takes the project off this list, its folder stays. Web and phone: deletes it from this device (asked first, below). */
  onRemove(id: string): void; onPin(item: RecentProject): void; /** Desktop: show the folder. Web and phone: download a backup ZIP. */ onReveal(path: string): Promise<boolean>; onSettings(): void;
  webMode: boolean; drive: { configured: boolean; connected: boolean; busy: boolean; message: string; onConnect(): void; onSync(): void };
}) {
  // Three projects as cards (pinned first, then most recently opened); every project in a searchable list that opens below.
  const sorted = [...recents].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""));
  const [showAll, setShowAll] = useState(() => { try { return localStorage.getItem(ALL_KEY) === "open"; } catch { return false; } });
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<RecentProject | null>(null);
  const [backedUp, setBackedUp] = useState(false);
  // On the web the list is the only home a project has, so taking it off the list means deleting it: always ask.
  const remove = (item: RecentProject) => { if (webMode) { setBackedUp(false); setDeleting(item); } else onRemove(item.projectId); };
  const removeTitle = webMode ? "Delete from this device…" : "Remove from recents (the files stay where they are)";
  const revealLabel = webMode ? "Back up" : "Reveal";
  return <main className="home">
    <header className="home-header"><div className="wordmark">OLUKOTAN</div><button className="icon-button" aria-label="Settings" onClick={onSettings}><Settings size={20}/></button></header>
    <section className="hero"><p className="eyebrow">Local-first writing studio</p><h1>Your stories.<br/><em>Your files.</em></h1><p>Write, organise and protect your work—without surrendering control of it.</p>
      <div className="hero-actions"><button className="primary large" onClick={onCreate}><FilePlus2 size={19}/> Create new project</button><button className="secondary large" onClick={onOpen}><FolderOpen size={19}/> {webMode ? "Open or sync project" : "Open project"}</button></div>
    </section>
    {(onCreateIdea || onCreateCast || onCreateStory) && <section className="stage-flow" aria-label="Start a story, step by step">
      <h3>Start a story, step by step</h3>
      <div className="stage-grid">
        {onCreateIdea && <button className="quick-card profolio-card" onClick={onCreateIdea}><Lightbulb/><span><b className="stage-num">1</b><strong>Story Idea</strong><small><em>Get it down, however messy</em></small></span></button>}
        {onCreateCast && <button className="quick-card profolio-card" onClick={onCreateCast}><UsersRound/><span><b className="stage-num">2</b><strong>Profolio <small className="pf-card-sub">(Character Bible)</small></strong><small><em>Build your characters here</em></small></span></button>}
        {onCreateWorld && <button className="quick-card profolio-card" onClick={onCreateWorld}><Globe2/><span><b className="stage-num">3</b><strong>World</strong><small><em>Build the world your story lives in</em></small></span></button>}
        {onCreateStructure && <button className="quick-card profolio-card" onClick={onCreateStructure}><LayoutList/><span><b className="stage-num">4</b><strong>Structure</strong><small><em>Find the shape of your story</em></small></span></button>}
        {onCreateStory && <button className="quick-card" onClick={onCreateStory}><LayoutDashboard/><span><b className="stage-num">5</b><strong>Story Wall</strong><small>Arrange the story in scene cards before the script</small></span></button>}
        <button className="quick-card profolio-card" onClick={onCreate}><PenLine/><span><b className="stage-num">6</b><strong>Script</strong><small><em>Write your screenplay</em></small></span></button>
        {onCreateReview && <button className="quick-card profolio-card" onClick={onCreateReview}><ClipboardCheck/><span><b className="stage-num">7</b><strong>Review</strong><small><em>See your script as a reader does</em></small></span></button>}
        {onCreatePitch && <button className="quick-card profolio-card" onClick={onCreatePitch}><Send/><span><b className="stage-num">8</b><strong>Pitch Pack</strong><small><em>Get it ready to send</em></small></span></button>}
      </div>
    </section>}
    <section className="quick-grid">
      <button className="quick-card" onClick={onImport}><Import/><span><strong>Import a screenplay</strong><small>Final Draft, Word, PDF or Fountain</small></span></button>
      <button className="quick-card" onClick={onRestore}><RotateCcw/><span><strong>Restore a backup</strong><small>From a ZIP made with File → Backup</small></span></button>
      <button className="quick-card" disabled={!onHelp} onClick={onHelp}><HelpCircle/><span><strong>Help and guides</strong><small>Read the included documentation</small></span></button>
    </section>
    {webMode && <CloudSyncPanel {...drive} onSettings={onSettings}/>} 
    <section className="recent-section"><div className="section-title"><div><p className="eyebrow">Continue writing</p><h2>Recent projects</h2></div><Clock3 size={21}/></div>
      {recents.length === 0 ? <div className="empty-state"><div className="empty-icon"><HardDrive/></div><h3>No recent projects yet</h3><p>Create a project or open an existing Olukotan folder. Nothing leaves this device unless you connect Drive.</p></div> :
      <>
      <div className="recent-grid">{sorted.slice(0, TOP).map((item) => <article className="project-card" key={item.projectId} onDoubleClick={() => onOpenRecent(item.path)}>
        <div className="project-card-top"><span className="storage-pill"><HardDrive size={13}/>{labels[item.storageMode] ?? "Folder"}</span><div className="card-menu"><button className="icon-button" title={item.pinned ? "Unpin" : "Pin"} onClick={() => onPin(item)}><Pin size={16} fill={item.pinned ? "currentColor" : "none"}/></button><button className="icon-button" title={removeTitle} aria-label={`${webMode ? "Delete" : "Remove"} ${item.title}${webMode ? " from this device" : " from recents"}`} onClick={() => remove(item)}>{webMode ? <Trash2 size={16}/> : <X size={17}/>}</button></div></div>
        <button className="card-main" onClick={() => onOpenRecent(item.path)}><h3>{item.title}</h3><p>{item.projectType.replaceAll("-", " ")}</p><small>{item.pageCount} {item.pageCount === 1 ? "page" : "pages"}</small></button>
        <div className="card-footer"><span title={item.path}>{item.path}</span>{onOpenProfolio && <button aria-label={`Open ${item.title} in Profolio`} onClick={() => onOpenProfolio(item.path)}>Profolio</button>}{onOpenStoryWall && <button aria-label={`Open ${item.title} on the Story Wall`} onClick={() => onOpenStoryWall(item.path)}>Story Wall</button>}<button onClick={() => void onReveal(item.path)}>{revealLabel}</button></div>
      </article>)}</div>
      {sorted.length > TOP && <div className="all-projects">
        <button className="all-projects-toggle" aria-expanded={showAll} onClick={() => { setShowAll(!showAll); try { localStorage.setItem(ALL_KEY, showAll ? "closed" : "open"); } catch { /* this session only */ } }}>
          All projects ({sorted.length}) <ChevronDown size={16} className={showAll ? "open" : ""}/></button>
        {showAll && <div className="all-projects-panel">
          <label className="all-projects-search"><Search size={15}/><input value={query} placeholder="Find a project" aria-label="Find a project" onChange={(event) => setQuery(event.target.value)}/>{query && <button className="icon-button" aria-label="Clear search" onClick={() => setQuery("")}><X size={14}/></button>}</label>
          <ul>{sorted.filter((item) => !query.trim() || item.title.toLowerCase().includes(query.trim().toLowerCase())).map((item) => <li key={item.projectId} className="project-row" onDoubleClick={() => onOpenRecent(item.path)}>
            <button className="project-row-main" onClick={() => onOpenRecent(item.path)} title={item.path}><b>{item.title}</b><small>{item.projectType.replaceAll("-", " ")} · {item.pageCount} {item.pageCount === 1 ? "page" : "pages"} · {labels[item.storageMode] ?? "Folder"} · opened {opened(item.lastOpenedAt)}</small></button>
            {onOpenProfolio && <button className="row-action" aria-label={`Open ${item.title} in Profolio`} onClick={() => onOpenProfolio(item.path)}>Profolio</button>}
            {onOpenStoryWall && <button className="row-action" aria-label={`Open ${item.title} on the Story Wall`} onClick={() => onOpenStoryWall(item.path)}>Story Wall</button>}
            <button className="row-action" onClick={() => void onReveal(item.path)}>{revealLabel}</button>
            <button className="icon-button" title={item.pinned ? "Unpin (pinned projects show as cards)" : "Pin (show as a card at the top)"} aria-label={`${item.pinned ? "Unpin" : "Pin"} ${item.title}`} onClick={() => onPin(item)}><Pin size={15} fill={item.pinned ? "currentColor" : "none"}/></button>
            <button className="icon-button" title={removeTitle} aria-label={`${webMode ? "Delete" : "Remove"} ${item.title}${webMode ? " from this device" : " from recents"}`} onClick={() => remove(item)}>{webMode ? <Trash2 size={15}/> : <X size={15}/>}</button>
          </li>)}</ul>
          {query.trim() && !sorted.some((item) => item.title.toLowerCase().includes(query.trim().toLowerCase())) && <p className="all-projects-empty">No project matches "{query.trim()}".</p>}
        </div>}
      </div>}
      </>}
    </section>
    {deleting && <Modal title={`Delete “${deleting.title}”?`} onClose={() => setDeleting(null)} width={460} footer={<>
      <button className="secondary" onClick={() => void onReveal(deleting.path).then(setBackedUp)}>{backedUp ? "Backup saved" : "Save a backup first"}</button><span style={{ flex: 1 }}/>
      <button className="secondary" onClick={() => setDeleting(null)}>Cancel</button>
      <button className="danger" onClick={() => { onRemove(deleting.projectId); setDeleting(null); }}>Delete</button></>}>
      <p>This deletes the script and all its planning from this device. It can't be undone.</p>
      <p className="hint">{deleting.storageMode === "google-drive" ? "The copy in your Google Drive is not deleted. It comes back here the next time you sync." : "This project has not been saved to Google Drive from this device."}</p>
    </Modal>}
    <footer className="home-footer"><span>The writer owns the files.</span><span>Works offline · No tracking</span></footer>
  </main>;
}

