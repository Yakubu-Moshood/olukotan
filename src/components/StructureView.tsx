import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, HelpCircle, LayoutList, Pencil, Plus, Save, Sparkles, StickyNote, Trash2, Undo2, X } from "lucide-react";
import { askAi, type AiSettings } from "../lib/ai-breakdown";
import { parseQuestions } from "../lib/story-idea";
import {
  addBeatAfter, addCardForBeat, addEpisode, cardsByBeat, deleteCustomTemplate, dropLeftover, emptyStructure, episodesFromWall, filledCount, findTemplate,
  loadCustomTemplates, moveBeat, removeBeat, restoreLeftover, saveCustomTemplate, startingMode, structureGapsPrompt, structureGapsRequest, switchOutline,
  targetLabel, updateBeat,
} from "../lib/structure";
import { BLANK_TEMPLATE, SEASON_TEMPLATE, STRUCTURE_TEMPLATES, suggestedFor, type StructureTemplate } from "../lib/structure-templates";
import type { StoryStructure, StoryWall, StructureBeat, StructureOutline } from "../types";
import { Modal } from "./dialogs/Modal";

type Where = "film" | "season" | string;

/**
 * Structure: find the shape of the story. The writer picks or makes a structure and writes each beat; Olukotan explains
 * the beats and asks questions. Story Wall links are only made by the writer (a beat tag on a card, or "Add a card for
 * this beat"); nothing is assigned, moved or written for them.
 */
export function StructureView({ structure: saved, wall, genre, logline, readOnly, aiSettings, onAiSettings, onChange, onWallChange, onOpenWall, onNotice }: {
  structure?: StoryStructure; wall?: StoryWall; genre: string; logline: string; readOnly?: boolean;
  aiSettings?: AiSettings | null; onAiSettings?(): void;
  onChange(value: StoryStructure): void; onWallChange(value: StoryWall): void; onOpenWall(): void; onNotice(text: string): void;
}) {
  const [custom, setCustom] = useState<StructureTemplate[]>(() => loadCustomTemplates());
  const base = useMemo(() => saved ?? emptyStructure(startingMode(wall)), [saved, wall]);
  const structure = useMemo(() => base.mode === "series" ? episodesFromWall(base, wall, custom) : base, [base, wall, custom]);
  const [where, setWhere] = useState<Where>(() => structure.mode === "film" ? "film" : "season");
  const [picker, setPicker] = useState<Where | "episodes" | null>(null);
  const [editing, setEditing] = useState(false);
  const [savingAs, setSavingAs] = useState<string | null>(null);
  const [gaps, setGaps] = useState<string[] | null>(null);
  const [asking, setAsking] = useState(false);
  const editable = !readOnly;
  const set = (next: StoryStructure) => onChange({ ...next, updatedAt: new Date().toISOString() });
  const tagged = useMemo(() => cardsByBeat(wall), [wall]);

  const current = structure.mode === "film" ? "film" : where === "film" ? "season" : where;
  useEffect(() => { if (structure.mode === "series" && current !== "season" && !structure.episodes.some((episode) => episode.id === current)) setWhere("season"); }, [structure, current]);
  const outline: StructureOutline = current === "film" ? structure.film : current === "season" ? structure.season : structure.episodes.find((episode) => episode.id === current)?.outline ?? structure.season;
  const setOutline = (next: StructureOutline) => {
    if (current === "film") set({ ...structure, film: next });
    else if (current === "season") set({ ...structure, season: next });
    else set({ ...structure, episodes: structure.episodes.map((episode) => episode.id === current ? { ...episode, outline: next } : episode) });
  };
  const length = current === "film" || current === "season" ? structure.length : structure.episodeLength;
  const episode = structure.episodes.find((item) => item.id === current);
  const { filled, total } = filledCount(outline);
  const groups = groupBeats(outline.beats);

  const choose = (template: StructureTemplate) => {
    if (picker === "episodes") { set({ ...structure, episodeTemplateId: template.id }); onNotice(`New episodes will start with ${template.name}.`); }
    else { const next = switchOutline(outline, template); setOutline(next); if (next.leftovers.length > outline.leftovers.length) onNotice(`Switched to ${template.name}. Beats that didn't fit are kept under "From your earlier structure".`); }
    setPicker(null);
  };
  const askGaps = async () => {
    if (!aiSettings) { onAiSettings?.(); return; }
    setAsking(true);
    try { setGaps(parseQuestions(await askAi(aiSettings, structureGapsRequest(structure, logline), fetch, { system: structureGapsPrompt(), maxTokens: 700 }))); }
    catch (error) { onNotice(`The AI couldn't look at it just now: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setAsking(false); }
  };
  const addCard = (beat: StructureBeat) => {
    if (!wall) { onNotice("Create the Story Wall first, then you can add cards from your beats."); return; }
    onWallChange(addCardForBeat(wall, beat));
    onNotice(`A card for "${beat.title}" is at the top of Unassigned on the Story Wall.`);
  };

  return <div className="structure">
    <header className="si-top">
      <div className="pf-brand"><LayoutList size={20}/><div><h2>Structure</h2><em>Find the shape of your story</em></div></div>
      <div className="si-tabs" role="radiogroup" aria-label="Film or series">
        {(["film", "series"] as const).map((mode) => <button key={mode} role="radio" aria-checked={structure.mode === mode} className={structure.mode === mode ? "on" : ""} disabled={!editable}
          onClick={() => { set({ ...structure, mode }); setWhere(mode === "film" ? "film" : "season"); }}>{mode === "film" ? "Film" : "Series"}</button>)}
      </div>
      <span className="pf-spacer"/>
      <label className="sw-switch" title="Show roughly where each beat lands. Off by default: a first draft shouldn't be written to the clock.">
        <input type="checkbox" role="switch" checked={structure.showTargets} disabled={!editable} onChange={() => set({ ...structure, showTargets: !structure.showTargets })}/><span aria-hidden="true"/>Page / time targets</label>
      {structure.showTargets && <span className="st-length">
        <input type="number" min={1} max={600} aria-label={structure.mode === "series" && current !== "season" ? "Episode length" : "Length"} value={length} disabled={!editable}
          onChange={(event) => { const value = Math.max(1, Number(event.target.value) || 1); set(current === "film" || current === "season" ? { ...structure, length: value } : { ...structure, episodeLength: value }); }}/>
        <select aria-label="Unit" value={structure.targetUnit} disabled={!editable} onChange={(event) => set({ ...structure, targetUnit: event.target.value as "pages" | "minutes" })}><option value="pages">pages</option><option value="minutes">minutes</option></select>
      </span>}
      <button className="secondary" disabled={asking} onClick={() => void askGaps()} title="The AI reads your beats and asks about the empty or thin ones. It won't write anything."><Sparkles size={15}/> {asking ? "Reading…" : "What's missing?"}</button>
    </header>

    {structure.mode === "series" && <nav className="st-episodes" aria-label="Season and episodes">
      <button className={current === "season" ? "on" : ""} onClick={() => setWhere("season")}>Season</button>
      {structure.episodes.map((item) => { const count = filledCount(item.outline); return <button key={item.id} className={current === item.id ? "on" : ""} onClick={() => setWhere(item.id)}>{item.label}<small>{count.filled}/{count.total}</small></button>; })}
      {editable && <button className="st-add-ep" onClick={() => { const made = addEpisode(structure, undefined, custom); set(made.structure); setWhere(made.episode.id); }}><Plus size={13}/> Episode</button>}
      {editable && <button className="link-button st-ep-template" onClick={() => setPicker("episodes")}>New episodes use: {findTemplate(structure.episodeTemplateId, custom).name}</button>}
    </nav>}

    <div className="st-body">
      <section className="st-main">
        {gaps && <div className="st-gaps"><div className="si-q-head"><b>Questions about your structure</b><button className="icon-button" aria-label="Close questions" onClick={() => setGaps(null)}><X size={14}/></button></div>
          <ul className="si-gap-list">{gaps.map((question) => <li key={question}>{question}</li>)}</ul></div>}
        <div className="st-outline-head">
          <div>
            {episode && editable ? <input className="st-ep-name" aria-label="Episode name" value={episode.label} onChange={(event) => set({ ...structure, episodes: structure.episodes.map((item) => item.id === episode.id ? { ...item, label: event.target.value } : item) })}/> : null}
            <h3>{outline.templateName}</h3>
            <small>{filled} of {total} beats written{structure.mode === "series" && current === "season" ? " · the season as one story" : ""}</small>
          </div>
          <span className="pf-spacer"/>
          {editable && <button className="secondary" onClick={() => setPicker(current)}>Change structure…</button>}
          {editable && <button className={`secondary ${editing ? "on" : ""}`} aria-pressed={editing} onClick={() => setEditing(!editing)}><Pencil size={14}/> {editing ? "Done editing" : "Edit beats"}</button>}
          {editable && <button className="secondary" onClick={() => setSavingAs(outline.templateName.replace(/ \(edited\)$/u, ""))} title="Keep this structure to use in other projects"><Save size={14}/> Save as my structure…</button>}
          {episode && editable && <button className="icon-button" aria-label={`Remove ${episode.label}`} title="Remove this episode's structure" onClick={() => { if (window.confirm(`Remove ${episode.label}'s structure? Its beats will be lost.`)) { set({ ...structure, episodes: structure.episodes.filter((item) => item.id !== episode.id) }); setWhere("season"); } }}><Trash2 size={15}/></button>}
        </div>

        {groups.map((group) => <div key={group.name ?? "all"} className="st-group">
          {group.name && <h4 className="st-group-name">{group.name}</h4>}
          {group.beats.map((beat) => <BeatCard key={beat.id} beat={beat} editing={editing} editable={editable} target={structure.showTargets ? targetLabel(beat, length, structure.targetUnit) : null}
            cards={tagged.get(beat.id) ?? []} hasWall={Boolean(wall)} first={outline.beats[0]?.id === beat.id} last={outline.beats.at(-1)?.id === beat.id}
            onChange={(patch) => setOutline(updateBeat(outline, beat.id, patch))} onMove={(by) => setOutline(moveBeat(outline, beat.id, by))}
            onRemove={() => setOutline(removeBeat(outline, beat.id))} onAddAfter={() => setOutline(addBeatAfter(outline, beat.id).outline)}
            onAddCard={() => addCard(beat)} onOpenWall={onOpenWall}/>)}
        </div>)}
        {editing && editable && <button className="pf-add-minor" onClick={() => setOutline(addBeatAfter(outline, null).outline)}><Plus size={14}/> Add a beat at the end</button>}

        {outline.leftovers.length > 0 && <details className="pf-section st-leftovers" open>
          <summary><b>From your earlier structure</b><span>{outline.leftovers.length} kept: nothing you wrote is lost</span><ChevronDown size={16}/></summary>
          <div className="st-leftover-list">{outline.leftovers.map((beat) => <div key={beat.id} className="st-leftover"><b>{beat.title}</b><p>{beat.text}</p>
            {editable && <div><button className="secondary" onClick={() => setOutline(restoreLeftover(outline, beat.id))}><Undo2 size={13}/> Put back as a beat</button>
              <button className="link-button" onClick={() => { if (window.confirm(`Remove "${beat.title}" for good?`)) setOutline(dropLeftover(outline, beat.id)); }}>Remove</button></div>}</div>)}</div>
        </details>}
        <div className="st-next"><button className="primary" onClick={onOpenWall}>Next: the Story Wall <span aria-hidden="true">→</span></button></div>
      </section>
    </div>

    {picker && <StructurePicker forEpisodes={picker === "episodes"} season={picker === "season"} currentId={picker === "episodes" ? structure.episodeTemplateId : outline.templateId} genre={genre}
      custom={custom} written={picker !== "episodes" && filled > 0} onClose={() => setPicker(null)} onChoose={choose}
      onDeleteCustom={(id) => setCustom(deleteCustomTemplate(id))}/>}
    {savingAs !== null && <Modal title="Save as my structure" eyebrow="Structure" onClose={() => setSavingAs(null)} width={440}
      footer={<><button className="secondary" onClick={() => setSavingAs(null)}>Cancel</button><button className="primary" disabled={!savingAs.trim()} onClick={() => { setCustom(saveCustomTemplate(outline, savingAs)); setSavingAs(null); onNotice(`"${savingAs.trim()}" saved. It's under My structures in any project on this device.`); }}><Save size={14}/> Save</button></>}>
      <p className="hint">Saves the beats, their descriptions and questions (not what you wrote in them), so you can start other projects with this shape.</p>
      <label className="st-save-name">Name<input autoFocus value={savingAs} onChange={(event) => setSavingAs(event.target.value)}/></label>
    </Modal>}
  </div>;
}

function groupBeats(beats: StructureBeat[]): { name?: string; beats: StructureBeat[] }[] {
  const out: { name?: string; beats: StructureBeat[] }[] = [];
  for (const beat of beats) { const last = out.at(-1); if (last && last.name === beat.group) last.beats.push(beat); else out.push({ name: beat.group, beats: [beat] }); }
  return out;
}

function BeatCard({ beat, editing, editable, target, cards, hasWall, first, last, onChange, onMove, onRemove, onAddAfter, onAddCard, onOpenWall }: {
  beat: StructureBeat; editing: boolean; editable: boolean; target: string | null; cards: { id: string; ref: string; title: string }[]; hasWall: boolean; first: boolean; last: boolean;
  onChange(patch: Partial<StructureBeat>): void; onMove(by: -1 | 1): void; onRemove(): void; onAddAfter(): void; onAddCard(): void; onOpenWall(): void;
}) {
  const [asking, setAsking] = useState(false);
  const [showCards, setShowCards] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = box.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.min(360, el.scrollHeight + 2)}px`; } }, [beat.text]);
  return <article className={`st-beat ${beat.text.trim() ? "written" : ""}`} aria-label={beat.title}>
    <div className="st-beat-head">
      {editing ? <input className="st-beat-title-input" aria-label="Beat name" value={beat.title} onChange={(event) => onChange({ title: event.target.value })}/> : <h5>{beat.title}</h5>}
      {target && <span className="st-target">{target}</span>}
      {beat.questions.length > 0 && <button className={`pf-ask ${asking ? "on" : ""}`} aria-label={`Questions for ${beat.title}`} aria-expanded={asking} onClick={() => setAsking(!asking)}><HelpCircle size={14}/></button>}
      <span className="pf-spacer"/>
      {editing && <span className="st-beat-tools">
        <button className="icon-button" aria-label="Move up" disabled={first} onClick={() => onMove(-1)}><ArrowUp size={14}/></button>
        <button className="icon-button" aria-label="Move down" disabled={last} onClick={() => onMove(1)}><ArrowDown size={14}/></button>
        <button className="icon-button" aria-label="Add a beat after this" onClick={onAddAfter}><Plus size={14}/></button>
        <button className="icon-button" aria-label={`Remove ${beat.title}`} onClick={onRemove}><Trash2 size={14}/></button>
      </span>}
    </div>
    {editing ? <input className="st-what-input" aria-label="What this beat does" value={beat.what} placeholder="What this beat does (optional)" onChange={(event) => onChange({ what: event.target.value })}/>
      : beat.what && <p className="st-what">{beat.what}</p>}
    {asking && <ul className="pf-questions">{beat.questions.map((question) => <li key={question}>{question}</li>)}</ul>}
    <textarea ref={box} aria-label={`Your ${beat.title}`} rows={2} value={beat.text} disabled={!editable} placeholder="Your beat, in your own words…" onChange={(event) => onChange({ text: event.target.value })}/>
    <div className="st-beat-foot">
      {cards.length ? <button className="st-cards-link" onClick={() => setShowCards(!showCards)}>{cards.length} {cards.length === 1 ? "card" : "cards"} on the Story Wall</button>
        : <span className="st-no-cards">No Story Wall cards yet</span>}
      {editable && <button className="link-button" disabled={!hasWall} title={hasWall ? "Adds a card with this beat's text to the top of Unassigned" : "Create the Story Wall first"} onClick={onAddCard}><StickyNote size={13}/> Add a card for this beat</button>}
    </div>
    {showCards && <ul className="st-card-list">{cards.map((card) => <li key={card.id}><b>{card.ref}</b> {card.title}</li>)}<li><button className="link-button" onClick={onOpenWall}>Open the Story Wall →</button></li></ul>}
  </article>;
}

function StructurePicker({ forEpisodes, season, currentId, genre, custom, written, onClose, onChoose, onDeleteCustom }: {
  forEpisodes: boolean; season: boolean; currentId: string; genre: string; custom: StructureTemplate[]; written: boolean;
  onClose(): void; onChoose(template: StructureTemplate): void; onDeleteCustom(id: string): void;
}) {
  const suggested = suggestedFor(genre);
  const built = STRUCTURE_TEMPLATES;
  const card = (template: StructureTemplate, own = false) => <div key={template.id} className={`st-pick ${template.id === currentId ? "current" : ""}`}>
    <button className="st-pick-main" onClick={() => onChoose(template)}>
      <span className="st-pick-name"><b>{template.name}</b>{template.id === currentId && <em>Current</em>}{suggested.has(template.id) && <em className="st-suggest">Suggested for your genre</em>}</span>
      {template.by && <small className="st-pick-by">{template.by}</small>}
      <span className="st-pick-summary">{template.summary}</span>
      <span className="st-pick-often">Often used for: {template.oftenFor}</span>
      <span className="st-pick-beats">{template.beats.length} beats: {template.beats.map((beat) => beat.title).join(" · ")}</span>
    </button>
    {own && <button className="icon-button" aria-label={`Delete ${template.name}`} onClick={() => { if (window.confirm(`Delete "${template.name}" from My structures?`)) onDeleteCustom(template.id); }}><Trash2 size={14}/></button>}
  </div>;
  return <Modal title={forEpisodes ? "Structure for new episodes" : season ? "Structure for the season" : "Choose a structure"} eyebrow="Structure" onClose={onClose} width={880}
    footer={<button className="secondary" onClick={onClose}>Cancel</button>}>
    {written && <p className="hint">Switching keeps what you wrote: beats that mean the same thing (like the Midpoint) carry across, and anything that doesn't fit is kept under "From your earlier structure".</p>}
    {forEpisodes && <p className="hint">Episodes you add from now on start with this. Episodes already made keep theirs.</p>}
    {!genre.trim() && <p className="hint">Tip: fill in Genre and tone in Story Idea and matching structures are marked "Suggested for your genre". Any structure works for any story.</p>}
    <div className="st-pick-grid">
      {season && card(SEASON_TEMPLATE)}
      {built.map((template) => card(template))}
      {custom.length > 0 && <h4 className="st-pick-heading">My structures</h4>}
      {custom.map((template) => card(template, true))}
      {card(BLANK_TEMPLATE)}
    </div>
  </Modal>;
}
