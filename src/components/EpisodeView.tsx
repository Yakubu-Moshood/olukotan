import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { ChevronLeft, ChevronRight, Printer, X } from "lucide-react";
import { cardsIn, containerLabel, containersFor, isNote, placeCard, sceneOf, setContainerTitle, swapCards } from "../lib/story-wall";
import { printNode } from "../lib/print-node";
import type { StoryWall, StoryWallCard } from "../types";

/**
 * One episode (or act) on its own screen, as big cards in rows (3–6 per row), to read the episode as a whole once it's
 * arranged. Cards show their full text. Dragging a card onto another reorders the episode (left edge: before it; middle: swap; right
 * half: after it), exactly as on the wall. Double-click a card to edit it on the wall.
 */
/** Body text starts at this size (px) and shrinks in half-pixel steps to fit the tile, but never below the minimum. */
const MAX_TEXT = 15, MIN_TEXT = 10;

export function EpisodeView({ wall, containerId, editable, showRefs, onCommit, onClose, onOpenCard, onSwitch, renderText }: {
  wall: StoryWall; containerId: string; editable: boolean; showRefs: boolean;
  onCommit(wall: StoryWall): void; onClose(): void; onOpenCard(cardId: string): void; onSwitch(containerId: string): void;
  renderText(text: string): React.ReactNode;
}) {
  const list = containersFor(wall);
  const container = list.find((item) => item.id === containerId);
  const index = list.findIndex((item) => item.id === containerId);
  const [titleDraft, setTitleDraft] = useState(container?.title ?? "");
  useEffect(() => { setTitleDraft(container?.title ?? ""); }, [containerId, container?.title]);
  const saveTitle = () => { if (container && titleDraft.trim() !== (container.title ?? "")) onCommit(setContainerTitle(wall, container.id, titleDraft)); };
  const cards = cardsIn(wall, containerId);
  const [perRow, setPerRow] = useState(() => { try { const n = Number(localStorage.getItem("olukotan-storywall-per-row")); return n >= 3 && n <= 6 ? n : 5; } catch { return 5; } });
  const choosePerRow = (n: number) => { setPerRow(n); try { localStorage.setItem("olukotan-storywall-per-row", String(n)); } catch { /* this session only */ } };
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);

  // Every tile is the same size; each tile's text shrinks (down to a readable minimum) until it fits its tile.
  useLayoutEffect(() => {
    const root = grid.current; if (!root) return;
    const fit = () => root.querySelectorAll<HTMLElement>(".ep-card").forEach((card) => {
      let size = MAX_TEXT;
      card.style.fontSize = `${size}px`;
      while (size > MIN_TEXT && card.scrollHeight > card.clientHeight + 1) { size -= 0.5; card.style.fontSize = `${size}px`; }
      card.classList.toggle("overflowing", card.scrollHeight > card.clientHeight + 1);
    });
    fit();
    const observer = new ResizeObserver(() => fit());
    observer.observe(root);
    return () => observer.disconnect();
  });

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.altKey && event.key === "ArrowRight" && list[index + 1]) onSwitch(list[index + 1].id);
      if (event.altKey && event.key === "ArrowLeft" && list[index - 1]) onSwitch(list[index - 1].id);
    };
    document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key);
  }, [index, onClose, onSwitch, list]);

  if (!container) return null;
  /** Left edge: before the card; right edge: after it; the middle swaps the two cards. */
  const zoneOf = (event: DragEvent): "before" | "after" | "swap" => { const box = (event.currentTarget as HTMLElement).getBoundingClientRect(), at = (event.clientX - box.left) / box.width; return at < 0.28 ? "before" : at > 0.72 ? "after" : "swap"; };
  const drop = (event: DragEvent, target: StoryWallCard) => {
    event.preventDefault(); event.stopPropagation();
    const id = event.dataTransfer.getData("text/olukotan-card") || dragging; setDragging(null); setOver(null);
    if (!id || id === target.id || !editable) return;
    const zone = zoneOf(event);
    if (zone === "swap") { onCommit(swapCards(wall, id, target.id)); return; }
    const before = zone === "after" ? cards[cards.findIndex((item) => item.id === target.id) + 1]?.id ?? null : target.id;
    if (before === id) return;
    onCommit(placeCard(wall, id, containerId, before));
  };
  let sceneCount = 0;

  return <div className="ep-view" role="dialog" aria-modal="true" aria-label={`${containerLabel(container)} on its own`}>
    <header className="ep-top">
      <button className="icon-button" aria-label="Previous episode" title="Previous (Alt+←)" disabled={index <= 0} onClick={() => onSwitch(list[index - 1].id)}><ChevronLeft size={18}/></button>
      <div className="ep-title"><h2>{container.name}{editable ? <input className="ep-title-input" aria-label={`${container.name} title`} placeholder="Add a title" value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} onBlur={saveTitle} onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); if (event.key === "Escape") { event.stopPropagation(); setTitleDraft(container.title ?? ""); } }}/> : container.title ? <> · {container.title}</> : null}</h2>{container.summary && <p className="ep-summary">{container.summary}</p>}<span>{cards.filter((item) => !isNote(item)).length} scenes{cards.some(isNote) ? ` · ${cards.filter(isNote).length} sticky notes` : ""}{editable ? " · drag to reorder · double-click to edit" : " · double-click to open"}</span></div>
      <button className="icon-button" aria-label="Next episode" title="Next (Alt+→)" disabled={index >= list.length - 1} onClick={() => onSwitch(list[index + 1].id)}><ChevronRight size={18}/></button>
      <span className="ep-spacer"/>
      <label className="ep-per-row">Cards per row<select value={perRow} onChange={(event) => choosePerRow(Number(event.target.value))}>{[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      <button className="secondary" onClick={() => grid.current && printNode(grid.current, "A4 landscape")}><Printer size={15}/> Print</button>
      <button className="icon-button" aria-label="Close episode view" title="Close (Esc)" onClick={onClose}><X size={19}/></button>
    </header>
    <div className="ep-scroll">
      <div ref={grid} className="ep-grid" style={{ ["--per-row" as string]: perRow }} data-title={containerLabel(container)}>
        <h2 className="ep-print-title">{containerLabel(container)}</h2>
        {cards.length ? cards.map((card) => {
          const scene = isNote(card) ? undefined : sceneOf(wall, card.id);
          const owner = wall.characters.find((item) => item.id === card.ownerId);
          if (!isNote(card)) sceneCount += 1;
          const side = over === `${card.id}:before` ? "drop-before" : over === `${card.id}:after` ? "drop-after" : over === `${card.id}:swap` ? "drop-swap" : "";
          return <article key={card.id} className={`ep-card ${isNote(card) ? "note" : ""} ${card.id === dragging ? "dragging" : ""} ${side}`}
            style={isNote(card) ? { background: card.colour } : owner ? { ["--owner" as string]: owner.color } : undefined}
            draggable={editable} aria-label={isNote(card) ? "Sticky note" : `${scene ?? card.ref}: ${card.shortTitle}`}
            onDoubleClick={() => onOpenCard(card.id)}
            onDragStart={(event) => { event.dataTransfer.setData("text/olukotan-card", card.id); event.dataTransfer.effectAllowed = "move"; setDragging(card.id); }}
            onDragEnd={() => { setDragging(null); setOver(null); }}
            onDragOver={(event) => { if (!editable) return; event.preventDefault(); const key = `${card.id}:${zoneOf(event)}`; if (over !== key) setOver(key); }}
            onDrop={(event) => drop(event, card)}>
            {isNote(card) ? <p className="ep-text">{renderText(card.description)}</p> : <>
              <div className="ep-head"><span className="ep-num">{scene ?? card.ref}</span>{scene && showRefs && <span className="ep-ref">{card.ref}</span>}<span className="ep-order">#{sceneCount}</span></div>
              <h3>{card.shortTitle || "Untitled scene"}</h3>
              {card.heading && card.heading !== card.shortTitle && <p className="ep-heading">{card.heading}</p>}
              <p className="ep-text">{card.description ? renderText(card.description) : <em>No description yet.</em>}</p>
              {owner && <span className="ep-owner"><i style={{ background: owner.color }}/>{owner.name}</span>}
            </>}
          </article>;
        }) : <p className="ep-empty">No cards in {container.name} yet. Drag cards into it on the wall.</p>}
      </div>
    </div>
  </div>;
}
