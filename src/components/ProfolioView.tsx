import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, HelpCircle, ImagePlus, Plus, Printer, Search, Sparkles, Trash2, UsersRound, X } from "lucide-react";
import { printNode } from "../lib/print-node";
import type { AiSettings } from "../lib/ai-breakdown";
import { askAi } from "../lib/ai-breakdown";
import {
  addCharacter, addRelationship, appendWord, bibleFilled, BIBLE_FIELDS, castOrder, deleteCharacter, DEPTH_SECTIONS, displayName, emptyProfolio,
  castingRows, FIELD_QUESTIONS, IMPORTANCE, sheetFields, MINOR_FIELDS, RELATIONSHIP_SUGGESTIONS, removeRelationship, ROLE_SUGGESTIONS, sectionFilled, TENSIONS,
  updateCharacter, updateRelationship, type FieldDef, type WordKind,
} from "../lib/profolio";
import { findWordsOffline, parseWordReply, wordFinderPrompt, type WordOption } from "../lib/word-bank";
import type { Profolio, ProfolioCharacter, ProfolioImportance } from "../types";
import { Modal } from "./dialogs/Modal";

/**
 * Profolio (Character Bible): build the cast before the Story Wall and the script. The writer fills the profile; Profolio
 * only helps them find words (the word finder) and never writes the character for them.
 */
export function ProfolioView({ profolio: saved, title, readOnly, aiSettings, onAiSettings, onChange, onNotice }: {
  profolio?: Profolio; title?: string; readOnly?: boolean; aiSettings?: AiSettings | null; onAiSettings?(): void;
  onChange(value: Profolio): void; onNotice(text: string): void;
}) {
  const profolio = saved ?? emptyProfolio();
  const cast = useMemo(() => castOrder(profolio), [profolio]);
  const [selected, setSelected] = useState<string | null>(() => cast[0]?.id ?? null);
  const [query, setQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<ProfolioCharacter | null>(null);
  const [printMenu, setPrintMenu] = useState(false);
  const [printing, setPrinting] = useState<"one" | "cast" | "casting" | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (printing && printRef.current) { printNode(printRef.current); setPrinting(null); } }, [printing]);
  const character = profolio.characters.find((item) => item.id === selected) ?? null;
  useEffect(() => { if (!character && cast[0]) setSelected(cast[0].id); }, [character, cast]);
  const editable = !readOnly;

  const create = (importance: ProfolioImportance = "Main") => { const made = addCharacter(profolio, importance); onChange(made.profolio); setSelected(made.character.id); };
  const visible = cast.filter((item) => !query.trim() || `${item.name} ${item.aliases} ${item.role}`.toLowerCase().includes(query.trim().toLowerCase()));

  return <div className="profolio">
    <header className="pf-top">
      <div className="pf-brand"><UsersRound size={20}/><div><h2>Profolio <span>(Character Bible)</span></h2><em>Build your characters here</em></div></div>
      <span className="pf-spacer"/>
      {profolio.characters.length > 0 && <div className="pf-print-menu">
        <button className="secondary" aria-haspopup="menu" aria-expanded={printMenu} onClick={() => setPrintMenu(!printMenu)}><Printer size={15}/> Print / PDF</button>
        {printMenu && <div className="pf-menu" role="menu" onMouseLeave={() => setPrintMenu(false)}>
          {character && <button role="menuitem" onClick={() => { setPrintMenu(false); setPrinting("one"); }}><b>{displayName(character)}'s sheet</b><small>Their full profile on one page</small></button>}
          <button role="menuitem" onClick={() => { setPrintMenu(false); setPrinting("cast"); }}><b>Whole cast</b><small>Every character's sheet, one per page</small></button>
          <button role="menuitem" onClick={() => { setPrintMenu(false); setPrinting("casting"); }}><b>Casting breakdown</b><small>Name, role, sex, age, look and a short description</small></button>
        </div>}
      </div>}
      {editable && <button className="primary" onClick={() => create()}><Plus size={15}/> New character</button>}
    </header>
    {!profolio.characters.length ? <div className="pf-empty">
      <UsersRound size={40}/>
      <h3>Start your character bible</h3>
      <p>Before the Story Wall and the script, get to know your people: who they are, what they want and what stands in their way. Start with your main characters; minor ones need only a few lines.</p>
      {editable && <div className="pf-empty-actions"><button className="primary" onClick={() => create("Main")}><Plus size={15}/> New character</button></div>}
    </div> : <div className="pf-body">
      <aside className="pf-cast" aria-label="Cast">
        <label className="pf-search"><Search size={14}/><input value={query} placeholder="Find a character" aria-label="Find a character" onChange={(event) => setQuery(event.target.value)}/></label>
        {IMPORTANCE.map((level) => { const group = visible.filter((item) => item.importance === level); return group.length ? <section key={level}>
          <h4>{level === "Main" ? "Main characters" : level === "Supporting" ? "Supporting" : "Minor"} <span>{group.length}</span></h4>
          <ul>{group.map((item) => { const { filled, total } = bibleFilled(item); return <li key={item.id}>
            <button className={`pf-cast-item ${item.id === selected ? "selected" : ""}`} onClick={() => setSelected(item.id)}>
              {item.picture ? <img src={item.picture} alt=""/> : <i style={{ background: item.colour }}>{displayName(item).slice(0, 1)}</i>}
              <span><b>{displayName(item)}</b><small>{[item.role, `${filled}/${total}`].filter(Boolean).join(" · ")}</small></span>
            </button></li>; })}</ul>
        </section> : null; })}
        {editable && <button className="pf-add-minor" onClick={() => create("Minor")}><Plus size={14}/> Add a minor character</button>}
      </aside>
      {character && <Profile key={character.id} character={character} profolio={profolio} editable={editable} aiSettings={aiSettings ?? null} onAiSettings={onAiSettings}
        onChange={onChange} onSelect={setSelected} onDelete={() => setConfirmDelete(character)} onNotice={onNotice}/>}
    </div>}
    <div className="pf-print-source" aria-hidden="true">{printing && <div ref={printRef} className="pf-print">
      {printing === "casting" ? <CastingBreakdown profolio={profolio} title={title}/>
        : (printing === "one" && character ? [character] : cast).map((item) => <CharacterSheet key={item.id} character={item} profolio={profolio} title={title}/>)}
    </div>}</div>
    {confirmDelete && <Modal title={`Delete ${displayName(confirmDelete)}?`} eyebrow="Profolio" onClose={() => setConfirmDelete(null)} width={460}
      footer={<><button className="secondary" onClick={() => setConfirmDelete(null)}>Cancel</button><button className="primary danger" onClick={() => { onChange(deleteCharacter(profolio, confirmDelete.id)); setConfirmDelete(null); setSelected(null); onNotice(`${displayName(confirmDelete)} deleted.`); }}><Trash2 size={15}/> Delete</button></>}>
      <p>Their whole profile is removed, along with any relationships other characters have with them. This can't be undone, so if you might want them later, mark them <b>Minor</b> instead.</p>
    </Modal>}
  </div>;
}

function Profile({ character, profolio, editable, aiSettings, onAiSettings, onChange, onSelect, onDelete, onNotice }: {
  character: ProfolioCharacter; profolio: Profolio; editable: boolean; aiSettings: AiSettings | null; onAiSettings?(): void;
  onChange(value: Profolio): void; onSelect(id: string): void; onDelete(): void; onNotice(text: string): void;
}) {
  const [showAll, setShowAll] = useState(character.importance !== "Minor");
  const set = (patch: Partial<ProfolioCharacter>) => onChange(updateCharacter(profolio, character.id, patch));
  const picture = useRef<HTMLInputElement>(null);
  const minor = character.importance === "Minor" && !showAll;
  const fields = BIBLE_FIELDS.filter((field) => field.key !== "name" && field.key !== "aliases" && (!minor || MINOR_FIELDS.includes(field.key)));
  const others = profolio.characters.filter((item) => item.id !== character.id);
  const choosePicture = async (file?: File) => {
    if (picture.current) picture.current.value = "";
    if (!file) return;
    try { set({ picture: await shrinkImage(file) }); } catch { onNotice(`Couldn't use ${file.name} as a picture. Try a JPG or PNG.`); }
  };

  return <article className="pf-profile" aria-label={`${displayName(character)}'s profile`}>
    <div className="pf-head">
      <button className="pf-picture" disabled={!editable} onClick={() => picture.current?.click()} title={character.picture ? "Change picture" : "Add a picture"} style={{ borderColor: character.colour }}>
        {character.picture ? <img src={character.picture} alt={`${displayName(character)}`}/> : <><ImagePlus size={22}/><small>Picture</small></>}
      </button>
      <input ref={picture} type="file" accept="image/*" hidden onChange={(event) => void choosePicture(event.target.files?.[0])}/>
      <div className="pf-head-main">
        <input className="pf-name" aria-label="Name" value={character.name} placeholder="Character's name" disabled={!editable} onChange={(event) => set({ name: event.target.value })}/>
        <input className="pf-aliases" aria-label="Also known as" value={character.aliases} placeholder="Also known as… (nicknames, titles)" disabled={!editable} onChange={(event) => set({ aliases: event.target.value })}/>
        <div className="pf-chips">
          <div className="pf-segment" role="radiogroup" aria-label="Importance">{IMPORTANCE.map((level) => <button key={level} role="radio" aria-checked={character.importance === level} className={character.importance === level ? "on" : ""} disabled={!editable} onClick={() => { set({ importance: level }); if (level !== "Minor") setShowAll(true); }}>{level}</button>)}</div>
          <input className="pf-role" aria-label="Role in the story" list="pf-roles" value={character.role} placeholder="Role in the story (protagonist, mentor…)" disabled={!editable} onChange={(event) => set({ role: event.target.value })}/>
          <datalist id="pf-roles">{ROLE_SUGGESTIONS.map((item) => <option key={item} value={item}/>)}</datalist>
          <input className="pf-colour" type="color" aria-label="Colour" value={character.colour} disabled={!editable} onChange={(event) => set({ colour: event.target.value })}/>
          {character.picture && editable && <button className="link-button" onClick={() => set({ picture: undefined })}>Remove picture</button>}
          {editable && <button className="icon-button pf-delete" aria-label={`Delete ${displayName(character)}`} title="Delete character" onClick={onDelete}><Trash2 size={16}/></button>}
        </div>
      </div>
    </div>

    <div className="pf-fields">
      {fields.map((field) => <ProfileField key={field.key} field={field} value={character[field.key]} editable={editable} aiSettings={aiSettings} onAiSettings={onAiSettings} onChange={(value) => set({ [field.key]: value })}/>)}
    </div>
    {character.importance === "Minor" && <button className="link-button pf-show-all" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer fields (minor character)" : `Show all fields (${BIBLE_FIELDS.length - MINOR_FIELDS.length} more)`}</button>}

    {(!minor) && <div className="pf-sections">
      {DEPTH_SECTIONS.map((section) => { const { filled, total } = sectionFilled(character, section); return <details key={section.id} className="pf-section">
        <summary><b>{section.title}</b><span>{filled ? `${filled} of ${total} filled` : section.hint}</span><ChevronDown size={16}/></summary>
        <div className="pf-fields">{section.fields.map((field) => <ProfileField key={field.key} field={field} value={character[field.key]} editable={editable} aiSettings={aiSettings} onAiSettings={onAiSettings} onChange={(value) => set({ [field.key]: value })}/>)}</div>
      </details>; })}
      <details className="pf-section">
        <summary><b>Relationships</b><span>{character.relationships.length ? `${character.relationships.length} ${character.relationships.length === 1 ? "relationship" : "relationships"}` : "Who they're connected to, and how much tension"}</span><ChevronDown size={16}/></summary>
        <div className="pf-relationships">
          {character.relationships.map((link) => { const target = profolio.characters.find((item) => item.id === link.targetId); return <div key={link.id} className="pf-relationship">
            <button className="pf-rel-name" onClick={() => target && onSelect(target.id)} title="Open their profile"><i style={{ background: target?.colour }}/>{target ? displayName(target) : "Removed character"}</button>
            <input aria-label="Relationship type" list="pf-relationship-types" value={link.type} placeholder="Sister, rival, blackmailer…" disabled={!editable} onChange={(event) => onChange(updateRelationship(profolio, character.id, link.id, { type: event.target.value }))}/>
            <select aria-label="Tension" value={link.tension} disabled={!editable} onChange={(event) => onChange(updateRelationship(profolio, character.id, link.id, { tension: event.target.value as typeof link.tension }))}>{TENSIONS.map((item) => <option key={item} value={item}>{item} tension</option>)}</select>
            <input aria-label="Relationship notes" className="pf-rel-notes" value={link.notes} placeholder="What's between them" disabled={!editable} onChange={(event) => onChange(updateRelationship(profolio, character.id, link.id, { notes: event.target.value }))}/>
            {editable && <button className="icon-button" aria-label="Remove relationship" onClick={() => onChange(removeRelationship(profolio, character.id, link.id))}><X size={14}/></button>}
          </div>; })}
          <datalist id="pf-relationship-types">{RELATIONSHIP_SUGGESTIONS.map((item) => <option key={item} value={item}/>)}</datalist>
          {editable && (others.length ? <label className="pf-add-rel">Add a relationship with<select value="" onChange={(event) => { if (event.target.value) onChange(addRelationship(profolio, character.id, event.target.value)); }}>
            <option value="">Choose a character…</option>{others.map((item) => <option key={item.id} value={item.id}>{displayName(item)}</option>)}</select></label>
            : <p className="hint">Add more characters to connect them.</p>)}
        </div>
      </details>
      <details className="pf-section">
        <summary><b>Writer's notes</b><span>{character.notes.trim() ? "Has notes" : "Anything else about them"}</span><ChevronDown size={16}/></summary>
        <textarea className="pf-notes" aria-label="Writer's notes" rows={5} value={character.notes} disabled={!editable} onChange={(event) => set({ notes: event.target.value })}/>
      </details>
    </div>}
    {character.importedFrom && <p className="pf-imported">Imported from {character.importedFrom}.</p>}
  </article>;
}

function ProfileField<K extends string>({ field, value, editable, aiSettings, onAiSettings, onChange }: {
  field: FieldDef<K>; value: string; editable: boolean; aiSettings: AiSettings | null; onAiSettings?(): void; onChange(value: string): void;
}) {
  const [finding, setFinding] = useState(false);
  const [asking, setAsking] = useState(false);
  const id = `pf-${field.key}`;
  const questions = FIELD_QUESTIONS[field.key as keyof typeof FIELD_QUESTIONS];
  return <div className={`pf-field ${field.long ? "long" : ""}`}>
    <div className="pf-label"><label htmlFor={id}>{field.label}</label>
      {questions && <button className={`pf-ask ${asking ? "on" : ""}`} aria-label={`Questions to help with ${field.label}`} aria-expanded={asking} title="Questions to get you thinking" onClick={() => setAsking(!asking)}><HelpCircle size={14}/></button>}
      <span className="pf-spacer"/>
      {field.words && editable && <button className={`pf-find ${finding ? "on" : ""}`} onClick={() => setFinding(!finding)} title="Describe what you mean and get words to choose from"><Sparkles size={13}/> Find a word</button>}</div>
    {asking && questions && <ul className="pf-questions">{questions.map((question) => <li key={question}>{question}</li>)}</ul>}
    {field.long ? <AutoText id={id} value={value} placeholder={field.placeholder} disabled={!editable} onChange={onChange}/>
      : <input id={id} value={value} placeholder={field.placeholder} disabled={!editable} onChange={(event) => onChange(event.target.value)}/>}
    {finding && field.words && <WordFinder kind={field.words} field={field.label} aiSettings={aiSettings} onAiSettings={onAiSettings} onPick={(word) => onChange(appendWord(value, word))} onClose={() => setFinding(false)}/>}
  </div>;
}

/** Describe what you mean → words to choose from. AI with the writer's own key when set up; the built-in word bank otherwise. */
function WordFinder({ kind, field, aiSettings, onAiSettings, onPick, onClose }: {
  kind: WordKind; field: string; aiSettings: AiSettings | null; onAiSettings?(): void; onPick(word: string): void; onClose(): void;
}) {
  const [description, setDescription] = useState("");
  const [words, setWords] = useState<WordOption[] | null>(null);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const find = async () => {
    if (!description.trim()) return;
    setBusy(true); setPicked([]);
    if (aiSettings) {
      try {
        const reply = await askAi(aiSettings, `Field: ${field}\nWhat the writer means: ${description.trim()}`, fetch, { system: wordFinderPrompt(kind, field), maxTokens: 700 });
        setWords(parseWordReply(reply)); setSource(`Suggested by AI (${aiSettings.provider === "openai" ? "OpenAI" : "Anthropic"}). Only your description was sent.`);
      } catch (error) {
        setWords(findWordsOffline(kind, description));
        setSource(`The AI couldn't help just now (${error instanceof Error ? error.message : String(error)}), so these come from the built-in word list.`);
      }
    } else {
      setWords(findWordsOffline(kind, description));
      setSource("From the built-in word list.");
    }
    setBusy(false);
  };
  return <div className="pf-finder" role="group" aria-label={`Find a word for ${field}`}>
    <div className="pf-finder-row">
      <input autoFocus aria-label="Describe what you mean" value={description} placeholder={kind === "physical" ? "e.g. her skin is dark like chocolate" : kind === "personality" ? "e.g. gets angry easily over small things" : "Describe what you mean in your own words"}
        onChange={(event) => setDescription(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void find(); } if (event.key === "Escape") onClose(); }}/>
      <button className="primary" disabled={!description.trim() || busy} onClick={() => void find()}>{busy ? "Finding…" : "Find words"}</button>
      <button className="icon-button" aria-label="Close word finder" onClick={onClose}><X size={14}/></button>
    </div>
    {words && (words.length ? <>
      <div className="pf-words">{words.map((item) => <button key={item.word} className={picked.includes(item.word) ? "picked" : ""} title={item.meaning} onClick={() => { onPick(item.word); setPicked([...picked, item.word]); }}>
        <b>{item.word}</b>{item.meaning && <small>{item.meaning}</small>}</button>)}</div>
      <p className="pf-finder-note">Tap a word to add it to {field}. {source}{!aiSettings && onAiSettings && <> <button className="link-button" onClick={onAiSettings}>Add an AI key</button> for smarter suggestions.</>}</p>
    </> : <p className="pf-finder-note">No close words in the built-in list. Try describing it differently{!aiSettings && onAiSettings ? <>, or <button className="link-button" onClick={onAiSettings}>add an AI key</button> for smarter suggestions</> : ""}.</p>)}
  </div>;
}

/** A text box that grows with its text. */
function AutoText({ id, value, placeholder, disabled, onChange }: { id: string; value: string; placeholder: string; disabled: boolean; onChange(value: string): void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const box = ref.current; if (box) { box.style.height = "auto"; box.style.height = `${Math.min(420, box.scrollHeight + 2)}px`; } }, [value]);
  return <textarea ref={ref} id={id} rows={2} value={value} placeholder={placeholder} disabled={disabled} onChange={(event) => onChange(event.target.value)}/>;
}

/** Shrinks an uploaded picture so the project file stays small (longest side 480 px, JPEG). */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; });
    const scale = Math.min(1, 480 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

/** A printable sheet for one character: only the fields the writer filled. */
function CharacterSheet({ character, profolio, title }: { character: ProfolioCharacter; profolio: Profolio; title?: string }) {
  const links = character.relationships.map((link) => ({ link, target: profolio.characters.find((item) => item.id === link.targetId) })).filter((item) => item.target);
  return <article className="pf-sheet">
    <header>
      {character.picture && <img src={character.picture} alt=""/>}
      <div><small>{[title, "Character bible"].filter(Boolean).join(" · ")}</small><h1>{displayName(character)}</h1>
        {character.aliases.trim() && <p className="pf-sheet-aka">Also known as {character.aliases.trim()}</p>}
        <p className="pf-sheet-role">{[character.importance, character.role.trim()].filter(Boolean).join(" · ")}</p></div>
    </header>
    {sheetFields(character).map((group) => <section key={group.section}><h2>{group.section}</h2><dl>{group.items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl></section>)}
    {links.length > 0 && <section><h2>Relationships</h2><dl>{links.map(({ link, target }) => <div key={link.id}><dt>{displayName(target!)}</dt><dd>{[link.type.trim(), `${link.tension} tension`, link.notes.trim()].filter(Boolean).join(" · ")}</dd></div>)}</dl></section>}
    {character.notes.trim() && <section><h2>Writer's notes</h2><p className="pf-sheet-notes">{character.notes.trim()}</p></section>}
  </article>;
}

/** The cast at a glance, for producers and casting. */
function CastingBreakdown({ profolio, title }: { profolio: Profolio; title?: string }) {
  const rows = castingRows(profolio);
  return <article className="pf-sheet pf-casting">
    <header><div><small>{title || "Untitled"}</small><h1>Casting breakdown</h1><p className="pf-sheet-role">{rows.length} {rows.length === 1 ? "character" : "characters"}</p></div></header>
    <table><thead><tr><th>Character</th><th>Role</th><th>Sex</th><th>Age</th><th>Look</th><th>Description</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.name}><td><b>{row.name}</b></td><td>{row.role}</td><td>{row.sex}</td><td>{row.age}</td><td>{row.look}</td><td>{row.description}</td></tr>)}</tbody></table>
  </article>;
}
