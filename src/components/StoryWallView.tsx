import { ArrowDown, ArrowUp, BookOpenText, CheckSquare, MoreHorizontal, RotateCcw, Columns2, PanelLeftClose, PanelLeftOpen, Copy, Download, FileUp, Plus, Printer, Redo2, Search, Sparkles, StickyNote, Trash2, Undo2, Users, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent } from "react";
import { printNode } from "../lib/print-node";
import type { SceneRow } from "../lib/scene-index";
import { linkCardsToCharacter, unlinkedCardsFor,
  addArrangement, addCard, addCharacter, addContainer, addNote, activeArrangement, breakdownMarkdown, cardsFromScript, cardsIn, chronologyFor, cleanPrefix, combineCards, compareArrangements, createWall, deleteArrangement, deleteCard, demoWall, FORMATS, isNote, NOTE_COLOURS, notesFromBeats, renameArrangement, switchArrangement,
  bestSplit, fromPrototype, importEntries, moveInChronology, placeCard, splitEntries, SPLIT_LABELS, type SplitMode, placementOf, presentationOrder, pushHistory, redoWall, removeContainer, renameContainer, containersFor, containerKindName, containerLabel, setContainerTitle, STATUSES,
  undoWall, updateCard, updateCharacter, validateWall, type ImportEntry, type WallHistory, sectionsOf,
  clearScenes, hasScenes, numberScenes, sceneLabel, sceneOf, setScene,
  placedCounts, resetAll, resetContainer,
  swapCards,
  addNewCard,
  deleteCards, placeCards,
} from "../lib/story-wall";
import type { ProjectData, StoryStructure, ProfolioCharacter, Beat, StoryCardStatus, StoryWall, StoryWallCard, StoryWallCharacter } from "../types";
import { Field, Modal } from "./dialogs/Modal";
import { docxPlainText } from "../lib/docx-import";
import { addStoryPieces, piecesByParagraph, piecesWithAi, type StoryPiece } from "../lib/character-story";
import type { AiSettings } from "../lib/ai-breakdown";
import { styledChars } from "../lib/pagination";
import { beatChoices, beatTitle } from "../lib/structure";
import { RichTextArea } from "./RichTextArea";
import { EpisodeView } from "./EpisodeView";
import { EpisodeAiDialog, RoughCutDialog } from "./RoughCutDialog";
import { mainArrangementId, makeMain } from "../lib/story-wall";
import { cardFromGap, gapText, isGapNote, restoreOriginal } from "../lib/rough-cut";

type Dialog =
  | { kind: "character"; character?: StoryWallCharacter; reason?: string }
  | { kind: "import"; text: string; filename: string }
  | { kind: "combine"; card: StoryWallCard }
  | { kind: "breakdown" }
  | { kind: "delete"; card: StoryWallCard }
  | { kind: "container"; id?: string; name: string; title: string }
  | { kind: "restore"; wall: StoryWall; filename: string }
  | { kind: "arrangement"; mode: "new" | "duplicate" | "rename"; name: string }
  | { kind: "compare" }
  | { kind: "reset-all" }
  | { kind: "delete-many"; ids: string[] }
  | { kind: "character-story"; characterId: string }
  | { kind: "rough-cut" }
  | { kind: "episode-ai"; containerId: string }
  | null;

/**
 * View → Story Wall: character-led scene cards on episode or act columns. The wall is saved inside the
 * project (projectData.storyWall) through onChange; the demo wall lives only in this component.
 */
/** The single column of a character's whole story (One list layout). */
const ONE_LIST = "__one-list__";

export function StoryWallView({ wall: saved, rows, sceneText, beats, aiSettings, onAiSettings, title, onChange, onJump, onNotice, onSaveText, readOnly, profolioCast, structure, project }: {
  /** The writer's other stages (Story Idea, Structure, World, Profolio), offered as material for Assemble rough cut. */
  project?: Partial<ProjectData>;
  /** The Structure stage, for the optional story beat tag on cards. */
  structure?: StoryStructure;
  /** Characters built in Profolio (Character Bible); offered when adding a character to the wall. Only their names, roles and colours are used. */
  profolioCast?: ProfolioCharacter[];
  wall?: StoryWall; rows: SceneRow[]; sceneText(row: SceneRow): string;
  /** Beats from the old Beat Board; they come onto the wall as sticky notes. */
  beats: Beat[];
  /** The user's own AI key, Anthropic or OpenAI (device only), for breaking a character's story into beats; null when not set up. */
  aiSettings?: AiSettings | null; onAiSettings?(): void; title: string; onChange(wall: StoryWall): void; onJump(elementIndex: number): void; onNotice(text: string): void;
  onSaveText(name: string, text: string, kind: "md" | "json"): Promise<void>; readOnly?: boolean;
}) {
  const [demo, setDemo] = useState<StoryWall | null>(null);
  const wall = demo ?? saved;
  const [history, setHistory] = useState<WallHistory>({ past: [], future: [] });
  const [view, setView] = useState<"wall" | "character">("wall");
  const [characterId, setCharacterId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // Per-device view choices (never stored in the project): story references beside scene numbers, and each column's card size.
  const [showRefs, setShowRefs] = useState(() => { try { return localStorage.getItem("olukotan-storywall-refs") === "shown"; } catch { return false; } });
  const [oneList, setOneList] = useState(() => { try { return localStorage.getItem("olukotan-storywall-one-list") === "on"; } catch { return false; } });
  const toggleOneList = () => setOneList((on) => { try { localStorage.setItem("olukotan-storywall-one-list", on ? "off" : "on"); } catch { /* still toggles */ } return !on; });
  const [showBeats, setShowBeats] = useState(() => { try { return localStorage.getItem("olukotan-storywall-beats") !== "hidden"; } catch { return true; } });
  const toggleBeats = () => setShowBeats((shown) => { try { localStorage.setItem("olukotan-storywall-beats", shown ? "hidden" : "shown"); } catch { /* still toggles */ } return !shown; });
  const toggleRefs = () => setShowRefs((shown) => { try { localStorage.setItem("olukotan-storywall-refs", shown ? "hidden" : "shown"); } catch { /* still toggles */ } return !shown; });
  const [sizes, setSizes] = useState<Record<string, CardSize>>(() => { try { return JSON.parse(localStorage.getItem("olukotan-storywall-sizes") ?? "{}") as Record<string, CardSize>; } catch { return {}; } });
  const setSize = (key: string, size: CardSize) => setSizes((current) => { const next = { ...current, [key]: size }; if (size === "full") delete next[key]; try { localStorage.setItem("olukotan-storywall-sizes", JSON.stringify(next)); } catch { /* this session only */ } return next; });
  const [columnMenu, setColumnMenu] = useState<string | null>(null);
  const [episodeView, setEpisodeView] = useState<string | null>(null);
  // Several cards picked at once (Ctrl+click, Shift+click for a range, or tap in Select mode) for Delete or Move to.
  const [picked, setPicked] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const anchor = useRef<string | null>(null);
  useEffect(() => { setPicked([]); }, [view]);
  useEffect(() => {
    if (!columnMenu) return;
    const close = (event: Event) => { if (!(event.target as HTMLElement).closest?.(".sw-column-menu")) setColumnMenu(null); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setColumnMenu(null); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [columnMenu]);
  // Hiding the sidebar is a per-device view choice, remembered between sessions; it never touches the project.
  const [sidebar, setSidebar] = useState(() => { try { return localStorage.getItem("olukotan-storywall-sidebar") !== "hidden"; } catch { return true; } });
  const toggleSidebar = () => setSidebar((shown) => { try { localStorage.setItem("olukotan-storywall-sidebar", shown ? "hidden" : "shown"); } catch { /* storage unavailable: still toggles for this session */ } return !shown; });
  const [search, setSearch] = useState(""); const [movement, setMovement] = useState("all"); const [status, setStatus] = useState("all"); const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dragging, setDragging] = useState<string | null>(null); const [over, setOver] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null), restoreInput = useRef<HTMLInputElement>(null), board = useRef<HTMLDivElement>(null);
  const editable = !readOnly || Boolean(demo);

  // Undo history belongs to one wall: switching between the demo and the project's wall starts afresh.
  useEffect(() => { setHistory({ past: [], future: [] }); setSelected(null); }, [demo === null]);

  const commit = (next: StoryWall) => {
    if (!wall || !editable) return;
    setHistory((h) => pushHistory(h, wall));
    if (demo) setDemo(next); else onChange(next);
  };
  const replace = (next: StoryWall) => { if (demo) setDemo(next); else onChange(next); };
  const undo = () => { if (!wall) return; const result = undoWall(history, wall); if (result) { setHistory(result.history); replace(result.wall); } };
  const redo = () => { if (!wall) return; const result = redoWall(history, wall); if (result) { setHistory(result.history); replace(result.wall); } };

  const scriptCharacters = useMemo(() => [...new Set(rows.flatMap((row) => row.characters))].sort(), [rows]);

  useEffect(() => {
    if (!picked.length) return;
    const key = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (event.key === "Escape") { setPicked([]); }
      if ((event.key === "Delete" || event.key === "Backspace") && !readOnly) { event.preventDefault(); setDialog({ kind: "delete-many", ids: picked }); }
    };
    document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key);
  }, [picked, readOnly]);
  if (!wall) return <WallSetup title={title} rows={rows} sceneText={sceneText} beats={beats} readOnly={readOnly} onCreate={(created) => onChange(created)} onDemo={() => setDemo(demoWall())}/>;

  const character = wall.characters.find((item) => item.id === characterId) ?? wall.characters[0];
  const card = wall.cards.find((item) => item.id === selected);
  const nameOf = (id: string) => wall.characters.find((item) => item.id === id);
  const matches = (item: StoryWallCard) => {
    const q = search.trim().toLocaleLowerCase("en-GB");
    const text = `${item.ref} ${sceneOf(wall, item.id) ?? ""} ${item.shortTitle} ${item.description} ${item.notes ?? ""} ${item.heading ?? ""}`.toLocaleLowerCase("en-GB");
    if (isNote(item)) return (!q || text.includes(q)) && movement === "all" && status === "all";
    return (!q || text.includes(q)) && (movement === "all" || item.movement === movement) && (status === "all" || item.status === status);
  };
  const movements = [...new Set(wall.characters.flatMap((item) => item.movements))];

  // A character's story as one list (whole chronology in a single column), or split into their movements.
  const columns: { id: string | null; name: string; cards: StoryWallCard[]; kind: string }[] = view === "character" && character
    ? oneList ? [{ id: ONE_LIST, name: `${character.name} · whole story`, kind: "one-list", cards: chronologyFor(wall, character.id).filter(matches) }]
      : character.movements.map((name) => ({ id: name, name, kind: "movement", cards: chronologyFor(wall, character.id, name).filter(matches) }))
    : [{ id: null, name: "Unassigned", kind: "unassigned", cards: cardsIn(wall, null).filter(matches) },
      ...(unassignedOnly ? [] : containersFor(wall).map((item) => ({ id: item.id, name: containerLabel(item), kind: item.kind, cards: cardsIn(wall, item.id).filter(matches) })))];

  const drop = (event: DragEvent, columnId: string | null, beforeId: string | null) => {
    event.preventDefault(); event.stopPropagation();
    const id = event.dataTransfer.getData("text/olukotan-card") || dragging; setDragging(null); setOver(null);
    if (!id || id === beforeId || !editable) return;
    if (view === "character" && character && columnId === ONE_LIST) {
      // In the one list, a card keeps (or takes) the movement of the card it lands before, or of the last card.
      const line = chronologyFor(wall, character.id).filter((card) => card.id !== id);
      const target = (beforeId ? line.find((card) => card.id === beforeId) : line.at(-1))?.movement ?? wall.cards.find((card) => card.id === id)?.movement ?? character.movements[0];
      commit(moveInChronology(wall, id, character.id, target, beforeId));
    } else if (view === "character" && character && columnId) commit(moveInChronology(wall, id, character.id, columnId, beforeId));
    else commit(placeCard(wall, id, columnId, beforeId));
  };
  const allow = (key: string) => (event: DragEvent) => { if (!editable) return; event.preventDefault(); event.stopPropagation(); autoScroll(event); if (over !== key) setOver(key); };
  /**
   * Over a card: near its top edge the dragged card goes before it, near its bottom edge after it. When both cards are in
   * episodes, the middle of the card swaps them (each takes the other's place). Otherwise the top half is before, the bottom
   * half after.
   */
  const zoneOf = (event: DragEvent, id: string): "before" | "after" | "swap" => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect(), at = (event.clientY - box.top) / box.height;
    const canSwap = view === "wall" && dragging && dragging !== id && placementOf(wall, dragging) && placementOf(wall, id);
    if (!canSwap) return at > 0.5 ? "after" : "before";
    return at < 0.28 ? "before" : at > 0.72 ? "after" : "swap";
  };
  const allowCard = (id: string) => (event: DragEvent) => allow(`c:${id}:${zoneOf(event, id)}`)(event);
  const dropOnCard = (event: DragEvent, columnId: string | null, list: StoryWallCard[], id: string) => {
    const zone = zoneOf(event, id);
    if (zone === "swap") {
      event.preventDefault(); event.stopPropagation();
      const dragged = event.dataTransfer.getData("text/olukotan-card") || dragging; setDragging(null); setOver(null);
      if (dragged && dragged !== id && editable) commit(swapCards(wall, dragged, id));
      return;
    }
    if (zone === "before") { drop(event, columnId, id); return; }
    const next = list[list.findIndex((item) => item.id === id) + 1];
    drop(event, columnId, next ? next.id : null);
  };
  // While dragging near the edge of the board (or of the Unassigned column, which scrolls on its own), scroll it, so
  // every card and the end of every column can be reached.
  const autoScroll = (event: DragEvent) => {
    const target = event.target as HTMLElement;
    const scrollers = [target.closest(".sw-column.unassigned"), board.current].filter((item): item is HTMLElement => item instanceof HTMLElement && item.scrollHeight > item.clientHeight + 1 || item instanceof HTMLElement && item.scrollWidth > item.clientWidth + 1);
    for (const scroller of scrollers) {
      const box = scroller.getBoundingClientRect(), edge = 70, step = 22;
      const dy = event.clientY > box.bottom - edge ? step : event.clientY < box.top + edge ? -step : 0;
      const dx = scroller === board.current ? (event.clientX > box.right - edge ? step : event.clientX < box.left + edge ? -step : 0) : 0;
      const canY = dy > 0 ? scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1 : dy < 0 ? scroller.scrollTop > 0 : false;
      if (canY || dx) { scroller.scrollBy({ top: canY ? dy : 0, left: dx }); if (canY) return; }
    }
  };

  const openImport = async (file?: File) => {
    if (!file) return;
    if (importInput.current) importInput.current.value = "";
    try {
      const text = /\.docx$/iu.test(file.name) ? await docxPlainText(new Uint8Array(await file.arrayBuffer()))
        : /\.pdf$/iu.test(file.name) ? await (await import("../lib/pdf-text")).pdfPlainText(new Uint8Array(await file.arrayBuffer()))
        : /\.(doc|pages|odt|rtf)$/iu.test(file.name) ? (() => { throw new Error("Save it as a Word .docx (or plain text) first, then import that."); })()
        : await file.text();
      if (!text.trim()) onNotice("That file has no text to import.");
      else setDialog({ kind: "import", text, filename: file.name });
    } catch (error) { onNotice(`Couldn't read ${file.name}: ${error instanceof Error ? error.message : String(error)}`); }
  };
  const openRestore = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result ?? "")) as Record<string, unknown>;
        const restored = validateWall(Array.isArray(raw.arrangements) ? raw : fromPrototype(raw));
        setDialog({ kind: "restore", wall: restored, filename: file.name });
      } catch (error) { onNotice(`Couldn't restore: ${error instanceof Error ? error.message : String(error)} Nothing was changed.`); }
    };
    reader.readAsText(file);
    if (restoreInput.current) restoreInput.current.value = "";
  };
  const pendingBeats = demo ? 0 : beats.filter((beat) => !wall.cards.some((item) => item.source?.beatId === beat.id)).length;
  const bringBeats = () => { const result = notesFromBeats(wall, beats); if (result.added) { commit(result.wall); onNotice(`${result.added} Beat Board ${result.added === 1 ? "beat is" : "beats are"} now sticky notes in Unassigned.`); } };
  const newNote = (place: { containerId?: string | null; before?: string; after?: string } = {}) => { const made = addNote(wall, "", place); commit(made.wall); setSelected(made.card.id); };
  const arrangement = activeArrangement(wall);
  const exportBackup = () => void onSaveText(`${title} - Story Wall.json`, JSON.stringify(wall, null, 2), "json");
  const fromScript = () => {
    const result = cardsFromScript(wall, rows, "", sceneText);
    if (!result.added) { onNotice("Every scene in the script already has a card."); return; }
    commit(result.wall); onNotice(`${result.added} ${result.added === 1 ? "card" : "cards"} made from the script's scenes. They're in Unassigned.`);
  };

  const onCardClick = (event: ReactMouseEvent, item: StoryWallCard, list: StoryWallCard[]) => {
    const range = event.shiftKey && anchor.current && list.some((card) => card.id === anchor.current);
    if (range) {
      const a = list.findIndex((card) => card.id === anchor.current), b = list.findIndex((card) => card.id === item.id);
      const span = list.slice(Math.min(a, b), Math.max(a, b) + 1).map((card) => card.id);
      setPicked((current) => [...current, ...span.filter((id) => !current.includes(id))]); setSelected(null); return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || selectMode || picked.length) {
      setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]);
      anchor.current = item.id; setSelected(null); return;
    }
    anchor.current = item.id; setSelected(item.id);
  };
  /** Picked cards in board order (column by column, top to bottom), so moves keep the order you see. */
  const pickedInOrder = () => { const order = columns.flatMap((column) => column.cards.map((card) => card.id)); return [...picked].sort((a, b) => order.indexOf(a) - order.indexOf(b)); };

  const cardView = (item: StoryWallCard, columnId: string | null, list: StoryWallCard[]) => {
    if (isNote(item)) return <article key={item.id} role="listitem" tabIndex={0} draggable={editable} aria-label={`Sticky note: ${item.description.split("\n")[0] || "empty"}`}
      aria-selected={picked.includes(item.id)} className={`sw-note ${item.id === selected ? "selected" : ""} ${picked.includes(item.id) ? "picked" : ""} ${selectMode || picked.length ? "picking" : ""} ${item.id === dragging ? "dragging" : ""} ${over === `c:${item.id}:before` ? "drop-before" : over === `c:${item.id}:after` ? "drop-after" : over === `c:${item.id}:swap` ? "drop-swap" : ""}`} style={{ background: item.colour }}
      onClick={(event) => onCardClick(event, item, list)} onKeyDown={(event) => { if (event.key === "Enter") setSelected(item.id); if (event.key === " ") { event.preventDefault(); setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); } }}
      onDragStart={(event) => { event.dataTransfer.setData("text/olukotan-card", item.id); event.dataTransfer.effectAllowed = "move"; setDragging(item.id); }}
      onDragEnd={() => { setDragging(null); setOver(null); }} onDragOver={allowCard(item.id)} onDrop={(event) => dropOnCard(event, columnId, list, item.id)}>
      <p>{item.description ? <FormattedText text={item.description}/> : <em>Empty note</em>}</p>
      {item.source?.mode === "beat" && <span className="sw-note-tag">From Beat Board</span>}
      {item.source?.mode === "character-story" && <span className="sw-note-tag">{nameOf(item.source.characterId ?? "")?.name ?? "Character"}'s story{item.source.ai ? " · AI beat" : ""}</span>}
    </article>;
    const people = item.participants.map(nameOf).filter(Boolean) as StoryWallCharacter[];
    const owner = nameOf(item.ownerId);
    return <article key={item.id} role="listitem" tabIndex={0} draggable={editable} aria-label={`${sceneOf(wall, item.id) ? `${sceneOf(wall, item.id)} (${item.ref})` : item.ref}: ${item.shortTitle}`}
      aria-selected={picked.includes(item.id)} className={`sw-card ${item.id === selected ? "selected" : ""} ${picked.includes(item.id) ? "picked" : ""} ${selectMode || picked.length ? "picking" : ""} ${item.sharedFrom?.length ? "shared" : ""} ${item.id === dragging ? "dragging" : ""} ${over === `c:${item.id}:before` ? "drop-before" : over === `c:${item.id}:after` ? "drop-after" : over === `c:${item.id}:swap` ? "drop-swap" : ""}`}
      style={owner ? { ["--owner" as string]: owner.color } : undefined}
      onClick={(event) => onCardClick(event, item, list)} onKeyDown={(event) => { if (event.key === "Enter") setSelected(item.id); if (event.key === " ") { event.preventDefault(); setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); } }}
      onDragStart={(event) => { event.dataTransfer.setData("text/olukotan-card", item.id); event.dataTransfer.effectAllowed = "move"; setDragging(item.id); }}
      onDragEnd={() => { setDragging(null); setOver(null); }} onDragOver={allowCard(item.id)} onDrop={(event) => dropOnCard(event, columnId, list, item.id)}>
      <div className="sw-card-head">{(() => {
        const scene = sceneOf(wall, item.id);
        if (!scene) return <span className="sw-ref">{item.ref}</span>;
        // On the project wall the scene number replaces the story reference (shown again with "Story numbers"); the
        // character's timeline keeps the reference first.
        return view === "character" ? <><span className="sw-ref">{item.ref}</span><span className="sw-scene small">{scene}</span></>
          : <><span className="sw-scene">{scene}</span>{showRefs && <span className="sw-ref faded" title="Story breakdown reference">{item.ref}</span>}</>;
      })()}{item.status !== "Draft" && <span className={`sw-status s-${item.status.replace(/\s/gu, "-").toLowerCase()}`}>{item.status}</span>}</div>
      <h4>{item.shortTitle || "Untitled scene"}</h4>
      {item.heading && item.heading !== item.shortTitle && <p className="sw-heading">{item.heading}</p>}
      <p className="sw-desc">{item.description ? <FormattedText text={item.description}/> : "No description yet."}</p>
      <div className="sw-meta">{columnId === ONE_LIST && item.movement ? <span className="sw-pill sw-movement-pill" title="Movement">{item.movement}</span> : null}{people.map((person) => <span key={person.id} className="sw-pill"><i style={{ background: person.color }}/>{person.name}</span>)}{item.sharedFrom?.length ? <span className="sw-pill">Shared scene</span> : null}{item.aiEdit ? <span className="sw-pill sw-ai-pill" title={`AI fix applied: ${item.aiEdit.reason}`}>AI-edited</span> : null}{showBeats && item.beatId && beatTitle(structure, item.beatId) ? <span className="sw-pill sw-beat-pill" title="Story beat (Structure)">◆ {beatTitle(structure, item.beatId)}</span> : null}{item.source?.mode === "B" ? <span className="sw-pill" title={`Imported from ${item.source.filename}`}>Imported</span> : null}{item.source?.sceneId ? <span className="sw-pill">In script</span> : null}</div>
    </article>;
  };

  return <section className="story-wall" aria-label="Story Wall">
    <header className="sw-top">
      <div className="sw-brand"><button className="icon-button sw-sidebar-toggle" aria-label={sidebar ? "Hide sidebar" : "Show sidebar"} title={sidebar ? "Hide sidebar (wider board)" : "Show sidebar"} aria-pressed={!sidebar} onClick={toggleSidebar}>{sidebar ? <PanelLeftClose size={18}/> : <PanelLeftOpen size={18}/>}</button><span aria-hidden="true">✦</span><div><h2>Story Wall</h2><p>{wall.logline || `${wall.format} · ${wall.cards.length} ${wall.cards.length === 1 ? "card" : "cards"}`}</p></div></div>
      <div className="sw-actions">
        <label className="sw-search"><Search size={14}/><input aria-label="Search cards" placeholder="Search scenes, references, notes…" value={search} onChange={(event) => setSearch(event.target.value)}/></label>
        <div className={`sw-segmented sw-slide ${view === "character" ? "right" : ""}`} role="tablist" aria-label="Wall view">
          <span className="sw-thumb" aria-hidden="true"/>
          <button role="tab" aria-selected={view === "wall"} className={view === "wall" ? "active" : ""} onClick={() => setView("wall")}>Project wall</button>
          <button role="tab" aria-selected={view === "character"} className={view === "character" ? "active" : ""}
            onClick={() => { if (wall.characters.length) setView("character"); else if (editable) setDialog({ kind: "character", reason: "Character story shows one character's own timeline. Add your first character to see it." }); else onNotice("This wall has no characters yet."); }}>Character story</button>
        </div>
        {editable && <button className={`sw-select-toggle ${selectMode ? "on" : ""}`} aria-pressed={selectMode} title="Pick several cards (or Ctrl+click / Shift+click)" onClick={() => { setSelectMode(!selectMode); if (selectMode) setPicked([]); }}><CheckSquare size={15}/> {selectMode ? "Done" : "Select"}</button>}
        <button className="icon-button" aria-label="Undo wall change" title="Undo wall change" disabled={!history.past.length} onClick={undo}><Undo2 size={17}/></button>
        <button className="icon-button" aria-label="Redo wall change" title="Redo wall change" disabled={!history.future.length} onClick={redo}><Redo2 size={17}/></button>
        <button className="sw-dark" onClick={() => setDialog({ kind: "breakdown" })}>Generate breakdown</button>
      </div>
    </header>
    {demo && <div className="sw-demo" role="status"><Sparkles size={15}/> <span><b>Demo wall.</b> Fictional and not saved to this project. Explore, then leave the demo to start your own.</span><button className="secondary" onClick={() => setDemo(null)}>Leave demo</button></div>}
    {readOnly && !demo && <div className="sw-demo" role="status">This project is read-only, so the wall can be viewed but not changed.</div>}
    <div className={`sw-body ${sidebar ? "" : "no-left"}`}>
      {sidebar && <aside className="sw-left" aria-label="Characters and filters">
        {editable && <button className="sw-primary" title="A new card at the top of Unassigned, numbered NCC-01, NCC-02 …" onClick={() => { const made = addNewCard(wall, (view === "character" ? character?.id : wall.characters[0]?.id) ?? ""); commit(made.wall); setSelected(made.card.id); }}><Plus size={15}/> New scene card</button>}
        {editable && <button className="sw-note-button" onClick={() => newNote()}><StickyNote size={15}/> New sticky note</button>}
        {editable && pendingBeats > 0 && <button className="sw-note-button" onClick={bringBeats}>Bring in {pendingBeats} Beat Board {pendingBeats === 1 ? "beat" : "beats"}</button>}
        <div className="sw-section"><div className="sw-label">Characters <span>{wall.characters.length}</span></div>
          {wall.characters.map((item) => <div key={item.id} className={`sw-character ${view === "character" && character?.id === item.id ? "active" : ""}`}>
            <button className="sw-character-main" onClick={() => { setCharacterId(item.id); setView("character"); }}><i style={{ background: item.color }}/><span>{item.name}</span><small>{wall.cards.filter((c) => c.ownerId === item.id).length}</small></button>
            {editable && <button className="sw-mini" aria-label={`Edit ${item.name}`} onClick={() => setDialog({ kind: "character", character: item })}>Edit</button>}
          </div>)}
          {editable && <button className="sw-text" onClick={() => setDialog({ kind: "character" })}><Users size={14}/> Add character</button>}
        </div>
        <div className="sw-section"><div className="sw-label">Filters</div>
          <select aria-label="Movement filter" value={movement} onChange={(event) => setMovement(event.target.value)}><option value="all">All movements</option>{movements.map((item) => <option key={item}>{item}</option>)}</select>
          <select aria-label="Status filter" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option>{STATUSES.map((item) => <option key={item}>{item}</option>)}</select>
          {view === "wall" && <label className="sw-check"><input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)}/> Unassigned only</label>}
        </div>
        {editable && <div className="sw-section sw-import"><div className="sw-label">Bring in scenes</div>
          <p>Word (.docx), PDF, text or Markdown. Each scene becomes a card with its text exactly as written; you check the split before anything is added.</p>
          <button className="secondary" onClick={() => importInput.current?.click()}><FileUp size={14}/> Import exact breakdown…</button>
          {!demo && <button className="secondary" disabled={!rows.length} onClick={fromScript}>Cards from script scenes</button>}
        </div>}
        <div className="sw-section sw-files">
          <button className="secondary" onClick={() => board.current && printNode(board.current)}><Printer size={14}/> Print cards</button>
          <button className="secondary" onClick={exportBackup}><Download size={14}/> Export backup (JSON)</button>
          {editable && !demo && <button className="secondary" onClick={() => restoreInput.current?.click()}>Restore backup…</button>}
        </div>
        <p className="sw-foot">{wall.cards.length} cards · {wall.format}{wall.runtimeTarget ? ` · ${wall.runtimeTarget}` : ""}</p>
      </aside>}
      <section className="sw-board-area">
        <div className="sw-toolbar"><div><span className="sw-eyebrow">{view === "character" ? "CHARACTER STORY" : "ARRANGEMENT"}</span>
          {view === "character" && character ? <div className="sw-character-head"><h3>{character.name} · story chronology</h3>
            {editable && <button className="secondary" onClick={() => setDialog({ kind: "character-story", characterId: character.id })}><BookOpenText size={14}/> Import {character.name}'s story…</button>}
            {editable && unlinkedCardsFor(wall, character.id).length > 0 && <button className="primary sw-link-offer" title={`These cards have references like ${unlinkedCardsFor(wall, character.id)[0].ref} but aren't linked to ${character.name} yet`}
              onClick={() => { const found = unlinkedCardsFor(wall, character.id); commit(linkCardsToCharacter(wall, found.map((card) => card.id), character.id)); onNotice(`${found.length} ${character.prefix}- cards linked to ${character.name}. Their place on the wall hasn't changed.`); }}>
              Link {unlinkedCardsFor(wall, character.id).length} {character.prefix}- cards to {character.name}</button>}
            {chronologyFor(wall, character.id).length === 0 && unlinkedCardsFor(wall, character.id).length === 0 && <span className="sw-empty-story">No cards in {character.name}'s story yet. Import their story, or select cards on the Project wall and use <b>Set character</b>.</span>}
            <div className="sw-layout-toggle" role="radiogroup" aria-label="Layout"><button role="radio" aria-checked={oneList} className={oneList ? "on" : ""} onClick={() => { if (!oneList) toggleOneList(); }}>One list</button><button role="radio" aria-checked={!oneList} className={!oneList ? "on" : ""} onClick={() => { if (oneList) toggleOneList(); }}>By movement</button></div></div> : <div className="sw-arrangements">
            <select aria-label="Arrangement" value={arrangement.id} onChange={(event) => commit(switchArrangement(wall, event.target.value))}>{wall.arrangements.map((item) => <option key={item.id} value={item.id}>{item.name}{item.id === mainArrangementId(wall) ? " (Main)" : ""}</option>)}</select>
            {arrangement.id === mainArrangementId(wall) ? <span className="sw-main-badge" title="Structure, Pitch Pack and World read this arrangement">Main</span>
              : editable && <button className="sw-mini sw-make-main" title="Make this the arrangement Structure, Pitch Pack and World read. The current Main is kept as a backup." onClick={() => { const before = wall.arrangements.find((a) => a.id === mainArrangementId(wall))?.name ?? "Main"; commit(makeMain(wall, arrangement.id)); onNotice(`This is now your Main (named "${before}"). The old Main is kept as a backup arrangement; Undo takes it back.`); }}>Make this my Main</button>}
            {editable && <>
              <button className="sw-mini" title="Copy this arrangement to try a different order" onClick={() => setDialog({ kind: "arrangement", mode: "duplicate", name: `${arrangement.name} (alternative)` })}><Copy size={13}/> Duplicate</button>
              <button className="sw-mini" onClick={() => setDialog({ kind: "arrangement", mode: "new", name: `Arrangement ${wall.arrangements.length + 1}` })}>New</button>
              <button className="sw-mini sw-rough-cut" title="AI lays your character stories out into episodes as a first draft, in a new arrangement" disabled={!wall.cards.some((item) => !isNote(item) && item.ownerId)} onClick={() => setDialog({ kind: "rough-cut" })}><Sparkles size={13}/> Assemble rough cut</button>
              <button className="sw-mini" onClick={() => setDialog({ kind: "arrangement", mode: "rename", name: arrangement.name })}>Rename</button>
              <button className="sw-mini" disabled={wall.arrangements.length < 2} title={wall.arrangements.length < 2 ? "The only arrangement can't be deleted" : "Delete this arrangement (cards are kept)"} onClick={() => commit(deleteArrangement(wall, arrangement.id))}>Delete</button>
            </>}
            <button className="sw-mini" disabled={wall.arrangements.length < 2} onClick={() => setDialog({ kind: "compare" })}><Columns2 size={13}/> Compare</button>
            {editable && <button className="sw-mini" disabled={!activeArrangement(wall).placements.length} title="Send every card in every episode back to Unassigned" onClick={() => setDialog({ kind: "reset-all" })}><RotateCcw size={13}/> Reset all…</button>}
            {wall.cards.some((item) => item.beatId) && <label className="sw-switch" title="Show the Structure story beat each card is tagged with"><input type="checkbox" role="switch" checked={showBeats} onChange={toggleBeats}/><span aria-hidden="true"/>Story beats</label>}
            {hasScenes(wall) && <label className="sw-switch" title="Show each scene's story breakdown reference (JOCHEBED-01) beside its scene number"><input type="checkbox" role="switch" checked={showRefs} onChange={toggleRefs}/><span aria-hidden="true"/>Story numbers</label>}
          </div>}</div>
          {view === "wall" && editable && <button className="secondary" onClick={() => setDialog({ kind: "container", name: `${containerKindName(wall)} ${containersFor(wall).length + 1}`, title: "" })}><Plus size={14}/> Add {containerKindName(wall).toLowerCase()}</button>}
        </div>
        <div className="sw-board" ref={board} onDragOver={(event) => { if (dragging) autoScroll(event); }} role="list" aria-label={view === "character" ? "Character chronology" : "Story wall"} style={{ ["--zoom" as string]: zoom / 100 }}>
          {columns.map((column) => { const sizeKey = `${view}:${column.id ?? "unassigned"}`; const size = sizes[sizeKey] ?? "full"; const isEpisode = view === "wall" && Boolean(column.id); const numbered = isEpisode && hasScenes(wall, column.id!); return <section key={column.id ?? "unassigned"} className={`sw-column size-${size} ${column.kind === "unassigned" || column.kind === "one-list" ? "unassigned" : ""} ${over === `z:${column.id}` ? "drop-into" : ""}`}
            aria-label={column.name} onDragOver={allow(`z:${column.id}`)} onDrop={(event) => drop(event, column.id, null)}>
            <div className="sw-column-head">{(() => { const c = view === "wall" && column.id ? wall.containers.find((item) => item.id === column.id) : undefined; return <h4 title={c?.summary ?? (c?.title ? containerLabel(c) : undefined)}>{c?.title ? <>{c.name}<small className="sw-col-title">{c.title}</small></> : column.name}</h4>; })()}<span>{column.cards.length}</span>
              {view === "wall" && column.id && editable && <span className="sw-column-tools">
                <button className="sw-mini" aria-label={`Rename ${column.name}`} onClick={() => { const item = wall.containers.find((c) => c.id === column.id); setDialog({ kind: "container", id: column.id!, name: item?.name ?? column.name, title: item?.title ?? "" }); }}>Rename</button>
                <button className="icon-button" aria-label={`Remove ${column.name}`} title="Remove (its cards go back to Unassigned)" onClick={() => commit(removeContainer(wall, column.id!))}><X size={13}/></button>
              </span>}
              <span className="sw-column-menu">
                <button className="icon-button" aria-label={`${column.name} options`} aria-haspopup="menu" aria-expanded={columnMenu === sizeKey} title="Scene numbers and card size" onClick={() => setColumnMenu(columnMenu === sizeKey ? null : sizeKey)}><MoreHorizontal size={15}/></button>
                {columnMenu === sizeKey && <div className="sw-menu" role="menu" aria-label={`${column.name} options`}>
                  {editable && column.cards.length > 0 && <><button role="menuitem" onClick={() => { setPicked((current) => [...current, ...column.cards.map((card) => card.id).filter((id) => !current.includes(id))]); setSelected(null); setColumnMenu(null); }}>Select all in {column.name}<small>Then Delete or Move to</small></button><hr/></>}
                  {isEpisode && <><button role="menuitem" onClick={() => { setEpisodeView(column.id!); setColumnMenu(null); }}>View {column.name} on its own<small>Big cards in rows, full text</small></button><hr/></>}
                  {isEpisode && editable && <>
                    <button role="menuitem" disabled={!column.cards.some((item) => !isNote(item))} onClick={() => { commit(numberScenes(wall, column.id!)); setColumnMenu(null); onNotice(numbered ? `${column.name} renumbered in its current order.` : `${column.name} numbered ${sceneLabel(wall, column.id!, 1)} onwards. Story references are hidden; switch on "Story numbers" to see them.`); }}>{numbered ? "Renumber scenes" : "Number scenes"}<small>{sceneLabel(wall, column.id!, 1)}, {sceneLabel(wall, column.id!, 2).split(" ")[1]} … in this order</small></button>
                    <button role="menuitem" disabled={!numbered} onClick={() => { commit(clearScenes(wall, column.id!)); setColumnMenu(null); }}>Clear scene numbers<small>The story references show again</small></button>
                    <button role="menuitem" disabled={column.cards.filter((item) => !isNote(item)).length < 2} onClick={() => { setDialog({ kind: "episode-ai", containerId: column.id! }); setColumnMenu(null); }}>Re-assemble this {containerKindName(wall).toLowerCase()} (AI)<small>Better order, contradictions, gaps; you review first</small></button>
                    <button role="menuitem" disabled={!column.cards.length} onClick={() => { const n = column.cards.length; commit(resetContainer(wall, column.id!)); setColumnMenu(null); onNotice(`${column.name} reset: ${n} ${n === 1 ? "card" : "cards"} back in Unassigned. Undo brings them back.`); }}>Send all cards back to Unassigned<small>Empties {column.name} only; Undo brings them back</small></button>
                    <hr/>
                  </>}
                  <span className="sw-menu-label">Card size</span>
                  {(["full", "compact", "titles"] as CardSize[]).map((option) => <button key={option} role="menuitemradio" aria-checked={size === option} onClick={() => { setSize(sizeKey, option); setColumnMenu(null); }}>{CARD_SIZES[option]}{size === option && <span aria-hidden="true"> ✓</span>}</button>)}
                </div>}
              </span>
            </div>
            <div className={`sw-drop ${column.cards.length ? "" : "empty"}`}>{column.cards.length ? column.cards.map((item) => cardView(item, column.id, column.cards)) : "Drop scenes here"}</div>
            {view === "wall" && editable && <button className="sw-add-note" aria-label={`Add a sticky note to ${column.name}`} title="Add a sticky note at the end" onClick={() => newNote({ containerId: column.id })}><StickyNote size={13}/> Sticky note</button>}
          </section>; })}
        </div>
        {picked.length > 0 && editable && <div className="sw-pickbar" role="toolbar" aria-label="Selected cards">
          <b>{picked.length} selected</b>
          {view === "wall" && <label>Move to<select value="" onChange={(event) => {
            const target = event.target.value; if (!target) return;
            const ids = pickedInOrder(); const containerId = target === "unassigned" ? null : target;
            commit(placeCards(wall, ids, containerId)); setPicked([]);
            onNotice(`${ids.length} ${ids.length === 1 ? "card" : "cards"} moved to ${containerId ? containersFor(wall).find((item) => item.id === containerId)?.name : "Unassigned"}.`);
          }}><option value="">Choose…</option><option value="unassigned">Unassigned</option>{containersFor(wall).map((item) => <option key={item.id} value={item.id}>{containerLabel(item)}</option>)}</select></label>}
          {wall.characters.length > 0 && <label>Set character<select value="" onChange={(event) => {
            const target = event.target.value; if (!target) return;
            const who = wall.characters.find((item) => item.id === target)!;
            commit(linkCardsToCharacter(wall, pickedInOrder(), target)); setPicked([]);
            onNotice(`${picked.length} ${picked.length === 1 ? "card" : "cards"} now in ${who.name}'s story. Their place on the wall hasn't changed.`);
          }}><option value="">Choose…</option>{wall.characters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
          <button className="secondary danger" onClick={() => setDialog({ kind: "delete-many", ids: picked })}><Trash2 size={14}/> Delete…</button>
          <button className="secondary" onClick={() => setPicked([])}>Clear</button>
          <span className="sw-pickbar-hint">Ctrl+click to add or remove · Shift+click for a range · Esc to clear</span>
        </div>}
        <div className="sw-footer"><span>{view === "character" ? "Drag cards to set this character's chronology" : "Drag cards to arrange the audience order"}</span><span>· Chronology and presentation order stay independent</span>
          <label>Zoom <input type="range" min={70} max={120} value={zoom} onChange={(event) => setZoom(Number(event.target.value))}/> {zoom}%</label></div>
      </section>
      {card && isNote(card) && <NoteDetails key={card.id} wall={wall} card={card} editable={editable} onClose={() => setSelected(null)} onCommit={commit} onSelect={setSelected} onDelete={() => setDialog({ kind: "delete", card })}/>}
      {card && !isNote(card) && <CardDetails key={card.id} wall={wall} card={card} structure={structure} rows={rows} editable={editable} onClose={() => setSelected(null)} onCommit={commit} onJump={onJump}
        onCombine={() => setDialog({ kind: "combine", card })} onDelete={() => setDialog({ kind: "delete", card })} onNote={(place) => newNote(place)}/>}
    </div>
    <input ref={importInput} type="file" accept=".docx,.pdf,.txt,.md,.markdown,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(event) => void openImport(event.target.files?.[0])}/>
    <input ref={restoreInput} type="file" accept=".json,application/json" hidden onChange={(event) => openRestore(event.target.files?.[0])}/>

    {dialog?.kind === "character" && <CharacterDialog wall={wall} character={dialog.character} suggestions={scriptCharacters} cast={profolioCast} onClose={() => setDialog(null)}
      reason={dialog.reason} onSave={(values) => {
        if (dialog.character) commit(updateCharacter(wall, dialog.character.id, values));
        else { const made = addCharacter(wall, values); commit(updateCharacter(made.wall, made.character.id, { movements: values.movements, color: values.color ?? made.character.color })); setCharacterId(made.character.id); if (dialog.reason) setView("character"); }
        setDialog(null);
      }}/>}
    {dialog?.kind === "import" && <ImportDialog wall={wall} text={dialog.text} filename={dialog.filename} onClose={() => setDialog(null)}
      onConfirm={(ownerId, entries, sectionsAsMovements) => { commit(importEntries(wall, entries, ownerId, dialog.filename, undefined, { sectionsAsMovements })); setDialog(null); onNotice(`${entries.length} ${entries.length === 1 ? "card" : "cards"} imported into Unassigned. Undo takes the whole import back.`); }}/>}
    {dialog?.kind === "combine" && <CombineDialog wall={wall} card={dialog.card} onClose={() => setDialog(null)} onConfirm={(otherId, text) => { commit(combineCards(wall, dialog.card.id, otherId, text)); setDialog(null); }}/>}
    {dialog?.kind === "delete" && <Modal title={isNote(dialog.card) ? "Delete sticky note?" : `Delete ${dialog.card.ref}?`} onClose={() => setDialog(null)} width={420}
      footer={<><button className="secondary" onClick={() => setDialog(null)}>Cancel</button><button className="primary danger" onClick={() => { commit(deleteCard(wall, dialog.card.id)); setSelected(null); setDialog(null); }}>Delete card</button></>}>
      <p>“{isNote(dialog.card) ? dialog.card.description.split("\n")[0] || "Empty note" : dialog.card.shortTitle}” will be removed from the wall. You can bring it back with Undo while this project is open.</p></Modal>}
    {dialog?.kind === "container" && <ContainerDialog name={dialog.name} episodeTitle={dialog.title} isNew={!dialog.id} onClose={() => setDialog(null)}
      onSave={(name, title) => { commit(dialog.id ? setContainerTitle(renameContainer(wall, dialog.id, name), dialog.id, title) : addContainer(wall, name, title)); setDialog(null); }}/>}
    {dialog?.kind === "restore" && <Modal title="Restore Story Wall backup" onClose={() => setDialog(null)} width={480}
      footer={<><button className="secondary" onClick={() => setDialog(null)}>Cancel</button><button className="primary" onClick={() => { commit(dialog.wall); setDialog(null); onNotice("Backup restored. Undo brings back the wall you had."); }}>Replace this wall</button></>}>
      <p><b>{dialog.filename}</b> has {dialog.wall.cards.length} cards, {dialog.wall.characters.length} characters and {dialog.wall.containers.length} episodes or acts.</p>
      <p>It will replace this project's current wall ({wall.cards.length} cards). Undo brings the current wall back while the project is open.</p></Modal>}
    {dialog?.kind === "arrangement" && <ContainerDialog name={dialog.name} isNew={dialog.mode !== "rename"} title={dialog.mode === "rename" ? "Rename arrangement" : dialog.mode === "duplicate" ? "Duplicate arrangement" : "New empty arrangement"} onClose={() => setDialog(null)}
      onSave={(name) => { commit(dialog.mode === "rename" ? renameArrangement(wall, arrangement.id, name) : addArrangement(wall, name, dialog.mode === "duplicate")); setDialog(null); }}/>}
    {episodeView && containersFor(wall).some((item) => item.id === episodeView) && <EpisodeView wall={wall} containerId={episodeView} editable={editable} showRefs={showRefs}
      onCommit={commit} onClose={() => setEpisodeView(null)} onSwitch={setEpisodeView} renderText={(text) => <FormattedText text={text}/>}
      onOpenCard={(id) => { setEpisodeView(null); setSelected(id); }}/>}
    {dialog?.kind === "delete-many" && (() => {
      const items = wall.cards.filter((card) => dialog.ids.includes(card.id));
      const notes = items.filter(isNote).length, cards = items.length - notes;
      const what = [cards ? `${cards} ${cards === 1 ? "card" : "cards"}` : "", notes ? `${notes} sticky ${notes === 1 ? "note" : "notes"}` : ""].filter(Boolean).join(" and ");
      return <Modal title={`Delete ${what}?`} eyebrow="Story Wall" onClose={() => setDialog(null)} width={500}
        footer={<><button className="secondary" onClick={() => setDialog(null)}>Cancel</button><span style={{ flex: 1 }}/><button className="primary danger" onClick={() => { commit(deleteCards(wall, dialog.ids)); setPicked([]); setSelected(null); setDialog(null); onNotice(`Deleted ${what}. Undo brings them back.`); }}><Trash2 size={15}/> Delete {items.length}</button></>}>
        <p>They're removed from every episode and every arrangement. Their reference numbers are never reused. <b>Undo</b> brings them all back.</p>
        <ul className="sw-delete-list">{items.slice(0, 8).map((card) => <li key={card.id}>{isNote(card) ? <i>Sticky note: {card.description.split("\n")[0] || "empty"}</i> : <><b>{card.ref}</b> {card.shortTitle}</>}</li>)}{items.length > 8 && <li>…and {items.length - 8} more</li>}</ul>
      </Modal>;
    })()}
    {dialog?.kind === "reset-all" && <ResetAllDialog wall={wall} onClose={() => setDialog(null)} onReset={(keepCopy) => {
      const counts = placedCounts(wall), name = activeArrangement(wall).name;
      commit(resetAll(wall, { keepCopy, copyName: `${name} (before reset ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })})` })); setDialog(null);
      onNotice(`${counts.cards + counts.notes} cards and notes back in Unassigned.${keepCopy ? ` The arrangement as it was is saved as "${name} (before reset…)"; pick it in the arrangement list to go back.` : " Undo brings them back."}`);
    }}/>}
    {dialog?.kind === "compare" && <CompareDialog wall={wall} onClose={() => setDialog(null)}/>}
    {dialog?.kind === "episode-ai" && <EpisodeAiDialog wall={wall} containerId={dialog.containerId} data={project} aiSettings={aiSettings ?? null} onAiSettings={onAiSettings} onClose={() => setDialog(null)}
      onApply={(next, notice) => { commit(next); setDialog(null); onNotice(notice); }}/>}
    {dialog?.kind === "rough-cut" && <RoughCutDialog wall={wall} data={project} aiSettings={aiSettings ?? null} onAiSettings={onAiSettings} onClose={() => setDialog(null)}
      onCreate={(next, notice) => { commit(next); setDialog(null); setView("wall"); onNotice(notice); }}/>}
    {dialog?.kind === "character-story" && wall.characters.some((item) => item.id === dialog.characterId) && <CharacterStoryDialog character={wall.characters.find((item) => item.id === dialog.characterId)!}
      aiSettings={aiSettings ?? null} onAiSettings={onAiSettings} onClose={() => setDialog(null)}
      onAdd={(pieces, as, source) => {
        commit(addStoryPieces(wall, dialog.characterId, pieces, as, source)); setDialog(null);
        const who = wall.characters.find((item) => item.id === dialog.characterId)!.name;
        if (as === "notes") { setView("wall"); onNotice(`${pieces.length} sticky ${pieces.length === 1 ? "note" : "notes"} from ${who}'s story added to Unassigned. Undo takes them all back.`); }
        else onNotice(`${pieces.length} ${pieces.length === 1 ? "card" : "cards"} added to ${who}'s timeline (in Unassigned on the wall). Undo takes them all back.`);
      }}/>}
    {dialog?.kind === "breakdown" && <BreakdownDialog title={title} wall={wall} onClose={() => setDialog(null)} onSave={(text) => void onSaveText(`${title} - Story Breakdown.md`, text, "md")}/>}
  </section>;
}

function WallSetup({ title, rows, sceneText, beats, readOnly, onCreate, onDemo }: { title: string; rows: SceneRow[]; sceneText(row: SceneRow): string; beats: Beat[]; readOnly?: boolean; onCreate(wall: StoryWall): void; onDemo(): void }) {
  const [format, setFormat] = useState("Series"); const [count, setCount] = useState(4); const [runtime, setRuntime] = useState(""); const [logline, setLogline] = useState("");
  const [fromScript, setFromScript] = useState(rows.length > 0);
  const film = /film/iu.test(format);
  return <section className="story-wall sw-setup" aria-label="Story Wall">
    <div className="sw-setup-card">
      <span className="sw-eyebrow">STORY WALL</span>
      <h2>Develop {title} on a wall of scene cards</h2>
      <p>Each character gets their own colour and card references (ADA-01, ADA-02…). Arrange cards into {film ? "acts" : "episodes"} for the audience's order, while each character keeps their own story chronology. Everything is saved with this project.</p>
      {readOnly ? <p className="sw-demo">This project is read-only, so a wall can't be added to it.</p> : <form onSubmit={(event) => { event.preventDefault(); let wall = createWall({ format, count, runtimeTarget: runtime, logline }); if (fromScript) wall = cardsFromScript(wall, rows, "", sceneText).wall; wall = notesFromBeats(wall, beats).wall; onCreate(wall); }}>
        <div className="sw-two"><Field label="Format"><select value={format} onChange={(event) => setFormat(event.target.value)}>{FORMATS.map((item) => <option key={item}>{item}</option>)}</select></Field>
          <Field label={film ? "Acts" : "Episodes"}><input type="number" min={1} max={60} value={count} onChange={(event) => setCount(Math.max(1, Number(event.target.value) || 1))}/></Field></div>
        <Field label="Runtime target"><input value={runtime} placeholder="e.g. 45–55 min" onChange={(event) => setRuntime(event.target.value)}/></Field>
        <Field label="Logline"><textarea rows={2} value={logline} onChange={(event) => setLogline(event.target.value)}/></Field>
        {rows.length > 0 && <label className="sw-check"><input type="checkbox" checked={fromScript} onChange={(event) => setFromScript(event.target.checked)}/> Start with a card for each of the script's {rows.length} scenes</label>}
        {beats.length > 0 && <p className="sw-hint">This project's {beats.length} Beat Board {beats.length === 1 ? "beat comes" : "beats come"} across as sticky notes.</p>}
        <div className="sw-setup-actions"><button type="button" className="secondary" onClick={onDemo}><Sparkles size={15}/> Try the demo wall</button><button type="submit" className="primary">Create story wall</button></div>
      </form>}
      {readOnly && <button className="secondary" onClick={onDemo}><Sparkles size={15}/> Try the demo wall</button>}
      <p className="sw-hint">The demo is fictional and is never saved into this project.</p>
    </div>
  </section>;
}

function CardDetails({ wall, card, rows, structure, editable, onClose, onCommit, onJump, onCombine, onDelete, onNote }: {
  structure?: StoryStructure;
  wall: StoryWall; card: StoryWallCard; rows: SceneRow[]; editable: boolean; onClose(): void; onCommit(wall: StoryWall): void; onJump(index: number): void; onCombine(): void; onDelete(): void;
  onNote(place: { before?: string; after?: string }): void;
}) {
  // Text is committed when you leave the field (one undo step per edit, not per keystroke).
  const [draft, setDraft] = useState({ shortTitle: card.shortTitle, description: card.description, heading: card.heading ?? "", notes: card.notes ?? "" });
  useEffect(() => setDraft({ shortTitle: card.shortTitle, description: card.description, heading: card.heading ?? "", notes: card.notes ?? "" }), [card.shortTitle, card.description, card.heading, card.notes]);
  const commitText = (key: keyof typeof draft) => { const value = draft[key]; if (value !== ((card[key] as string | undefined) ?? "")) onCommit(updateCard(wall, card.id, { [key]: key === "heading" || key === "notes" ? value || undefined : value })); };
  const owner = wall.characters.find((item) => item.id === card.ownerId);
  const placement = placementOf(wall, card.id);
  const siblings = placement ? cardsIn(wall, placement.containerId) : [];
  const at = siblings.findIndex((item) => item.id === card.id);
  const scene = card.source?.sceneId ? rows.find((row) => row.sceneId === card.source!.sceneId) : undefined;
  const sources = (card.sharedFrom ?? []).map((id) => wall.cards.find((item) => item.id === id)?.ref ?? "(deleted card)");
  return <aside className="sw-detail" aria-label={`Card ${card.ref}`}>
    <div className="sw-detail-head"><div><span className="sw-eyebrow">CARD DETAILS</span><h3>{card.ref}</h3></div><button className="icon-button" aria-label="Close card details" onClick={onClose}><X size={17}/></button></div>
    <form className="sw-form" onSubmit={(event) => event.preventDefault()}>
      <label>Reference<input value={card.ref} readOnly/></label>
      <label>Title<input value={draft.shortTitle} disabled={!editable} onChange={(event) => setDraft({ ...draft, shortTitle: event.target.value })} onBlur={() => commitText("shortTitle")}/></label>
      <label>Full description<RichTextArea label="Full description" rows={6} value={draft.description} disabled={!editable} onChange={(description) => setDraft({ ...draft, description })} onBlur={() => commitText("description")}/><small className="sw-format-hint">Select words, then Ctrl+B bold · Ctrl+I italic · Ctrl+U underline, or the toolbar.</small></label>
      {card.aiEdit && <div className="sw-ai-edit"><b>AI-edited.</b> {card.aiEdit.reason}{editable && <button type="button" className="sw-mini" onClick={() => onCommit(restoreOriginal(wall, card.id))}>Restore original</button>}</div>}
      <div className="sw-two">
        <label>Character<select value={card.ownerId} disabled={!editable} onChange={(event) => onCommit(updateCard(wall, card.id, { ownerId: event.target.value }))}><option value="">No character</option>{wall.characters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Movement<select value={card.movement} disabled={!editable} onChange={(event) => onCommit(updateCard(wall, card.id, { movement: event.target.value }))}>{[...new Set([card.movement, ...(owner?.movements ?? [])])].map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <div className="sw-two">
        <label>Status<select value={card.status} disabled={!editable} onChange={(event) => onCommit(updateCard(wall, card.id, { status: event.target.value as StoryCardStatus }))}>{STATUSES.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>{containerKindName(wall)}<select value={placement?.containerId ?? ""} disabled={!editable} onChange={(event) => onCommit(placeCard(wall, card.id, event.target.value || null))}><option value="">Unassigned</option>{containersFor(wall).map((item) => <option key={item.id} value={item.id}>{containerLabel(item)}</option>)}</select></label>
      </div>
      {beatChoices(structure).length > 0 && <label>Story beat <small className="sw-format-hint">optional · from Structure</small><select value={card.beatId ?? ""} disabled={!editable} onChange={(event) => onCommit(updateCard(wall, card.id, { beatId: event.target.value || undefined }))}>
        <option value="">None</option>{beatChoices(structure).map((group) => <optgroup key={group.label} label={group.label}>{group.beats.map((beat) => <option key={beat.id} value={beat.id}>{beat.title}</option>)}</optgroup>)}
        {card.beatId && !beatChoices(structure).some((group) => group.beats.some((beat) => beat.id === card.beatId)) && <option value={card.beatId}>{beatTitle(structure, card.beatId) ?? "Removed beat"}</option>}</select></label>}
      {placement && <SceneNumberField key={`${card.id}:${placement.containerId}:${placement.scene ?? ""}`} wall={wall} cardId={card.id} containerId={placement.containerId} scene={placement.scene} editable={editable} onCommit={onCommit}/>}
      {placement && editable && <div className="sw-order"><span>Order in {wall.containers.find((item) => item.id === placement.containerId)?.name}: {at + 1} of {siblings.length}</span>
        <button type="button" className="icon-button" aria-label="Move earlier" disabled={at <= 0} onClick={() => onCommit(placeCard(wall, card.id, placement.containerId, siblings[at - 1].id))}><ArrowUp size={14}/></button>
        <button type="button" className="icon-button" aria-label="Move later" disabled={at >= siblings.length - 1} onClick={() => onCommit(placeCard(wall, card.id, placement.containerId, siblings[at + 2]?.id ?? null))}><ArrowDown size={14}/></button>
      </div>}
      {placement && editable && <div className="sw-note-actions"><button type="button" className="secondary" onClick={() => onNote({ before: card.id })}><StickyNote size={13}/> Sticky note before</button><button type="button" className="secondary" onClick={() => onNote({ after: card.id })}><StickyNote size={13}/> Sticky note after</button></div>}
      <fieldset className="sw-people"><legend>Also in this scene</legend>{wall.characters.filter((item) => item.id !== card.ownerId).map((item) => <label key={item.id} className="sw-check">
        <input type="checkbox" disabled={!editable} checked={card.participants.includes(item.id)} onChange={(event) => onCommit(updateCard(wall, card.id, { participants: event.target.checked ? [...card.participants, item.id] : card.participants.filter((p) => p !== item.id) }))}/> {item.name}</label>)}
        {wall.characters.length < 2 && <small>Add more characters to share scenes between them.</small>}</fieldset>
      <label>Location / heading<input value={draft.heading} placeholder="INT. LOCATION — TIME" disabled={!editable} onChange={(event) => setDraft({ ...draft, heading: event.target.value })} onBlur={() => commitText("heading")}/></label>
      <label>Notes<RichTextArea label="Notes" rows={3} value={draft.notes} placeholder="Editorial note (left out of the breakdown)" disabled={!editable} onChange={(notes) => setDraft({ ...draft, notes })} onBlur={() => commitText("notes")}/></label>
      {card.source?.mode === "character-story" && <div className="sw-provenance"><p>From {wall.characters.find((item) => item.id === card.source!.characterId)?.name ?? "a character"}'s story{card.source.filename ? ` (${card.source.filename})` : ""}{card.source.ai ? ", broken into beats by AI — check the wording against your original" : ", in your own words"}.</p></div>}
      {(card.source?.mode === "B" || scene || sources.length > 0) && <div className="sw-provenance">
        {card.source?.mode === "B" && <p>Imported exactly from <b>{card.source.filename}</b>{card.source.importedAt ? ` on ${new Date(card.source.importedAt).toLocaleDateString("en-GB")}` : ""}.</p>}
        {scene && <p>From script scene {scene.number ?? scene.ordinal}. <button type="button" className="link-button" onClick={() => onJump(scene.elementIndex)}>Go to scene</button></p>}
        {card.source?.mode === "script" && !scene && <p>The script scene this came from no longer exists.</p>}
        {sources.length > 0 && <p>Shared scene combining {sources.join(" and ")}.</p>}
      </div>}
      {editable && <div className="sw-detail-actions"><button type="button" className="secondary" disabled={wall.cards.length < 2} onClick={onCombine}>Combine shared scene…</button><button type="button" className="secondary danger" onClick={onDelete}><Trash2 size={14}/> Delete card</button></div>}
    </form>
  </aside>;
}

function NoteDetails({ wall, card, editable, onClose, onCommit, onDelete, onSelect }: { wall: StoryWall; card: StoryWallCard; editable: boolean; onClose(): void; onCommit(wall: StoryWall): void; onDelete(): void; onSelect(id: string): void }) {
  const [text, setText] = useState(card.description);
  // Default to the character whose card comes just before the gap.
  const [gapOwner, setGapOwner] = useState(() => {
    const p = placementOf(wall, card.id); const list = p ? cardsIn(wall, p.containerId) : [];
    const before = list.slice(0, Math.max(0, list.findIndex((item) => item.id === card.id))).reverse().find((item) => !isNote(item) && item.ownerId);
    return before?.ownerId ?? wall.characters[0]?.id ?? "";
  });
  useEffect(() => setText(card.description), [card.description]);
  const placement = placementOf(wall, card.id);
  const siblings = placement ? cardsIn(wall, placement.containerId) : [];
  const at = siblings.findIndex((item) => item.id === card.id);
  const kindName = containerKindName(wall);
  return <aside className="sw-detail" aria-label="Sticky note">
    <div className="sw-detail-head"><div><span className="sw-eyebrow">STICKY NOTE</span><h3>{placement ? `In ${wall.containers.find((item) => item.id === placement.containerId)?.name}` : "Unassigned"}</h3></div><button className="icon-button" aria-label="Close sticky note" onClick={onClose}><X size={17}/></button></div>
    <form className="sw-form" onSubmit={(event) => event.preventDefault()}>
      <label>Note<RichTextArea label="Note" autoFocus={!card.description} rows={7} value={text} disabled={!editable} placeholder="Anything: a reminder, a cliffhanger, a beat, an ad break…" onChange={setText} onBlur={() => { if (text !== card.description) onCommit(updateCard(wall, card.id, { description: text })); }}/></label>
      {isGapNote(card) && editable && <div className="sw-gap-card"><b>Fill this gap</b><span>{gapText(card)}</span>
        <div><select aria-label="Card for" value={gapOwner} onChange={(event) => setGapOwner(event.target.value)}>{wall.characters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}<option value="">No character</option></select>
          <button type="button" className="primary" onClick={() => { const made = cardFromGap(wall, card.id, gapOwner); if (made) { onCommit(made.wall); onSelect(made.cardId); } }}>Write this card</button></div>
        <small>Puts a new scene card here in place of the note, with the gap kept in its notes.</small></div>}
      <div className="sw-colours" role="radiogroup" aria-label="Note colour">{NOTE_COLOURS.map((colour) => <button key={colour} type="button" role="radio" aria-checked={card.colour === colour} aria-label={`Colour ${colour}`} disabled={!editable} style={{ background: colour }} className={card.colour === colour ? "active" : ""} onClick={() => onCommit(updateCard(wall, card.id, { colour }))}/>)}</div>
      <label>{kindName}<select value={placement?.containerId ?? ""} disabled={!editable} onChange={(event) => onCommit(placeCard(wall, card.id, event.target.value || null))}><option value="">Unassigned</option>{containersFor(wall).map((item) => <option key={item.id} value={item.id}>{containerLabel(item)}</option>)}</select></label>
      {placement && editable && <div className="sw-order"><span>Position: {at + 1} of {siblings.length}</span>
        <button type="button" className="icon-button" aria-label="Move earlier" disabled={at <= 0} onClick={() => onCommit(placeCard(wall, card.id, placement.containerId, siblings[at - 1].id))}><ArrowUp size={14}/></button>
        <button type="button" className="icon-button" aria-label="Move later" disabled={at >= siblings.length - 1} onClick={() => onCommit(placeCard(wall, card.id, placement.containerId, siblings[at + 2]?.id ?? null))}><ArrowDown size={14}/></button>
      </div>}
      {card.source?.mode === "character-story" && <div className="sw-provenance"><p>From {wall.characters.find((item) => item.id === card.source!.characterId)?.name ?? "a character"}'s story{card.source.filename ? ` (${card.source.filename})` : ""}{card.source.ai ? ", broken into beats by AI — check the wording against your original" : ", in your own words"}.</p></div>}
      {card.source?.mode === "beat" && <div className="sw-provenance"><p>Came from the Beat Board{card.source.sceneIds?.length ? `, linked to ${card.source.sceneIds.length} ${card.source.sceneIds.length === 1 ? "scene" : "scenes"}` : ""}.</p></div>}
      <p className="sw-hint">Sticky notes stay out of the story breakdown unless you tick "Include sticky notes". Document → Send to Script turns notes into scenes.</p>
      {editable && <div className="sw-detail-actions"><button type="button" className="secondary danger" onClick={onDelete}><Trash2 size={14}/> Delete note</button></div>}
    </form>
  </aside>;
}

function CharacterStoryDialog({ character, aiSettings, onAiSettings, onClose, onAdd }: {
  character: StoryWallCharacter; aiSettings: AiSettings | null; onAiSettings?(): void; onClose(): void;
  onAdd(pieces: StoryPiece[], as: "notes" | "cards", source: { filename?: string; ai: boolean }): void;
}) {
  const [text, setText] = useState(""); const [filename, setFilename] = useState<string | undefined>();
  const [pieces, setPieces] = useState<StoryPiece[] | null>(null); const [ai, setAi] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set()); const [as, setAs] = useState<"notes" | "cards">("notes");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const show = (list: StoryPiece[], byAi: boolean) => { setPieces(list); setAi(byAi); setChosen(new Set(list.map((piece) => piece.id))); setError(""); };
  const open = async (picked?: File) => {
    if (!picked) return;
    try {
      const value = /\.docx$/iu.test(picked.name) ? await docxPlainText(new Uint8Array(await picked.arrayBuffer()))
        : /\.pdf$/iu.test(picked.name) ? await (await import("../lib/pdf-text")).pdfPlainText(new Uint8Array(await picked.arrayBuffer()))
        : await picked.text();
      setText(value); setFilename(picked.name); setPieces(null);
    } catch (problem) { setError(`Couldn't read ${picked.name}: ${problem instanceof Error ? problem.message : String(problem)}`); }
    if (file.current) file.current.value = "";
  };
  const withAi = async () => {
    setBusy(true); setError("");
    try { show(await piecesWithAi(aiSettings!, character.name, character.movements, text), true); }
    catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); }
    finally { setBusy(false); }
  };
  const selected = (pieces ?? []).filter((piece) => chosen.has(piece.id));
  return <Modal title={`Import ${character.name}'s story`} eyebrow="Character story" onClose={onClose} width={680}
    footer={pieces ? <><button className="secondary" onClick={() => setPieces(null)}>Back</button><span style={{ flex: 1 }}/>
      <button className="primary" disabled={!selected.length} onClick={() => onAdd(selected, as, { filename, ai })}>Add {selected.length} {as === "notes" ? (selected.length === 1 ? "sticky note" : "sticky notes") : (selected.length === 1 ? "card" : "cards")}</button></>
      : <><button className="secondary" onClick={onClose}>Cancel</button><span style={{ flex: 1 }}/>
      <button className="secondary" disabled={!text.trim()} onClick={() => show(piecesByParagraph(text), false)}>Break down by paragraph</button>
      {aiSettings ? <button className="primary" disabled={!text.trim() || busy} onClick={() => void withAi()}><Sparkles size={15}/> {busy ? "Breaking it down…" : "Break into story beats (AI)"}</button>
        : <button className="secondary" onClick={onAiSettings} title="Add your Anthropic or OpenAI API key to break stories into beats with AI">Set up AI…</button>}</>}>
    {!pieces ? <>
      <p>Paste {character.name}'s story — backstory, arc, a character bible entry — or open a file. Then break it down: <b>by paragraph</b> keeps your words exactly; <b>story beats (AI)</b> has AI split it into beats in the order they happen, using your own Anthropic or OpenAI key (only this text is sent).</p>
      <div className="sw-story-source"><button type="button" className="secondary" onClick={() => file.current?.click()}><FileUp size={14}/> Open a file (Word, PDF, text)…</button>{filename && <span>{filename}</span>}</div>
      <textarea className="sw-story-text" aria-label={`${character.name}'s story`} rows={12} value={text} placeholder={`${character.name} grew up in…`} onChange={(event) => { setText(event.target.value); setPieces(null); }}/>
      <input ref={file} type="file" accept=".docx,.pdf,.txt,.md,.markdown,text/plain,text/markdown,application/pdf" hidden onChange={(event) => void open(event.target.files?.[0])}/>
      {error && <p className="bd-ai-error">{error}</p>}
    </> : <>
      <p><b>{pieces.length}</b> {pieces.length === 1 ? "piece" : "pieces"} {ai ? "from the AI (AI-written beats — check them)" : "from your text, kept exactly"}. Untick any you don't want.</p>
      <div className="sw-two"><Field label="Add as"><select value={as} onChange={(event) => setAs(event.target.value as "notes" | "cards")}>
        <option value="notes">Sticky notes in Unassigned</option><option value="cards">{character.name}'s cards (on their timeline, in Unassigned)</option></select></Field></div>
      <ol className="sw-preview sw-story-pieces">{pieces.map((piece) => <li key={piece.id}><label className="sw-check">
        <input type="checkbox" checked={chosen.has(piece.id)} onChange={(event) => { const next = new Set(chosen); if (event.target.checked) next.add(piece.id); else next.delete(piece.id); setChosen(next); }}/>
        <span>{piece.title && <b>{piece.title}. </b>}{piece.text}{as === "cards" && piece.movement && <small> · {piece.movement}</small>}</span></label></li>)}</ol>
    </>}
  </Modal>;
}

/** Reset all: every card in every episode back to Unassigned, with an option (ticked) to keep a copy of the arrangement first. */
function ResetAllDialog({ wall, onClose, onReset }: { wall: StoryWall; onClose(): void; onReset(keepCopy: boolean): void }) {
  const [keepCopy, setKeepCopy] = useState(true);
  const { cards, notes, containers } = placedCounts(wall);
  const kind = (containerKindName(wall) === "Act" ? "act" : "episode");
  return <Modal title="Reset all episodes?" eyebrow={activeArrangement(wall).name} onClose={onClose} width={520}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><span style={{ flex: 1 }}/><button className="primary" onClick={() => onReset(keepCopy)}><RotateCcw size={15}/> Reset all</button></>}>
    <p>This moves <b>{cards} {cards === 1 ? "card" : "cards"}</b>{notes ? <> and <b>{notes} sticky {notes === 1 ? "note" : "notes"}</b></> : null} from <b>{containers} {containers === 1 ? kind : `${kind}s`}</b> back to Unassigned. The {kind}s stay, empty, and scene numbers in this arrangement are cleared. The cards themselves, their text and the character timelines don't change.</p>
    <label className="sw-check sw-keep-copy"><input type="checkbox" checked={keepCopy} onChange={(event) => setKeepCopy(event.target.checked)}/> <span><b>Keep a copy of the arrangement as it is now</b><br/><small>Saved in the arrangement list, so you can go back to it any time, even after closing the app. Without it, only Undo can bring this back.</small></span></label>
  </Modal>;
}

function CompareDialog({ wall, onClose }: { wall: StoryWall; onClose(): void }) {
  const [left, setLeft] = useState(wall.arrangements[0].id);
  const [right, setRight] = useState(wall.arrangements.find((item) => item.id !== wall.arrangements[0].id)?.id ?? wall.arrangements[0].id);
  const result = compareArrangements(wall, left, right);
  const side = (id: string, set: (value: string) => void, columns: typeof result.left, label: string) => <div className="sw-compare-side">
    <select aria-label={label} value={id} onChange={(event) => set(event.target.value)}>{wall.arrangements.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
    {columns.map(({ container, cards }) => <div key={container.id}><h4>{container.name} <small>{cards.length}</small></h4>
      <ol>{cards.map((card) => <li key={card.id} className={result.moved.has(card.id) ? "moved" : ""}><b>{card.ref}</b> {card.shortTitle}</li>)}{!cards.length && <li className="empty">—</li>}</ol></div>)}
  </div>;
  return <Modal title="Compare arrangements" eyebrow="Story Wall" onClose={onClose} width={860} footer={<button className="primary" onClick={onClose}>Done</button>}>
    <p>{result.moved.size ? <><b>{result.moved.size}</b> {result.moved.size === 1 ? "card sits" : "cards sit"} in a different episode (highlighted). Order within episodes is shown as arranged.</> : "Every card sits in the same episode in both arrangements."}</p>
    <div className="sw-compare">{side(left, setLeft, result.left, "First arrangement")}{side(right, setRight, result.right, "Second arrangement")}</div>
  </Modal>;
}

/** A Profolio character's place on the wall: its role when that names one, otherwise its importance. */
function wallHierarchy(item: ProfolioCharacter) {
  const role = item.role.toLowerCase();
  if (role.includes("antagonist")) return "Antagonist";
  if (role.includes("protagonist")) return "Protagonist";
  return item.importance;
}

function CharacterDialog({ wall, character, suggestions, cast, reason, onClose, onSave }: {
  cast?: ProfolioCharacter[];
  wall: StoryWall; character?: StoryWallCharacter; suggestions: string[]; reason?: string; onClose(): void; onSave(values: { name: string; prefix?: string; hierarchy: string; movements: string[]; color?: string }): void;
}) {
  const [name, setName] = useState(character?.name ?? ""); const [prefix, setPrefix] = useState(character?.prefix ?? "");
  const [hierarchy, setHierarchy] = useState(character?.hierarchy ?? (wall.characters.length ? "Supporting" : "Protagonist"));
  const [movements, setMovements] = useState((character?.movements ?? ["Onset & Complication", "Escalation", "Resolution"]).join("\n"));
  const [color, setColor] = useState(character?.color ?? "");
  const fromBible = (cast ?? []).filter((item) => item.name.trim() && !wall.characters.some((c) => c.name.toLocaleUpperCase("en-GB") === item.name.trim().toLocaleUpperCase("en-GB")));
  const pick = (item: ProfolioCharacter) => { setName(item.name.trim()); setHierarchy(wallHierarchy(item)); setColor(item.colour); };
  const unused = suggestions.filter((item) => !wall.characters.some((c) => c.name.toLocaleUpperCase("en-GB") === item.toLocaleUpperCase("en-GB")));
  const list = movements.split("\n").map((item) => item.trim()).filter(Boolean);
  const save = () => { if (name.trim() && list.length) onSave({ name: name.trim(), prefix: character ? undefined : prefix, hierarchy, movements: list, color: color || undefined }); };
  return <Modal title={character ? `Edit ${character.name}` : "Add character"} eyebrow="Story Wall" onClose={onClose} width={480}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!name.trim() || !list.length} onClick={save}>{character ? "Save" : "Add character"}</button></>}>
    {reason && <p className="sw-reason">{reason}</p>}
    {!character && fromBible.length > 0 && <div className="sw-from-profolio"><span>From Profolio (Character Bible)</span><div>{fromBible.map((item) => <button key={item.id} type="button" className={name.trim() === item.name.trim() ? "on" : ""} onClick={() => pick(item)}><i style={{ background: item.colour }}/>{item.name.trim()}<small>{item.importance}</small></button>)}</div></div>}
    <form onSubmit={(event) => { event.preventDefault(); save(); }}>
      <Field label="Name"><input autoFocus list="sw-script-characters" value={name} onChange={(event) => setName(event.target.value)}/></Field>
      <datalist id="sw-script-characters">{unused.map((item) => <option key={item} value={item}/>)}</datalist>
      {character ? <Field label="Card prefix" hint="Kept as it is so existing references never change."><input value={character.prefix} readOnly/></Field>
        : <Field label="Card prefix" hint={`Cards will be ${cleanPrefix(prefix || name) || "NAME"}-01, ${cleanPrefix(prefix || name) || "NAME"}-02…`}><input value={prefix} placeholder={cleanPrefix(name) || "e.g. SEGI"} onChange={(event) => setPrefix(event.target.value)}/></Field>}
      <div className="sw-two"><Field label="Role in the story"><select value={hierarchy} onChange={(event) => setHierarchy(event.target.value)}>{["Protagonist", "Antagonist", "Main", "Supporting", "Minor"].map((item) => <option key={item}>{item}</option>)}</select></Field>
        {character && <Field label="Colour"><input type="color" value={color || character.color} onChange={(event) => setColor(event.target.value)}/></Field>}</div>
      <Field label="Story movements (one per line, in order)"><textarea rows={4} value={movements} onChange={(event) => setMovements(event.target.value)}/></Field>
      {!character && unused.length > 0 && <p className="hint">Characters from the script are suggested as you type the name.</p>}
    </form>
  </Modal>;
}

function ImportDialog({ wall, text, filename, onClose, onConfirm }: { wall: StoryWall; text: string; filename: string; onClose(): void; onConfirm(ownerId: string, entries: ImportEntry[], sectionsAsMovements: boolean): void }) {
  const entries0 = useMemo(() => splitEntries(text, bestSplit(text)), [text]);
  // A file whose references start with a character's prefix (JOCHEBED-01) belongs to that character by default.
  const [ownerId, setOwnerId] = useState(() => wall.characters.find((item) => entries0.some((entry) => entry.ref.startsWith(`${item.prefix}-`)))?.id ?? wall.characters[0]?.id ?? "");
  const [mode, setMode] = useState<SplitMode>(() => bestSplit(text));
  const entries = useMemo(() => splitEntries(text, mode), [text, mode]);
  const sections = useMemo(() => sectionsOf(entries), [entries]);
  const [useSections, setUseSections] = useState(true);
  const owner = wall.characters.find((item) => item.id === ownerId);
  return <Modal title="Review exact breakdown import" eyebrow="Mode B" onClose={onClose} width={640}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!entries.length} onClick={() => onConfirm(ownerId, entries, Boolean(owner && sections.length && useSections))}>Commit {entries.length} as {entries.length === 1 ? "card" : "cards"}</button></>}>
    <p>Found <b>{entries.length}</b> {entries.length === 1 ? "entry" : "entries"} in <b>{filename}</b>. The text is kept exactly as written; references in the file (like MARA-03) are kept, and an entry starting with a scene heading (INT./EXT.) gets it as the card's heading. Nothing is added until you commit, and one Undo takes the whole import back.</p>
    <div className="sw-two">
      <Field label="Split into cards by"><select value={mode} onChange={(event) => setMode(event.target.value as SplitMode)}>{(Object.keys(SPLIT_LABELS) as SplitMode[]).map((key) => <option key={key} value={key}>{SPLIT_LABELS[key]}</option>)}</select></Field>
      <Field label="Cards belong to"><select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}><option value="">No character (SC-01, SC-02…)</option>{wall.characters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
    </div>
    {sections.length > 0 && (owner ? <label className="sw-check"><input type="checkbox" checked={useSections} onChange={(event) => setUseSections(event.target.checked)}/> Use the file's {sections.length} {sections.length === 1 ? "section" : "sections"} as {owner.name}'s movements ({sections.join(" · ")}), and put each card in its section</label>
      : <p className="sw-hint">The file has {sections.length} {sections.length === 1 ? "section" : "sections"} ({sections.join(" · ")}). Choose a character to use them as that character's movements.</p>)}
    <ol className="sw-preview">{entries.map((entry, i) => <li key={i}>{entry.section && entry.section !== entries[i - 1]?.section && <span className="sw-preview-section">{entry.section}</span>}<b>{entry.ref || "New reference"}</b><pre>{entry.text}</pre></li>)}</ol>
  </Modal>;
}

function CombineDialog({ wall, card, onClose, onConfirm }: { wall: StoryWall; card: StoryWallCard; onClose(): void; onConfirm(otherId: string, text: string): void }) {
  const here = placementOf(wall, card.id)?.containerId;
  const candidates = wall.cards.filter((item) => item.id !== card.id && (!here || placementOf(wall, item.id)?.containerId === here || !placementOf(wall, item.id)));
  const [other, setOther] = useState(""); const [text, setText] = useState(card.description);
  return <Modal title="Combine into a shared scene" eyebrow="Story Wall" onClose={onClose} width={560}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!other} onClick={() => onConfirm(other, text)}>Create shared scene</button></>}>
    <p>Pick the card that is the same encounter from another character's side. Both source cards are kept: {card.ref} becomes the shared scene and appears once in the breakdown; the other leaves the wall and is marked Needs review.</p>
    <Field label="Same encounter as"><select value={other} onChange={(event) => setOther(event.target.value)}><option value="">Choose a card…</option>{candidates.map((item) => <option key={item.id} value={item.id}>{item.ref} — {item.shortTitle}</option>)}</select></Field>
    <Field label="Shared scene description"><textarea rows={4} value={text} onChange={(event) => setText(event.target.value)}/></Field>
  </Modal>;
}

function ContainerDialog({ name: initial, episodeTitle, isNew, title, onClose, onSave }: { name: string; episodeTitle?: string; isNew: boolean; title?: string; onClose(): void; onSave(name: string, title: string): void }) {
  const [name, setName] = useState(initial);
  const [epTitle, setEpTitle] = useState(episodeTitle ?? "");
  const withTitle = episodeTitle !== undefined;
  return <Modal title={title ?? (isNew ? "Add episode or act" : "Rename")} eyebrow="Story Wall" onClose={onClose} width={400}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!name.trim()} onClick={() => onSave(name.trim(), epTitle.trim())}>{isNew ? "Add" : "Save"}</button></>}>
    <form onSubmit={(event) => { event.preventDefault(); if (name.trim()) onSave(name.trim(), epTitle.trim()); }}><Field label="Name"><input autoFocus value={name} onChange={(event) => setName(event.target.value)}/></Field>
      {withTitle && <Field label="Title (optional)"><input value={epTitle} placeholder="e.g. The Debt" onChange={(event) => setEpTitle(event.target.value)}/></Field>}<button type="submit" hidden/></form>
  </Modal>;
}

function BreakdownDialog({ title, wall, onClose, onSave }: { title: string; wall: StoryWall; onClose(): void; onSave(text: string): void }) {
  const [refs, setRefs] = useState(false); const [notes, setNotes] = useState(false);
  const order = presentationOrder(wall, { includeNotes: notes });
  const text = breakdownMarkdown(title, wall, { includeRefs: refs, includeNotes: notes });
  let n = 0;
  return <Modal title="Story breakdown" eyebrow="Generated from the wall" onClose={onClose} width={680}
    footer={<><button className="secondary" onClick={() => void navigator.clipboard?.writeText(text)}>Copy</button><button className="secondary" onClick={onClose}>Close</button><button className="primary" onClick={() => onSave(text)}>Save as Markdown…</button></>}>
    <p>{order.filter((item) => !isNote(item.card)).length} {order.filter((item) => !isNote(item.card)).length === 1 ? "scene" : "scenes"} in presentation order (episode by episode, as arranged). Shared scenes appear once; editorial notes are left out.</p>
    <label className="sw-check"><input type="checkbox" checked={refs} onChange={(event) => setRefs(event.target.checked)}/> Include card references</label>
    <label className="sw-check"><input type="checkbox" checked={notes} onChange={(event) => setNotes(event.target.checked)}/> Include sticky notes</label>
    <div className="sw-breakdown">{order.length ? order.map(({ card, container }, i) => <div key={card.id}>{(i === 0 || order[i - 1].container.id !== container.id) && <h4>{container.name}</h4>}
      {isNote(card) ? <p className="sw-breakdown-note">Note: {card.description}</p> : <p><b>{++n}. {sceneOf(wall, card.id) ? `${sceneOf(wall, card.id)} · ` : ""}{card.shortTitle || card.ref}</b>{refs && ` (${card.ref})`}{card.heading && card.heading !== card.shortTitle && <> — {card.heading}</>}<br/><FormattedText text={card.description}/></p>}</div>) : <p>No cards are placed in an episode or act yet.</p>}</div>
  </Modal>;
}

/** Card text with its **bold**, *italic* and _underline_ markers shown as formatting (line breaks kept). */
function FormattedText({ text }: { text: string }) {
  const chars = styledChars(text); const parts: React.ReactNode[] = [];
  for (let i = 0; i < chars.length;) {
    const c = chars[i]; let j = i + 1;
    while (j < chars.length && chars[j].bold === c.bold && chars[j].italic === c.italic && chars[j].underline === c.underline) j += 1;
    let node: React.ReactNode = chars.slice(i, j).map((item) => item.ch).join("");
    if (c.underline) node = <u>{node}</u>;
    if (c.italic) node = <i>{node}</i>;
    if (c.bold) node = <b>{node}</b>;
    parts.push(<Fragment key={i}>{node}</Fragment>); i = j;
  }
  return <>{parts}</>;
}

type CardSize = "full" | "compact" | "titles";
const CARD_SIZES: Record<CardSize, string> = { full: "Full", compact: "Compact (title and one line)", titles: "Titles only" };

/** A card's scene number in this episode. Clearing it brings the story reference back on the wall. */
function SceneNumberField({ wall, cardId, containerId, scene, editable, onCommit }: { wall: StoryWall; cardId: string; containerId: string; scene?: string; editable: boolean; onCommit(wall: StoryWall): void }) {
  const [value, setValue] = useState(scene ?? "");
  const position = cardsIn(wall, containerId).filter((item) => !isNote(item)).findIndex((item) => item.id === cardId) + 1;
  const suggestion = sceneLabel(wall, containerId, Math.max(1, position));
  const save = () => { if (value.trim() !== (scene ?? "")) onCommit(setScene(wall, cardId, value)); };
  return <div className="sw-scene-field"><label>Scene number<input value={value} disabled={!editable} placeholder={suggestion} onChange={(event) => setValue(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); save(); } }}/></label>
    {editable && (scene ? <button type="button" className="sw-mini" onClick={() => onCommit(setScene(wall, cardId, undefined))}>Clear</button>
      : <button type="button" className="sw-mini" onClick={() => onCommit(setScene(wall, cardId, suggestion))}>Use {suggestion}</button>)}
  </div>;
}
