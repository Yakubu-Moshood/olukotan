import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileDown, FileText, ImagePlus, Presentation, RefreshCw, Search, Send, Sparkles, Trash2, X } from "lucide-react";
import { askAi, type AiSettings } from "../lib/ai-breakdown";
import { downloadExport } from "../lib/exporters";
import {
  bibleBlocks, bibleContent, bibleHas, bibleMissing, bibleSections, characterBibleLines, emptyBible, episodesFromStages, isSeriesProject, seasonArcFromStructure,
  characterLine, compsPrompt, compsRequest, confirmTitle, contactLine, deckSlides, displayName, docxFrom, documentBlocks, episodeSummaries, gather, missing,
  newComp, newImageId, parseComps, pitchCharacters, pitchGapsPrompt, pitchGapsRequest, searchTitles, shortSynopsis, SLIDES, startPitch, textBlocks,
  treatmentFromStructure, treatmentFromWall, type CompsRegion, type SlideId,
} from "../lib/pitch";
import { printNode } from "../lib/print-node";
import { parseQuestions } from "../lib/story-idea";
import type { PitchComp, PitchImage, PitchPack, ProjectData } from "../types";

type Tab = "details" | "one-sheet" | "synopsis" | "treatment" | "deck" | "bible";
const TABS: { id: Tab; label: string }[] = [
  { id: "details", label: "Pitch details" }, { id: "one-sheet", label: "One-sheet" }, { id: "synopsis", label: "Synopsis" }, { id: "treatment", label: "Treatment" }, { id: "deck", label: "Pitch deck" },
];

/**
 * Pitch Pack: get it ready to send. Every document starts from the writer's own words in the earlier stages and is
 * edited here. Missing pieces are flagged, never filled; comps from the AI are checked against Wikipedia.
 */
export function PitchView({ data, projectTitle, readOnly, aiSettings, onAiSettings, onChange, onOpenProfolio, onOpenWorld, onNotice }: {
  data: ProjectData; projectTitle: string; readOnly?: boolean; aiSettings?: AiSettings | null; onAiSettings?(): void;
  onChange(value: PitchPack): void; onOpenProfolio(): void; onOpenWorld?(): void; onNotice(text: string): void;
}) {
  const series = isSeriesProject(data);
  const tabs = [...TABS, { id: "bible" as const, label: series ? "Series bible" : "Story bible" }];
  const pitch = useMemo(() => data.pitch ?? startPitch(data, projectTitle), [data, projectTitle]);
  const [tab, setTab] = useState<Tab>("details");
  const [gaps, setGaps] = useState<string[] | null>(null);
  const [asking, setAsking] = useState(false);
  const editable = !readOnly;
  const set = (patch: Partial<PitchPack>) => onChange({ ...pitch, ...patch, updatedAt: new Date().toISOString() });
  const printRef = useRef<HTMLDivElement>(null);
  const fileBase = (pitch.title.trim() || "Untitled").replace(/[\\/:*?"<>|]+/gu, " ").trim();

  const refill = (key: keyof PitchPack, value: string, from: string) => {
    if (!value.trim()) { onNotice(`Nothing to bring in from ${from} yet.`); return; }
    const current = String(pitch[key] ?? "");
    if (current.trim() && current !== value && !window.confirm(`Replace what's here with the text from ${from}?`)) return;
    set({ [key]: value } as Partial<PitchPack>);
  };
  const exportPdf = (landscape = false) => { if (printRef.current) printNode(printRef.current, landscape ? "A4 landscape" : "A4"); };
  const exportWord = (doc: "one-sheet" | "synopsis" | "treatment" | "bible") => {
    const label = doc === "one-sheet" ? "One-sheet" : doc === "synopsis" ? "Synopsis" : doc === "treatment" ? "Treatment" : series ? "Series bible" : "Story bible";
    downloadExport(`${fileBase} - ${label}`, { format: "docx", extension: "docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", data: docxFrom(doc === "bible" ? bibleBlocks(pitch, data) : documentBlocks(pitch, data, doc)) });
  };
  const askGaps = async () => {
    if (!aiSettings) { onAiSettings?.(); return; }
    setAsking(true);
    try { setGaps(parseQuestions(await askAi(aiSettings, pitchGapsRequest(pitch), fetch, { system: pitchGapsPrompt(), maxTokens: 700 }))); }
    catch (error) { onNotice(`The AI couldn't look at it just now: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setAsking(false); }
  };

  return <div className="pitch">
    <header className="si-top">
      <div className="pf-brand"><Send size={20}/><div><h2>Pitch Pack</h2><em>Get it ready to send</em></div></div>
      <div className="si-tabs pp-tabs" role="tablist" aria-label="Pitch documents">{tabs.map((item) => <button key={item.id} role="tab" aria-selected={tab === item.id} className={tab === item.id ? "on" : ""} onClick={() => setTab(item.id)}>{item.label}</button>)}</div>
      <span className="pf-spacer"/>
      <button className="secondary" disabled={asking} onClick={() => void askGaps()} title="The AI reads your pitch and asks what a producer would find unclear. It won't write anything."><Sparkles size={15}/> {asking ? "Reading…" : "What's missing?"}</button>
    </header>
    <div className="pp-body">
      {gaps && <div className="st-gaps pp-gaps"><div className="si-q-head"><b>Questions a producer might ask</b><button className="icon-button" aria-label="Close questions" onClick={() => setGaps(null)}><X size={14}/></button></div>
        <ul className="si-gap-list">{gaps.map((question) => <li key={question}>{question}</li>)}</ul></div>}

      {tab === "details" && <Details pitch={pitch} data={data} projectTitle={projectTitle} editable={editable} aiSettings={aiSettings ?? null} onAiSettings={onAiSettings} set={set} refill={refill} onOpenProfolio={onOpenProfolio} onNotice={onNotice}/>}

      {tab !== "details" && <div className="pp-doc-layout">
        <section className="pp-editor">
          <Missing items={tab === "bible" ? bibleMissing(pitch, data) : missing(pitch, data, tab)} onFix={() => setTab("details")}/>
          {tab === "bible" && <BibleEditor pitch={pitch} data={data} series={series} editable={editable} set={set} onOpenProfolio={onOpenProfolio} onOpenWorld={onOpenWorld} onNotice={onNotice}/>}
          {tab === "one-sheet" && <>
            <Area label="Short synopsis (for the one-sheet)" hint="About 100–150 words: the setup, the main turn, what's at stake." value={pitch.oneSheetSynopsis} rows={8} editable={editable} onChange={(oneSheetSynopsis) => set({ oneSheetSynopsis })}
              action={<button className="link-button" onClick={() => refill("oneSheetSynopsis", shortSynopsis(pitch.synopsis), "the start of your synopsis")}><RefreshCw size={12}/> Start from your synopsis</button>}/>
            <p className="hint">The one-sheet also uses your title, logline, genre, format, characters, comps and contact from <button className="link-button" onClick={() => setTab("details")}>Pitch details</button>. For a full cast list, print the <button className="link-button" onClick={onOpenProfolio}>character breakdown in Profolio</button>.</p>
          </>}
          {tab === "synopsis" && <Area label="Synopsis" hint="The whole story, beginning to end, ending included. Usually 1–2 pages." value={pitch.synopsis} rows={18} editable={editable} onChange={(synopsis) => set({ synopsis })}
            action={<button className="link-button" onClick={() => refill("synopsis", gather.synopsis(data), "Story Idea")}><RefreshCw size={12}/> Bring in from Story Idea</button>}/>}
          {tab === "treatment" && <>
            <div className="pp-build">
              <span>Start a draft from:</span>
              <button className="secondary" disabled={!editable || !data.structure} onClick={() => refill("treatment", treatmentFromStructure(data), "your Structure beats")}>Your Structure beats</button>
              <button className="secondary" disabled={!editable || !data.storyWall} onClick={() => refill("treatment", treatmentFromWall(data), "your Story Wall cards")}>Your Story Wall cards</button>
            </div>
            <Area label="Treatment" hint="Tell the story in present tense, as it plays on screen. Start a line with # for a heading (e.g. # Act 1)." value={pitch.treatment} rows={24} editable={editable} onChange={(treatment) => set({ treatment })}/>
          </>}
          {tab === "deck" && <div className="pp-slides-list">
            <h4>Slides</h4>
            <p className="hint">Slides with nothing to show are left out until you fill them in Pitch details. Untick any you don't want.</p>
            {SLIDES.map((slide) => { const shown = deckSlides({ ...pitch, deckSkip: [] }, data).includes(slide.id); return <label key={slide.id} className={`pp-slide-toggle ${shown ? "" : "empty"}`}>
              <input type="checkbox" disabled={!editable || !shown || slide.id === "title"} checked={shown && !pitch.deckSkip.includes(slide.id)}
                onChange={(event) => set({ deckSkip: event.target.checked ? pitch.deckSkip.filter((id) => id !== slide.id) : [...pitch.deckSkip, slide.id] })}/>
              {slide.label}{!shown && <small>nothing to show yet</small>}</label>; })}
          </div>}
          <div className="pp-export">
            <button className="primary" onClick={() => exportPdf(tab === "deck")}><FileDown size={15}/> {tab === "deck" ? "Save deck as PDF" : "Save as PDF"}</button>
            {tab !== "deck" && <button className="secondary" onClick={() => exportWord(tab)}><FileText size={15}/> Word (.docx)</button>}
            <small>PDF opens your print window: choose <b>Save as PDF</b>.{tab === "deck" ? " Landscape, one slide per page." : ""}{tab === "bible" ? " The PDF includes your pictures; the Word file is text only." : ""}</small>
          </div>
        </section>
        <section className="pp-preview" aria-label="Preview">
          <div ref={printRef} className="pp-print">
            {tab === "deck" ? <Deck pitch={pitch} data={data}/> : tab === "bible" ? <BibleDoc pitch={pitch} data={data}/> : <Doc pitch={pitch} data={data} doc={tab}/>}
          </div>
        </section>
      </div>}
    </div>
  </div>;
}

function Missing({ items, onFix }: { items: string[]; onFix(): void }) {
  if (!items.length) return <p className="pp-ready"><CheckCircle2 size={15}/> Everything this document needs is in place.</p>;
  return <div className="pp-missing"><b><AlertTriangle size={14}/> Still to add</b><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul><button className="link-button" onClick={onFix}>Go to Pitch details</button></div>;
}

function Area({ label, hint, value, rows, editable, onChange, action }: { label: string; hint?: string; value: string; rows: number; editable: boolean; onChange(value: string): void; action?: React.ReactNode }) {
  const id = `pp-${label.toLowerCase().replace(/[^a-z]+/gu, "-")}`;
  return <div className="pp-field">
    <div className="pf-label"><label htmlFor={id}>{label}</label><span className="pf-spacer"/>{editable && action}</div>
    {hint && <small className="pp-hint">{hint}</small>}
    <textarea id={id} rows={rows} value={value} disabled={!editable} onChange={(event) => onChange(event.target.value)}/>
    <small className="pp-count">{value.trim() ? value.trim().split(/\s+/u).length : 0} words</small>
  </div>;
}

function Line({ label, value, editable, placeholder, onChange, action, long }: { label: string; value: string; editable: boolean; placeholder?: string; onChange(value: string): void; action?: React.ReactNode; long?: boolean }) {
  const id = `pp-${label.toLowerCase().replace(/[^a-z]+/gu, "-")}`;
  return <div className={`pp-field ${long ? "long" : ""}`}>
    <div className="pf-label"><label htmlFor={id}>{label}</label><span className="pf-spacer"/>{editable && action}</div>
    {long ? <textarea id={id} rows={3} value={value} placeholder={placeholder} disabled={!editable} onChange={(event) => onChange(event.target.value)}/>
      : <input id={id} value={value} placeholder={placeholder} disabled={!editable} onChange={(event) => onChange(event.target.value)}/>}
  </div>;
}

function Details({ pitch, data, projectTitle, editable, aiSettings, onAiSettings, set, refill, onOpenProfolio, onNotice }: {
  pitch: PitchPack; data: ProjectData; projectTitle: string; editable: boolean; aiSettings: AiSettings | null; onAiSettings?(): void;
  set(patch: Partial<PitchPack>): void; refill(key: keyof PitchPack, value: string, from: string): void; onOpenProfolio(): void; onNotice(text: string): void;
}) {
  const from = (key: keyof PitchPack, value: string, source: string) => <button className="link-button pp-refill" title={`Bring in from ${source}`} onClick={() => refill(key, value, source)}><RefreshCw size={12}/> From {source}</button>;
  const cast = data.profolio ? data.profolio.characters.filter((item) => item.name.trim()) : [];
  const chosen = new Set(pitchCharacters(pitch, data).map((item) => item.id));
  const imageInput = useRef<HTMLInputElement>(null);
  const [imageKind, setImageKind] = useState<PitchImage["kind"]>("tone");
  const addImages = async (list: FileList | null) => {
    // Copy the files before clearing the input: clearing it empties the live FileList.
    const files = [...(list ?? [])];
    if (imageInput.current) imageInput.current.value = "";
    if (!files.length) return;
    const added: PitchImage[] = [];
    for (const file of files.slice(0, 12 - pitch.images.length)) {
      try { added.push({ id: newImageId(), dataUrl: await shrinkImage(file), caption: "", kind: imageKind }); } catch { onNotice(`Couldn't use ${file.name}. Try a JPG or PNG.`); }
    }
    if (added.length) set({ images: [...pitch.images, ...added] });
    if (files.length > 12 - pitch.images.length) onNotice("Up to 12 images per pitch, to keep the project small.");
  };
  const c = pitch.contact;
  return <div className="pp-details">
    <section className="pp-card"><h3>The basics</h3>
      <div className="pp-grid">
        <Line label="Title" value={pitch.title} editable={editable} onChange={(title) => set({ title })} action={from("title", gather.title(data, projectTitle), "Story Idea")}/>
        <Line label="Genre and tone" value={pitch.genre} editable={editable} placeholder="Crime thriller, dark and tense" onChange={(genre) => set({ genre })} action={from("genre", gather.genre(data), "Story Idea")}/>
        <Line label="Logline" long value={pitch.logline} editable={editable} placeholder="Who, what they want, what stands in the way, what's at stake" onChange={(logline) => set({ logline })} action={from("logline", gather.logline(data), "Story Idea")}/>
        <Line label="Format and length" value={pitch.formatLength} editable={editable} placeholder="Limited series, 6 × 50 min" onChange={(formatLength) => set({ formatLength })} action={from("formatLength", gather.formatLength(data), "the Story Wall")}/>
      </div>
    </section>

    <section className="pp-card"><h3>The pitch</h3>
      <div className="pp-grid">
        <Line label="Why this story, why now" long value={pitch.whyNow} editable={editable} placeholder="Why does this story matter today, and why are you the one to tell it?" onChange={(whyNow) => set({ whyNow })}/>
        <Line label="Audience and platform" long value={pitch.audience} editable={editable} placeholder="Who will watch it, and where: cinema, streaming, TV, YouTube…" onChange={(audience) => set({ audience })}/>
        <Line label="About the writer / team" long value={pitch.aboutWriter} editable={editable} placeholder="Credits, awards, why you, who else is attached" onChange={(aboutWriter) => set({ aboutWriter })}/>
      </div>
    </section>

    <Comps pitch={pitch} editable={editable} aiSettings={aiSettings} onAiSettings={onAiSettings} set={set} onNotice={onNotice}/>

    <section className="pp-card"><h3>Characters</h3>
      {cast.length ? <>
        <p className="hint">Shown in the one-sheet and deck, from their Profolio profiles (concept and goal). Main characters are ticked to start with.</p>
        <div className="pp-cast">{cast.map((item) => <label key={item.id} className={chosen.has(item.id) ? "on" : ""}>
          <input type="checkbox" disabled={!editable} checked={chosen.has(item.id)} onChange={() => set({ characterIds: chosen.has(item.id) ? [...chosen].filter((id) => id !== item.id) : [...chosen, item.id] })}/>
          <span><b>{displayName(item)}</b><small>{[item.importance, item.role].filter(Boolean).join(" · ")}{characterLine(item) ? ` — ${characterLine(item)}` : " — no concept or goal yet"}</small></span></label>)}</div>
      </> : <p className="hint">No characters yet.</p>}
      <button className="link-button" onClick={onOpenProfolio}>Open Profolio (character profiles and the casting breakdown) →</button>
    </section>

    <section className="pp-card"><h3>Images</h3>
      <p className="hint">Tone and look images, character photos and references for the pitch deck. Use images you have the right to use.</p>
      {editable && <div className="pp-upload"><select aria-label="Image type" value={imageKind} onChange={(event) => setImageKind(event.target.value as PitchImage["kind"])}>
        <option value="tone">Tone and look</option><option value="character">Character photo</option><option value="reference">Reference</option></select>
        <button className="secondary" disabled={pitch.images.length >= 12} onClick={() => imageInput.current?.click()}><ImagePlus size={15}/> Add images…</button>
        <input ref={imageInput} type="file" accept="image/*" multiple hidden onChange={(event) => void addImages(event.target.files)}/><small>{pitch.images.length}/12</small></div>}
      {pitch.images.length > 0 && <div className="pp-images">{pitch.images.map((image) => <figure key={image.id}>
        <img src={image.dataUrl} alt={image.caption || image.kind}/>
        <figcaption>
          <input aria-label="Caption" value={image.caption} placeholder="Caption (optional)" disabled={!editable} onChange={(event) => set({ images: pitch.images.map((item) => item.id === image.id ? { ...item, caption: event.target.value } : item) })}/>
          <span><select aria-label="Image type" value={image.kind} disabled={!editable} onChange={(event) => set({ images: pitch.images.map((item) => item.id === image.id ? { ...item, kind: event.target.value as PitchImage["kind"] } : item) })}>
            <option value="tone">Tone and look</option><option value="character">Character</option><option value="reference">Reference</option></select>
          {editable && <button className="icon-button" aria-label="Remove image" onClick={() => set({ images: pitch.images.filter((item) => item.id !== image.id) })}><Trash2 size={14}/></button>}</span>
        </figcaption></figure>)}</div>}
    </section>

    <section className="pp-card"><h3>Contact for pitches</h3>
      <p className="hint">Kept separate from the script's title page.</p>
      <div className="pp-grid">
        {(["name", "company", "email", "phone", "website"] as const).map((key) => <Line key={key} label={{ name: "Name", company: "Company / representation", email: "Email", phone: "Phone", website: "Website" }[key]} value={c[key]} editable={editable} onChange={(value) => set({ contact: { ...c, [key]: value } })}/>)}
      </div>
    </section>
  </div>;
}

function Comps({ pitch, editable, aiSettings, onAiSettings, set, onNotice }: { pitch: PitchPack; editable: boolean; aiSettings: AiSettings | null; onAiSettings?(): void; set(patch: Partial<PitchPack>): void; onNotice(text: string): void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PitchComp[] | null>(null);
  const [busy, setBusy] = useState<"search" | "ai" | null>(null);
  const [region, setRegion] = useState<CompsRegion>("both");
  const [recent, setRecent] = useState(true);
  const [suggested, setSuggested] = useState<PitchComp[] | null>(null);
  const have = (comp: PitchComp) => pitch.comps.some((item) => item.title.toLowerCase() === comp.title.toLowerCase() && (item.year ?? "") === (comp.year ?? ""));
  const add = (comp: PitchComp) => { if (!have(comp)) set({ comps: [...pitch.comps, comp] }); };
  const search = async () => {
    if (!query.trim()) return;
    setBusy("search");
    try { const found = await searchTitles(query); setResults(found); if (!found.length) onNotice("No films or series found on Wikipedia. You can add the title by hand."); }
    catch (error) { onNotice(`Search didn't work just now (${error instanceof Error ? error.message : String(error)}). You can add the title by hand.`); }
    finally { setBusy(null); }
  };
  const suggest = async () => {
    if (!aiSettings) { onAiSettings?.(); return; }
    setBusy("ai"); setSuggested(null);
    try {
      const list = parseComps(await askAi(aiSettings, compsRequest(pitch), fetch, { system: compsPrompt(region, recent), maxTokens: 900 }));
      setSuggested(list);
      setSuggested(await Promise.all(list.map((comp) => confirmTitle(comp))));
    } catch (error) { onNotice(`The AI couldn't suggest titles just now: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(null); }
  };
  const row = (comp: PitchComp, action: React.ReactNode) => <li key={comp.id} className="pp-comp">
    <span className="pp-comp-main"><b>{comp.title}</b>{comp.year && <span> ({comp.year})</span>}{comp.kind && <small className="pp-kind">{comp.kind}</small>}
      {comp.source === "ai" && comp.confirmed === true && <small className="pp-ok" title="Found on Wikipedia with this title"><CheckCircle2 size={12}/> Confirmed</small>}
      {comp.source === "ai" && comp.confirmed === false && <small className="pp-warn" title="Not found on Wikipedia. It may not exist, or the details may be wrong."><AlertTriangle size={12}/> Couldn't confirm: check before using</small>}
      {comp.source === "ai" && comp.confirmed === undefined && <small className="pp-kind">checking…</small>}
      {comp.source === "manual" && <small className="pp-kind">added by hand</small>}
      {(comp.why || comp.description) && <small className="pp-comp-why">{comp.why || comp.description}</small>}
      {comp.url && <a href={comp.url} target="_blank" rel="noreferrer" className="pp-comp-link">Wikipedia</a>}</span>
    {action}
  </li>;
  return <section className="pp-card"><h3>Comparable titles</h3>
    <p className="hint">Tip: two or three recent, successful titles your audience knows work best. Avoid huge outliers. Then sum it up in one line, e.g. "<i>King of Boys</i> meets <i>Blood Sisters</i>".</p>
    {pitch.comps.length > 0 ? <ul className="pp-comps">{pitch.comps.map((comp) => row(comp, editable && <button className="icon-button" aria-label={`Remove ${comp.title}`} onClick={() => set({ comps: pitch.comps.filter((item) => item.id !== comp.id) })}><Trash2 size={14}/></button>))}</ul>
      : <p className="hint">No comps yet.</p>}
    <Line label="Your comps line" value={pitch.compsLine} editable={editable} placeholder="e.g. King of Boys meets Blood Sisters" onChange={(compsLine) => set({ compsLine })}/>
    {editable && <div className="pp-comp-tools">
      <div className="pp-comp-search">
        <label className="pf-search"><Search size={14}/><input aria-label="Search for a title" value={query} placeholder="Search films and series…" onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void search(); } }}/></label>
        <button className="secondary" disabled={busy !== null || !query.trim()} onClick={() => void search()}>{busy === "search" ? "Searching…" : "Search"}</button>
        <button className="link-button" disabled={!query.trim()} onClick={() => { add(newComp(query)); setQuery(""); }}>Add "{query.trim() || "title"}" by hand</button>
      </div>
      {results && <ul className="pp-comps pp-results">{results.map((comp) => row(comp, <button className="secondary" disabled={have(comp)} onClick={() => add(comp)}>{have(comp) ? "Added" : "Add"}</button>))}
        <li className="pp-close"><button className="link-button" onClick={() => setResults(null)}>Close results</button><small>From Wikipedia. Not every title is there, especially smaller releases; add those by hand.</small></li></ul>}
      <div className="pp-ai">
        <b><Sparkles size={14}/> Suggest comparable titles</b>
        <select aria-label="Where from" value={region} onChange={(event) => setRegion(event.target.value as CompsRegion)}><option value="both">Nollywood / African and international</option><option value="nollywood">Nollywood / African</option><option value="international">International</option></select>
        <label className="sw-check"><input type="checkbox" checked={recent} onChange={(event) => setRecent(event.target.checked)}/> Recent (last 10 years)</label>
        <button className="secondary" disabled={busy !== null} onClick={() => void suggest()}>{busy === "ai" ? "Thinking…" : aiSettings ? "Suggest" : "Add an AI key…"}</button>
      </div>
      {suggested && <ul className="pp-comps pp-results">{suggested.map((comp) => row(comp, <button className="secondary" disabled={have(comp)} onClick={() => add(comp)}>{have(comp) ? "Added" : "Add"}</button>))}
        <li className="pp-close"><button className="link-button" onClick={() => setSuggested(null)}>Close suggestions</button><small>AI suggestions can be wrong. Each is checked against Wikipedia; check anything marked "Couldn't confirm" yourself.</small></li></ul>}
    </div>}
  </section>;
}

/** The one-sheet, synopsis or treatment as a printable page (also the on-screen preview). */
function Doc({ pitch, data, doc }: { pitch: PitchPack; data: ProjectData; doc: "one-sheet" | "synopsis" | "treatment" }) {
  const blocks = documentBlocks(pitch, data, doc);
  return <article className="pp-doc">
    {blocks.map((block, index) => block.kind === "title" ? <h1 key={index}>{block.text}</h1> : block.kind === "subtitle" ? <p key={index} className="pp-doc-sub">{block.text}</p>
      : block.kind === "h" ? <h2 key={index}>{block.text}</h2> : block.kind === "label" ? <p key={index} className="pp-doc-logline">{block.text}</p> : <p key={index}>{block.text}</p>)}
  </article>;
}

/** The pitch deck: landscape slides, one per page when printed. */
function Deck({ pitch, data }: { pitch: PitchPack; data: ProjectData }) {
  const slides = deckSlides(pitch, data);
  const tone = pitch.images.filter((image) => image.kind === "tone" || image.kind === "reference");
  const cover = tone[0];
  const cast = pitchCharacters(pitch, data);
  const characterPhoto = (name: string) => pitch.images.find((image) => image.kind === "character" && image.caption.trim().toLowerCase() === name.trim().toLowerCase())?.dataUrl;
  const episodes = episodeSummaries(data);
  const text = (value: string) => <div className={`pp-text ${value.length < 500 ? "short" : ""}`}>{textBlocks(value).map((block, index) => <p key={index}>{block.text}</p>)}</div>;
  const slide = (id: SlideId) => {
    const label = SLIDES.find((item) => item.id === id)!.label;
    if (id === "title") return <div className="pp-slide pp-cover" style={cover ? { backgroundImage: `linear-gradient(90deg,rgba(18,14,12,.9),rgba(18,14,12,.35)),url(${cover.dataUrl})` } : undefined}>
      <div><h1>{pitch.title || "Untitled"}</h1><p>{[pitch.genre, pitch.formatLength].filter(Boolean).join(" · ")}</p>{pitch.contact.name && <p className="pp-by">by {pitch.contact.name}</p>}</div></div>;
    const head = <span className="pp-slide-label">{label}</span>;
    if (id === "logline") return <div className="pp-slide pp-centre">{head}<p className="pp-big">{pitch.logline}</p></div>;
    if (id === "why") return <div className="pp-slide">{head}{text(pitch.whyNow)}</div>;
    if (id === "tone") return <div className="pp-slide">{head}<div className={`pp-tone n${Math.min(tone.length, 6)}`}>{tone.slice(0, 6).map((image) => <figure key={image.id}><img src={image.dataUrl} alt=""/>{image.caption && <figcaption>{image.caption}</figcaption>}</figure>)}</div></div>;
    if (id === "characters") return <div className="pp-slide">{head}<div className="pp-chars">{cast.slice(0, 6).map((item) => { const photo = characterPhoto(item.name) ?? item.picture; return <div key={item.id} className="pp-char">
      {photo ? <img src={photo} alt=""/> : <i style={{ background: item.colour }}>{displayName(item).slice(0, 1)}</i>}
      <div><b>{displayName(item)}</b>{item.role && <small>{item.role}</small>}<p>{characterLine(item)}</p></div></div>; })}</div></div>;
    if (id === "story") return <div className="pp-slide">{head}{text(pitch.oneSheetSynopsis || shortSynopsis(pitch.synopsis, 180))}</div>;
    if (id === "episodes") return <div className="pp-slide">{head}<div className="pp-eps">{episodes.slice(0, 8).map((item) => <div key={item.label}><b>{item.label}</b><p>{item.text.length > 260 ? `${item.text.slice(0, 257)}…` : item.text}</p></div>)}</div></div>;
    if (id === "comps") return <div className="pp-slide">{head}{pitch.compsLine && <p className="pp-big small">{pitch.compsLine}</p>}<div className="pp-comp-list">{pitch.comps.slice(0, 6).map((comp) => <div key={comp.id}><b>{comp.title}{comp.year ? ` (${comp.year})` : ""}</b>{comp.why && <p>{comp.why}</p>}</div>)}</div></div>;
    if (id === "audience") return <div className="pp-slide">{head}{text(pitch.audience)}</div>;
    return <div className="pp-slide">{head}{text(pitch.aboutWriter)}{contactLine(pitch) && <p className="pp-contact">{contactLine(pitch)}</p>}</div>;
  };
  return <div className="pp-deck">{slides.map((id) => <section key={id} className="pp-slide-wrap" aria-label={SLIDES.find((item) => item.id === id)!.label}>{slide(id)}</section>)}</div>;
}

/** Pitch images are kept fairly large (deck slides), but shrunk to keep the project file manageable. */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; });
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally { URL.revokeObjectURL(url); }
}

/** The parts only the bible needs; everything else comes from the other stages (edited there). */
function BibleEditor({ pitch, data, series, editable, set, onOpenProfolio, onOpenWorld, onNotice }: {
  pitch: PitchPack; data: ProjectData; series: boolean; editable: boolean; set(patch: Partial<PitchPack>): void; onOpenProfolio(): void; onOpenWorld?(): void; onNotice(text: string): void;
}) {
  const bible = pitch.bible ?? emptyBible();
  const setBible = (patch: Partial<typeof bible>) => set({ bible: { ...bible, ...patch } });
  const refill = (key: "seasonArc" | "themes", value: string, from: string) => {
    if (!value.trim()) { onNotice(`Nothing to bring in from ${from} yet.`); return; }
    if (bible[key].trim() && bible[key] !== value && !window.confirm(`Replace what's here with the text from ${from}?`)) return;
    setBible({ [key]: value });
  };
  const startEpisodes = () => {
    const found = episodesFromStages(data);
    if (!found.length) { onNotice("No episodes yet. Plan them in Structure (Series) or lay out the Story Wall in episodes."); return; }
    if (bible.episodes.some((item) => item.text.trim()) && !window.confirm("Replace your episode summaries with a fresh start from your beats?")) return;
    setBible({ episodes: found });
  };
  const has = bibleHas(pitch, data);
  return <>
    <p className="hint">The {series ? "series" : "story"} bible is put together from every stage. The world, glossary{series ? " and story so far" : ""} come from <button className="link-button" onClick={onOpenWorld}>World</button>; characters from <button className="link-button" onClick={onOpenProfolio}>Profolio</button>; logline and tone images from Pitch details. Edit them there. The parts below are only for the bible.</p>
    {series && <Area label="Story engine" hint="What keeps producing episodes: the situation or conflict that gives every week a story." value={bible.storyEngine} rows={4} editable={editable} onChange={(storyEngine) => setBible({ storyEngine })}/>}
    <Area label="Tone and style" hint="How it feels and looks: pace, humour, darkness, camera, music. Your tone images are added in the PDF." value={bible.tone} rows={4} editable={editable} onChange={(tone) => setBible({ tone })}/>
    {series && <Area label="The season as one story" hint="The season's arc from the premiere to the finale." value={bible.seasonArc} rows={6} editable={editable} onChange={(seasonArc) => setBible({ seasonArc })}
      action={<button className="link-button" onClick={() => refill("seasonArc", seasonArcFromStructure(data), "your Structure season")}><RefreshCw size={12}/> From your Structure season</button>}/>}
    {series && <div className="pp-field"><div className="pf-label"><label>Episode summaries</label><span className="pf-spacer"/>{editable && <button className="link-button" onClick={startEpisodes}><RefreshCw size={12}/> Start from your beats</button>}</div>
      <small className="pp-hint">One paragraph per episode. Start from your Structure episode beats (or Story Wall cards), then write them up.</small>
      {bible.episodes.map((episode) => <div key={episode.id} className="pp-episode"><input aria-label="Episode name" value={episode.label} disabled={!editable} onChange={(event) => setBible({ episodes: bible.episodes.map((item) => item.id === episode.id ? { ...item, label: event.target.value } : item) })}/>
        <textarea aria-label={`${episode.label} summary`} rows={3} value={episode.text} disabled={!editable} onChange={(event) => setBible({ episodes: bible.episodes.map((item) => item.id === episode.id ? { ...item, text: event.target.value } : item) })}/></div>)}
      {!bible.episodes.length && <small className="pp-hint">No episode summaries yet.</small>}</div>}
    {series && <Area label="Future seasons" hint="Where the story could go next: one paragraph per season is plenty." value={bible.futureSeasons} rows={4} editable={editable} onChange={(futureSeasons) => setBible({ futureSeasons })}/>}
    <Area label="Themes" hint="What the story is really about underneath." value={bible.themes} rows={3} editable={editable} onChange={(themes) => setBible({ themes })}
      action={<button className="link-button" onClick={() => refill("themes", data.idea?.themes.trim() ?? "", "Story Idea")}><RefreshCw size={12}/> From Story Idea</button>}/>
    <div className="pp-slides-list"><h4>Sections</h4>
      {bibleSections(series).map((section) => <label key={section.id} className={`pp-slide-toggle ${has[section.id] ? "" : "empty"}`}>
        <input type="checkbox" disabled={!editable || !has[section.id] || section.id === "overview"} checked={has[section.id] && !bible.skip.includes(section.id)}
          onChange={(event) => setBible({ skip: event.target.checked ? bible.skip.filter((id) => id !== section.id) : [...bible.skip, section.id] })}/>
        {section.label}{!has[section.id] && <small>nothing to show yet</small>}</label>)}
    </div>
  </>;
}

/** The bible as a printable document, with pictures (also the on-screen preview). */
function BibleDoc({ pitch, data }: { pitch: PitchPack; data: ProjectData }) {
  const c = bibleContent(pitch, data); const has = bibleHas(pitch, data);
  const sections = bibleSections(c.series).filter((section) => has[section.id] && !c.bible.skip.includes(section.id));
  const paras = (text: string) => textBlocks(text).map((block, index) => block.kind === "h" ? <h3 key={index}>{block.text}</h3> : <p key={index}>{block.text}</p>);
  return <article className="pp-doc pp-bible">
    <header className="pp-bible-cover">{c.tone[0] && <img src={c.tone[0].dataUrl} alt=""/>}<div><h1>{pitch.title || "Untitled"}</h1>
      <p className="pp-doc-sub">{[c.series ? "Series bible" : "Story bible", pitch.genre, pitch.formatLength].filter(Boolean).join(" · ")}</p>{pitch.contact.name && <p className="pp-doc-sub">by {pitch.contact.name}</p>}</div></header>
    {sections.map((section) => <section key={section.id}><h2>{section.label}</h2>
      {section.id === "overview" && <>{pitch.logline && <p className="pp-doc-logline">{pitch.logline}</p>}{paras(pitch.oneSheetSynopsis)}{pitch.compsLine && <p><b>Comparable titles:</b> {pitch.compsLine}</p>}</>}
      {section.id === "engine" && paras(c.bible.storyEngine)}
      {section.id === "tone" && <>{paras(c.bible.tone)}{c.tone.length > 0 && <div className="pp-bible-grid">{c.tone.slice(0, 6).map((image) => <figure key={image.id}><img src={image.dataUrl} alt=""/>{image.caption && <figcaption>{image.caption}</figcaption>}</figure>)}</div>}</>}
      {section.id === "world" && <>
        {c.locations.map((location) => <div key={location.id} className="pp-bible-entry">{location.picture && <img src={location.picture} alt=""/>}<div><h3>{location.setting ? `${location.setting}. ` : ""}{location.name}</h3>{location.description && <p>{location.description}</p>}</div></div>)}
        {c.rules.length > 0 && <><h3>Rules of the world</h3><ul>{c.rules.map((rule) => <li key={rule.id}>{rule.rule}{rule.broken && <> <i>Broken: {rule.broken}</i></>}</li>)}</ul></>}
        {(c.history || c.timeline.length > 0) && <><h3>History</h3>{paras(c.history)}{c.timeline.length > 0 && <ul>{c.timeline.map((event) => <li key={event.id}><b>{event.when}</b> {event.what}</li>)}</ul>}</>}
      </>}
      {section.id === "characters" && c.cast.map((item) => <div key={item.id} className="pp-bible-entry">{item.picture ? <img className="round" src={item.picture} alt=""/> : <i className="pp-initial" style={{ background: item.colour }}>{displayName(item).slice(0, 1)}</i>}
        <div><h3>{displayName(item)}{item.role && <small> · {item.role}</small>}</h3><dl>{characterBibleLines(item).map((line) => <div key={line.label}><dt>{line.label}</dt><dd>{line.value}</dd></div>)}</dl></div></div>)}
      {section.id === "season" && (c.series ? <>{paras(c.bible.seasonArc)}{c.episodes.map((episode) => <div key={episode.id}><h3>{episode.label}</h3>{paras(episode.text)}</div>)}</> : paras(pitch.synopsis || pitch.oneSheetSynopsis))}
      {section.id === "so-far" && c.storySoFar.map((entry) => <div key={entry.id}><h3>{entry.season}</h3>{paras(entry.text)}</div>)}
      {section.id === "future" && paras(c.bible.futureSeasons)}
      {section.id === "themes" && paras(c.bible.themes)}
      {section.id === "glossary" && <dl className="pp-glossary">{c.glossary.map((term) => <div key={term.id}><dt>{term.term}{term.language && <small> ({term.language})</small>}</dt><dd>{term.meaning}{term.pronunciation && <i> Say: {term.pronunciation}</i>}</dd></div>)}</dl>}
    </section>)}
    {contactLine(pitch) && <section><h2>Contact</h2><p>{contactLine(pitch)}</p></section>}
  </article>;
}
