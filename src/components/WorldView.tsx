import { useMemo, useRef, useState } from "react";
import { BookOpen, Check, Globe2, HelpCircle, ImagePlus, Lightbulb, MapPin, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import {
  blankLocation, emptyWorld, genreRuleQuestions, GUIDE, locationUses, newId, startHere, unlistedLocations, worldFlags, type WorldSection,
} from "../lib/world";
import type { ScreenplayElement } from "../lib/screenplay-elements";
import type { StoryWall, StoryWorld, WorldLocation } from "../types";

const LANGUAGES = ["Yoruba", "Igbo", "Hausa", "Pidgin", "Edo", "Efik", "Ijaw", "Urhobo", "Tiv", "Fulfulde", "Kanuri", "Ibibio", "Twi", "Swahili", "Zulu", "Arabic", "French", "English"];

/**
 * World: build the world your story lives in. Locations, rules, history, a glossary and (for series) the story so far.
 * Each section says why it matters, asks questions, shows an invented example and common mistakes; nothing is written
 * for the writer. Locations link both ways with the script and Story Wall, as suggestions only.
 */
export function WorldView({ world: saved, elements, wall, genre, isSeries, readOnly, onChange, onJump, onOpenWall, onNotice }: {
  world?: StoryWorld; elements: ScreenplayElement[]; wall?: StoryWall; genre: string; isSeries: boolean; readOnly?: boolean;
  onChange(value: StoryWorld): void; onJump(index: number): void; onOpenWall(): void; onNotice(text: string): void;
}) {
  const world = saved ?? emptyWorld();
  const editable = !readOnly;
  const [section, setSection] = useState<WorldSection>("locations");
  const set = (patch: Partial<StoryWorld>) => onChange({ ...world, ...patch, updatedAt: new Date().toISOString() });
  const uses = useMemo(() => locationUses(world, elements, wall), [world, elements, wall]);
  const unlisted = useMemo(() => unlistedLocations(world, elements, wall), [world, elements, wall]);
  const flags = useMemo(() => worldFlags(world, uses), [world, uses]);
  const checklist = startHere(world);
  const sections: { id: WorldSection; label: string; count: number }[] = [
    { id: "locations", label: "Locations", count: world.locations.length }, { id: "rules", label: "Rules", count: world.rules.length },
    { id: "history", label: "History", count: world.timeline.length + (world.history.trim() ? 1 : 0) }, { id: "glossary", label: "Glossary", count: world.glossary.length },
    ...(isSeries || world.storySoFar.length ? [{ id: "story-so-far" as const, label: "Story so far", count: world.storySoFar.length }] : []),
  ];

  return <div className="world">
    <header className="si-top">
      <div className="pf-brand"><Globe2 size={20}/><div><h2>World</h2><em>Build the world your story lives in</em></div></div>
      <nav className="si-tabs" role="tablist" aria-label="World sections">{sections.map((item) => <button key={item.id} role="tab" aria-selected={section === item.id} className={section === item.id ? "on" : ""} onClick={() => setSection(item.id)}>
        {item.label}{item.count > 0 && <small className="wd-count">{item.count}</small>}</button>)}</nav>
      <span className="pf-spacer"/>
      {world.welcomeClosed && <button className="secondary" onClick={() => set({ welcomeClosed: false })}><Lightbulb size={14}/> Start here</button>}
      <label className="sw-switch" title="Gentle notes about places used but not described, and rules without a consequence"><input type="checkbox" role="switch" checked={!world.flagsOff} disabled={!editable} onChange={() => set({ flagsOff: !world.flagsOff })}/><span aria-hidden="true"/>Notes</label>
    </header>
    <div className="wd-body"><div className="wd-main">
      {!world.welcomeClosed && <section className="wd-welcome" aria-label="Welcome to World">
        <div className="wd-welcome-text"><h3><Lightbulb size={17}/> What World is for</h3>
          <p>World is your reference for <b>where</b> your story happens, the <b>rules</b> it follows, and <b>what happened before</b> page one.</p>
          <p>Fill it in before you plan scenes and keep coming back to it while you write: it keeps places, rules and words consistent from the first scene to the last.</p>
          <p>Start small. You don't need everything, only what your story actually uses.</p></div>
        <div className="wd-checklist"><b>Start here</b><ul>{checklist.map((item) => <li key={item.label} className={item.done ? "done" : ""}><span>{item.done ? <Check size={13}/> : null}</span>{item.label}</li>)}</ul>
          <button className="secondary" onClick={() => set({ welcomeClosed: true })}>{checklist.every((item) => item.done) ? "Done, close" : "Got it, close"}</button></div>
      </section>}
      {!world.flagsOff && flags.length > 0 && <section className="wd-flags" aria-label="Notes"><b><TriangleAlert size={14}/> Notes</b><ul>{flags.slice(0, 6).map((flag) => <li key={flag}>{flag}</li>)}</ul>{flags.length > 6 && <small>and {flags.length - 6} more</small>}</section>}

      <Guide section={section} genre={genre}/>

      {section === "locations" && <Locations world={world} uses={uses} unlisted={unlisted} editable={editable} set={set} onJump={onJump} onOpenWall={onOpenWall} onNotice={onNotice}/>}

      {section === "rules" && <section className="wd-list">
        {world.rules.map((rule, index) => <div key={rule.id} className="wd-item wd-rule">
          <span className="wd-num">{index + 1}</span>
          <label>Rule<textarea rows={2} value={rule.rule} placeholder="e.g. Nothing is sold in the market without Iya Ọja's blessing" disabled={!editable} onChange={(event) => set({ rules: world.rules.map((item) => item.id === rule.id ? { ...item, rule: event.target.value } : item) })}/></label>
          <label>What happens when it's broken<textarea rows={2} value={rule.broken} placeholder="The consequence, and who enforces it" disabled={!editable} onChange={(event) => set({ rules: world.rules.map((item) => item.id === rule.id ? { ...item, broken: event.target.value } : item) })}/></label>
          {editable && <button className="icon-button" aria-label={`Remove rule ${index + 1}`} onClick={() => set({ rules: world.rules.filter((item) => item.id !== rule.id) })}><Trash2 size={14}/></button>}
        </div>)}
        {editable && <button className="pf-add-minor" onClick={() => set({ rules: [...world.rules, { id: newId("rule"), rule: "", broken: "" }] })}><Plus size={14}/> Add a rule</button>}
      </section>}

      {section === "history" && <section className="wd-list">
        <label className="wd-block">History and backstory<textarea rows={8} value={world.history} placeholder="What happened before page one that still matters…" disabled={!editable} onChange={(event) => set({ history: event.target.value })}/>
          <small className="pp-count">{world.history.trim() ? world.history.trim().split(/\s+/u).length : 0} words</small></label>
        <h4 className="wd-sub">Timeline <small>(optional)</small></h4>
        {world.timeline.map((event) => <div key={event.id} className="wd-item wd-timeline">
          <input aria-label="When" value={event.when} placeholder="When (e.g. 2004, 20 years ago)" disabled={!editable} onChange={(e) => set({ timeline: world.timeline.map((item) => item.id === event.id ? { ...item, when: e.target.value } : item) })}/>
          <input aria-label="What happened" value={event.what} placeholder="What happened" disabled={!editable} onChange={(e) => set({ timeline: world.timeline.map((item) => item.id === event.id ? { ...item, what: e.target.value } : item) })}/>
          {editable && <button className="icon-button" aria-label="Remove event" onClick={() => set({ timeline: world.timeline.filter((item) => item.id !== event.id) })}><Trash2 size={14}/></button>}
        </div>)}
        {editable && <button className="pf-add-minor" onClick={() => set({ timeline: [...world.timeline, { id: newId("time"), when: "", what: "" }] })}><Plus size={14}/> Add an event</button>}
      </section>}

      {section === "glossary" && <section className="wd-list">
        <datalist id="wd-languages">{LANGUAGES.map((item) => <option key={item} value={item}/>)}</datalist>
        {world.glossary.length > 0 && <div className="wd-gloss-head"><span>Term</span><span>Language</span><span>Meaning</span><span>Pronunciation</span><span/></div>}
        {[...world.glossary].map((term) => <div key={term.id} className="wd-item wd-gloss">
          <input aria-label="Term" value={term.term} placeholder="Wahala" disabled={!editable} onChange={(e) => set({ glossary: world.glossary.map((item) => item.id === term.id ? { ...item, term: e.target.value } : item) })}/>
          <input aria-label="Language" list="wd-languages" value={term.language} placeholder="Pidgin" disabled={!editable} onChange={(e) => set({ glossary: world.glossary.map((item) => item.id === term.id ? { ...item, language: e.target.value } : item) })}/>
          <input aria-label="Meaning" value={term.meaning} placeholder="Trouble, problems" disabled={!editable} onChange={(e) => set({ glossary: world.glossary.map((item) => item.id === term.id ? { ...item, meaning: e.target.value } : item) })}/>
          <input aria-label="Pronunciation" value={term.pronunciation} placeholder="wah-HAH-lah" disabled={!editable} onChange={(e) => set({ glossary: world.glossary.map((item) => item.id === term.id ? { ...item, pronunciation: e.target.value } : item) })}/>
          {editable && <button className="icon-button" aria-label={`Remove ${term.term || "term"}`} onClick={() => set({ glossary: world.glossary.filter((item) => item.id !== term.id) })}><Trash2 size={14}/></button>}
        </div>)}
        {editable && <button className="pf-add-minor" onClick={() => set({ glossary: [...world.glossary, { id: newId("term"), term: "", language: "", meaning: "", pronunciation: "" }] })}><Plus size={14}/> Add a term</button>}
        {world.glossary.length > 1 && <button className="link-button" onClick={() => set({ glossary: [...world.glossary].sort((a, b) => a.term.localeCompare(b.term)) })}>Sort A–Z</button>}
      </section>}

      {section === "story-so-far" && <section className="wd-list">
        {world.storySoFar.map((entry) => <div key={entry.id} className="wd-item wd-recap">
          <input aria-label="Season" value={entry.season} placeholder="Season 1" disabled={!editable} onChange={(e) => set({ storySoFar: world.storySoFar.map((item) => item.id === entry.id ? { ...item, season: e.target.value } : item) })}/>
          <textarea aria-label="Recap" rows={5} value={entry.text} placeholder="Where every main character ended the season, and what's still unanswered…" disabled={!editable} onChange={(e) => set({ storySoFar: world.storySoFar.map((item) => item.id === entry.id ? { ...item, text: e.target.value } : item) })}/>
          {editable && <button className="icon-button" aria-label="Remove recap" onClick={() => set({ storySoFar: world.storySoFar.filter((item) => item.id !== entry.id) })}><Trash2 size={14}/></button>}
        </div>)}
        {editable && <button className="pf-add-minor" onClick={() => set({ storySoFar: [...world.storySoFar, { id: newId("recap"), season: `Season ${world.storySoFar.length + 1}`, text: "" }] })}><Plus size={14}/> Add a season recap</button>}
      </section>}
    </div></div>
  </div>;
}

/** Why this section matters, plus questions, an invented example and common mistakes (opened when wanted). */
function Guide({ section, genre }: { section: WorldSection; genre: string }) {
  const guide = GUIDE[section];
  const [open, setOpen] = useState<"questions" | "example" | "mistakes" | null>(null);
  const extra = section === "rules" ? genreRuleQuestions(genre) : [];
  const toggle = (which: typeof open) => setOpen(open === which ? null : which);
  return <section className="wd-guide" aria-label="Guidance">
    <p className="wd-why">{guide.why}</p>
    <div className="wd-guide-buttons">
      <button className={open === "questions" ? "on" : ""} aria-expanded={open === "questions"} onClick={() => toggle("questions")}><HelpCircle size={13}/> Questions{extra.length ? ` (+ ${extra.map((item) => item.genre.toLowerCase()).join(", ")})` : ""}</button>
      <button className={open === "example" ? "on" : ""} aria-expanded={open === "example"} onClick={() => toggle("example")}><BookOpen size={13}/> See an example</button>
      <button className={open === "mistakes" ? "on" : ""} aria-expanded={open === "mistakes"} onClick={() => toggle("mistakes")}><TriangleAlert size={13}/> Common mistakes</button>
    </div>
    {open === "questions" && <div className="wd-guide-panel"><ul>{guide.questions.map((question) => <li key={question}>{question}</li>)}</ul>
      {extra.map((set) => <div key={set.genre}><h5>For your {set.genre.toLowerCase()} story</h5><ul>{set.questions.map((question) => <li key={question}>{question}</li>)}</ul></div>)}</div>}
    {open === "example" && <div className="wd-guide-panel wd-example"><h5>{guide.example.title}</h5>{guide.example.lines.map((line) => <p key={line}>{line}</p>)}<small>An invented example to show the idea. Nothing is copied into your project.</small></div>}
    {open === "mistakes" && <div className="wd-guide-panel"><ul>{guide.mistakes.map((mistake) => <li key={mistake}>{mistake}</li>)}</ul></div>}
  </section>;
}

function Locations({ world, uses, unlisted, editable, set, onJump, onOpenWall, onNotice }: {
  world: StoryWorld; uses: ReturnType<typeof locationUses>; unlisted: ReturnType<typeof unlistedLocations>; editable: boolean;
  set(patch: Partial<StoryWorld>): void; onJump(index: number): void; onOpenWall(): void; onNotice(text: string): void;
}) {
  const update = (id: string, patch: Partial<WorldLocation>) => set({ locations: world.locations.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const add = (name = "") => { const location = blankLocation(name); set({ locations: [...world.locations, location] }); return location; };
  const titleCase = (name: string) => name.toLocaleLowerCase("en-GB").replace(/(^|[\s'’-])(\p{L})/gu, (match) => match.toLocaleUpperCase("en-GB")).replace(/(['’])S\b/gu, "$1s");
  return <section className="wd-list">
    {editable && unlisted.length > 0 && <div className="wd-unlisted">
      <b><MapPin size={14}/> Found in your script or Story Wall, not in World yet</b>
      <ul>{unlisted.slice(0, 12).map((item) => <li key={item.name}><span><b>{item.name}</b> <small>used {item.count}×</small>{item.maybe && <small className="wd-maybe">might be the same place as <b>{item.maybe}</b>: check the spelling in your scene headings</small>}</span>
        <button className="secondary" onClick={() => { add(titleCase(item.name)); onNotice(`${titleCase(item.name)} added to World. Now describe it.`); }}><Plus size={13}/> Add</button></li>)}</ul>
    </div>}
    {world.locations.map((location) => <LocationCard key={location.id} location={location} use={uses.get(location.id)} editable={editable} onChange={(patch) => update(location.id, patch)}
      onRemove={() => { if (window.confirm(`Remove ${location.name || "this location"} from World? Scene headings in your script aren't changed.`)) set({ locations: world.locations.filter((item) => item.id !== location.id) }); }}
      onJump={onJump} onOpenWall={onOpenWall} onNotice={onNotice}/>)}
    {editable && <button className="pf-add-minor" onClick={() => add()}><Plus size={14}/> Add a location</button>}
    {!world.locations.length && <p className="hint">Start with the three places your story keeps coming back to.</p>}
  </section>;
}

function LocationCard({ location, use, editable, onChange, onRemove, onJump, onOpenWall, onNotice }: {
  location: WorldLocation; use?: ReturnType<typeof locationUses> extends Map<string, infer U> ? U : never; editable: boolean;
  onChange(patch: Partial<WorldLocation>): void; onRemove(): void; onJump(index: number): void; onOpenWall(): void; onNotice(text: string): void;
}) {
  const [showUses, setShowUses] = useState(false);
  const picture = useRef<HTMLInputElement>(null);
  const count = (use?.scenes.length ?? 0) + (use?.cards.length ?? 0);
  const choose = async (file?: File) => {
    if (picture.current) picture.current.value = "";
    if (!file) return;
    try { onChange({ picture: await shrink(file) }); } catch { onNotice(`Couldn't use ${file.name}. Try a JPG or PNG.`); }
  };
  return <article className="wd-item wd-location" aria-label={location.name || "New location"}>
    <button className="wd-picture" disabled={!editable} onClick={() => picture.current?.click()} title={location.picture ? "Change picture" : "Add a picture of the look"}>
      {location.picture ? <img src={location.picture} alt=""/> : <><ImagePlus size={20}/><small>Look</small></>}</button>
    <input ref={picture} type="file" accept="image/*" hidden onChange={(event) => void choose(event.target.files?.[0])}/>
    <div className="wd-loc-main">
      <div className="wd-loc-head">
        <select aria-label="Interior or exterior" value={location.setting} disabled={!editable} onChange={(event) => onChange({ setting: event.target.value as WorldLocation["setting"] })}>
          <option value="">INT/EXT?</option><option value="INT">INT.</option><option value="EXT">EXT.</option><option value="INT/EXT">INT./EXT.</option></select>
        <input className="wd-loc-name" aria-label="Location name" value={location.name} placeholder="Location name (as in your scene headings)" disabled={!editable} onChange={(event) => onChange({ name: event.target.value })}/>
        {count > 0 ? <button className="st-cards-link" onClick={() => setShowUses(!showUses)}>Used in {count}</button> : <span className="st-no-cards">Not used yet</span>}
        {editable && <button className="icon-button" aria-label={`Remove ${location.name || "location"}`} onClick={onRemove}><Trash2 size={14}/></button>}
      </div>
      <textarea aria-label="Description" rows={3} value={location.description} placeholder="What it looks, sounds and smells like; who runs it; what happens here…" disabled={!editable} onChange={(event) => onChange({ description: event.target.value })}/>
      <input aria-label="Notes" value={location.notes} placeholder="Notes (real place to shoot, time period, how it changes…)" disabled={!editable} onChange={(event) => onChange({ notes: event.target.value })}/>
      {location.picture && editable && <button className="link-button wd-remove-pic" onClick={() => onChange({ picture: undefined })}><X size={12}/> Remove picture</button>}
      {showUses && use && <ul className="st-card-list">
        {use.scenes.map((scene) => <li key={scene.index}><button className="link-button" onClick={() => onJump(scene.index)}>{scene.heading}</button></li>)}
        {use.cards.map((card) => <li key={card.id}><b>{card.ref}</b> {card.title} <button className="link-button" onClick={onOpenWall}>Story Wall →</button></li>)}
      </ul>}
    </div>
  </article>;
}

async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; });
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally { URL.revokeObjectURL(url); }
}
