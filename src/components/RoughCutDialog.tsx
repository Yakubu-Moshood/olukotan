import { useMemo, useRef, useState } from "react";
import { FileUp, Sparkles, X } from "lucide-react";
import { askAi, PROVIDER_NAMES, type AiSettings } from "../lib/ai-breakdown";
import { docxPlainText } from "../lib/docx-import";
import {
  applyEpisodePass, createRoughCut, episodeRequest, episodeSystem, estimateTokens, isLargeStory, mergeEpisodePasses, parseEpisodePass, parseRoughCut, planRequest, planSystem,
  roughCutCards, roughCutRequest, roughCutSystem, SOURCE_LABELS, storyMaterial,
  type EpisodePass, type RoughCutOptions, type RoughCutPlan, type RoughCutSource,
} from "../lib/rough-cut";
import { cardsIn, containerKindName, containerLabel, containersFor, isNote } from "../lib/story-wall";
import type { ProjectData, StoryWall } from "../types";
import { Field, Modal } from "./dialogs/Modal";

const SOURCES: RoughCutSource[] = ["idea", "structure", "world", "profolio"];

/** Which of the writer's stages have something in them worth sending. */
function hasMaterial(data: Partial<ProjectData> | undefined, source: RoughCutSource): boolean {
  if (!data) return false;
  if (source === "idea") return Boolean(data.idea && [data.idea.synopsis, data.idea.logline, data.idea.dump, data.idea.workingTitle].some((v) => v?.trim()));
  if (source === "structure") return Boolean(data.structure && [data.structure.film, data.structure.season, ...data.structure.episodes.map((e) => e.outline)].some((o) => o.beats.some((b) => b.text.trim())));
  if (source === "world") return Boolean(data.world && (data.world.locations.length || data.world.rules.length || data.world.history.trim() || data.world.timeline.length));
  return Boolean(data.profolio?.characters.length);
}

/**
 * Assemble rough cut (AI): setup → the AI reads → the writer reviews → Create rough cut makes a new arrangement with its own
 * episodes. Nothing changes before Create; Main is never touched; one Undo takes it all back.
 */
export function RoughCutDialog({ wall, data, aiSettings, onAiSettings, onClose, onCreate }: {
  wall: StoryWall; data?: Partial<ProjectData>; aiSettings: AiSettings | null; onAiSettings?(): void; onClose(): void;
  onCreate(next: StoryWall, notice: string): void;
}) {
  const withCards = wall.characters.filter((c) => wall.cards.some((card) => !isNote(card) && !card.sharedFrom?.length && card.ownerId === c.id));
  const shared = containersFor(wall).length;
  const totalCards = roughCutCards(wall, withCards.map((c) => c.id)).length;
  const [episodes, setEpisodes] = useState(Math.max(1, shared || Math.min(8, Math.ceil(totalCards / 8)) || 1));
  const [useTarget, setUseTarget] = useState(true);
  const [target, setTarget] = useState(Math.max(1, Math.round(totalCards / Math.max(1, shared || 6))));
  const [flashbacks, setFlashbacks] = useState(false);
  const [chosen, setChosen] = useState<string[]>(withCards.map((c) => c.id));
  const [sources, setSources] = useState<RoughCutSource[]>(SOURCES.filter((s) => hasMaterial(data, s)));
  const [document, setDocument] = useState<{ name: string; text: string } | null>(null);
  const [docError, setDocError] = useState("");
  const cutCount = wall.arrangements.filter((a) => /^Rough cut \d+/u.test(a.name)).length;
  const [name, setName] = useState(`Rough cut ${cutCount + 1} (AI)`);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [plan, setPlan] = useState<RoughCutPlan | null>(null);
  const [pickShared, setPickShared] = useState<Set<number>>(new Set());
  const [pickFixes, setPickFixes] = useState<Set<number>>(new Set());
  const [pickGaps, setPickGaps] = useState<Set<number>>(new Set());
  const file = useRef<HTMLInputElement>(null);

  const options: RoughCutOptions = { episodes, scenesPerEpisode: useTarget ? target : null, allowFlashbacks: flashbacks, characterIds: chosen, sources, document: document ?? undefined };
  const chosenNames = wall.characters.filter((c) => chosen.includes(c.id)).map((c) => c.name);
  const material = useMemo(() => storyMaterial(data ?? {}, sources, chosenNames), [data, sources, chosenNames.join("|")]);
  const request = useMemo(() => roughCutRequest(wall, options, material), [wall, material, episodes, chosen.join("|"), document, flashbacks, useTarget, target]);
  const cards = roughCutCards(wall, chosen);
  const large = useMemo(() => isLargeStory(wall, options, material), [request]);
  const tokens = large
    ? estimateTokens(planSystem(options) + planRequest(wall, options, material)) + estimateTokens(roughCutRequest(wall, { ...options, document: undefined }, "")) + episodes * (2500 + estimateTokens(material.slice(0, 6000)))
    : estimateTokens(roughCutSystem(options) + request) + 3000;
  const kindName = containerKindName(wall);

  const attach = async (picked?: File) => {
    if (file.current) file.current.value = "";
    if (!picked) return;
    setDocError("");
    try {
      const text = /\.docx$/iu.test(picked.name) ? await docxPlainText(new Uint8Array(await picked.arrayBuffer()))
        : /\.pdf$/iu.test(picked.name) ? await (await import("../lib/pdf-text")).pdfPlainText(new Uint8Array(await picked.arrayBuffer()))
          : /\.(doc|pages|odt|rtf)$/iu.test(picked.name) ? (() => { throw new Error("Save it as a Word .docx (or plain text) first, then attach that."); })()
            : await picked.text();
      if (!text.trim()) throw new Error("That file has no text Olukotan can read.");
      setDocument({ name: picked.name, text });
    } catch (reason) { setDocError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const assemble = async () => {
    if (!aiSettings) return;
    setBusy(true); setError(""); setWarning("");
    try {
      let result: RoughCutPlan;
      if (!large) {
        setProgress("Reading your story…");
        result = parseRoughCut(await askAi(aiSettings, request, fetch, { system: roughCutSystem(options), maxTokens: 8000 }), wall, options);
      } else {
        // Large story: plan the season from short card lines, then refine each episode with its cards in full.
        setProgress("Planning the season…");
        const season = parseRoughCut(await askAi(aiSettings, planRequest(wall, options, material), fetch, { system: planSystem(options), maxTokens: 8000 }), wall, options);
        const passes: (EpisodePass | null)[] = [];
        let failed = 0;
        for (let i = 0; i < season.episodes.length; i++) {
          const episode = season.episodes[i];
          if (episode.cards.length < 2) { passes.push(null); continue; }
          setProgress(`${kindName} ${i + 1} of ${season.episodes.length}…`);
          try {
            const context = { number: i + 1, total: season.episodes.length, title: episode.title, summary: episode.summary, previous: season.episodes[i - 1]?.summary, next: season.episodes[i + 1]?.summary };
            passes.push(parseEpisodePass(await askAi(aiSettings, episodeRequest(wall, episode.cards, context, material), fetch, { system: episodeSystem(flashbacks), maxTokens: 6000 }), wall, episode.cards, flashbacks));
          } catch { passes.push(null); failed++; }
        }
        result = mergeEpisodePasses(season, passes);
        if (failed) setWarning(`${failed} ${failed === 1 ? kindName.toLowerCase() + " couldn't" : kindName.toLowerCase() + "s couldn't"} be checked in detail, so ${failed === 1 ? "it keeps" : "they keep"} the season plan's order with no contradiction or gap check. You can re-assemble ${failed === 1 ? "it" : "them"} later from the ${kindName.toLowerCase()}'s ⋯ menu.`);
      }
      if (!result.episodes.some((e) => e.cards.length)) throw new Error("The AI didn't place any cards. Try again, or check the characters you chose have cards.");
      setPlan(result);
      setPickShared(new Set(result.shared.map((_, i) => i)));
      setPickFixes(new Set());
      setPickGaps(new Set(result.gaps.map((_, i) => i)));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); setProgress(""); }
  };

  const card = (id: string) => wall.cards.find((c) => c.id === id);
  const refOf = (id: string) => card(id)?.ref ?? "?";
  const toggle = (set: Set<number>, i: number, update: (next: Set<number>) => void) => { const next = new Set(set); if (next.has(i)) next.delete(i); else next.add(i); update(next); };

  const create = () => {
    if (!plan) return;
    const next = createRoughCut(wall, plan, { shared: pickShared, fixes: pickFixes, gaps: pickGaps }, name.trim() || "Rough cut (AI)", kindName);
    const placed = plan.episodes.reduce((n, e) => n + e.cards.length, 0);
    onCreate(next, `${name.trim() || "Rough cut (AI)"} created: ${placed} cards in ${plan.episodes.length} ${kindName.toLowerCase()}s. Main is unchanged; Undo takes it back.`);
  };

  if (plan) {
    return <Modal title="Your rough cut" eyebrow="Story Wall · Assemble rough cut" onClose={onClose} width={860} className="rough-cut"
      footer={<><button className="secondary" onClick={() => setPlan(null)}>Back</button><span className="rc-spacer"/><button className="secondary" onClick={onClose}>Cancel</button>
        <button className="primary" onClick={create}>Create rough cut</button></>}>
      {warning && <p className="rc-error" role="status">{warning}</p>}
      <p className="rc-lead">Nothing has changed yet. Untick anything you don't want, then <b>Create rough cut</b>: it becomes a new arrangement, <b>{name}</b>, with its own {kindName.toLowerCase()}s. Main stays as it is.</p>
      <section className="rc-section">
        <h3>{kindName}s</h3>
        <ol className="rc-episodes">{plan.episodes.map((episode, i) => <li key={i}>
          <div><b>{kindName} {i + 1}{episode.title ? ` · ${episode.title}` : ""}</b> <span className="rc-muted">{episode.cards.length} cards</span></div>
          {episode.summary && <p>{episode.summary}</p>}
          <div className="rc-refs">{episode.cards.map((id) => <span key={id} className="rc-ref" title={card(id)?.shortTitle}>{refOf(id)}</span>)}</div>
        </li>)}</ol>
        {plan.reordered > 0 && <p className="rc-muted">{plan.reordered} {plan.reordered === 1 ? "card was" : "cards were"} put back into the character's story order (flashbacks are off).</p>}
      </section>
      {plan.shared.length > 0 && <section className="rc-section">
        <h3>Shared events <span className="rc-muted">combined into one shared card in the rough cut; both original cards are kept, unchanged</span></h3>
        {plan.shared.map((item, i) => <label key={i} className="rc-item"><input type="checkbox" checked={pickShared.has(i)} onChange={() => toggle(pickShared, i, setPickShared)}/>
          <span><b>{item.cards.map(refOf).join(" + ")}</b>{item.why ? ` — ${item.why}` : ""}</span></label>)}
      </section>}
      {plan.contradictions.length > 0 && <section className="rc-section">
        <h3>Contradictions <span className="rc-muted">a fix changes that card everywhere; its original text is kept on the card</span></h3>
        {plan.contradictions.map((item, i) => <div key={i} className="rc-item rc-contradiction">
          <div><b>{item.cards.map(refOf).join(", ")}</b> — {item.problem}</div>
          {item.fix ? <>
            <div className="rc-fix"><span className="rc-muted">Suggested fix to {refOf(item.fix.card)}:</span><p>{item.fix.text}</p></div>
            <button className={pickFixes.has(i) ? "primary" : "secondary"} aria-pressed={pickFixes.has(i)} onClick={() => toggle(pickFixes, i, setPickFixes)}>{pickFixes.has(i) ? "✓ Fix will be applied" : "Apply this fix"}</button>
          </> : <p className="rc-muted">No fix suggested: worth a look yourself.</p>}
        </div>)}
      </section>}
      {plan.gaps.length > 0 && <section className="rc-section">
        <h3>Gaps <span className="rc-muted">added as GAP sticky notes where they fall, for you to fill</span></h3>
        {plan.gaps.map((gap, i) => <label key={i} className="rc-item"><input type="checkbox" checked={pickGaps.has(i)} onChange={() => toggle(pickGaps, i, setPickGaps)}/>
          <span><b>{kindName} {gap.episode}{gap.after ? `, after ${refOf(gap.after)}` : ", at the start"}</b> — {gap.note}</span></label>)}
      </section>}
      {plan.unplaced.length > 0 && <section className="rc-section">
        <h3>Not placed <span className="rc-muted">these stay in Unassigned in the rough cut</span></h3>
        <div className="rc-refs">{plan.unplaced.map((id) => <span key={id} className="rc-ref" title={card(id)?.shortTitle}>{refOf(id)}</span>)}</div>
      </section>}
    </Modal>;
  }

  const provider = PROVIDER_NAMES[aiSettings?.provider ?? "anthropic"];
  return <Modal title="Assemble rough cut" eyebrow="Story Wall · AI" onClose={busy ? () => undefined : onClose} width={640} className="rough-cut"
    footer={<><button className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
      {aiSettings ? <button className="primary" disabled={busy || !cards.length || episodes < 1} onClick={() => void assemble()}><Sparkles size={15}/> {busy ? progress || "Reading your story…" : "Assemble rough cut"}</button>
        : <button className="primary" onClick={onAiSettings}>Set up AI…</button>}</>}>
    <p className="rc-lead">The AI reads your character breakdowns, finds shared events, flags contradictions and gaps, and lays the cards out into {kindName.toLowerCase()}s as a first draft, like a rough cut in editing. You review everything before anything changes. It doesn't write scenes.</p>
    <div className="rc-grid">
      <Field label={`Number of ${kindName.toLowerCase()}s`}><input type="number" min={1} max={40} value={episodes} onChange={(event) => setEpisodes(Math.max(1, Math.min(40, Number(event.target.value) || 1)))}/></Field>
      <div className="rc-target">
        <label className="sw-switch"><input type="checkbox" role="switch" checked={useTarget} onChange={() => setUseTarget(!useTarget)}/><span aria-hidden="true"/>Scenes per {kindName.toLowerCase()}</label>
        {useTarget && <input type="number" aria-label={`Scenes per ${kindName.toLowerCase()}`} min={1} max={80} value={target} onChange={(event) => setTarget(Math.max(1, Math.min(80, Number(event.target.value) || 1)))}/>}
      </div>
    </div>
    <div className="rc-flash"><label className="sw-switch"><input type="checkbox" role="switch" checked={flashbacks} onChange={() => setFlashbacks(!flashbacks)}/><span aria-hidden="true"/>Allow flashbacks</label><small className="rc-muted">Off: every character's cards stay in their story order.</small></div>
    <fieldset className="rc-fieldset"><legend>Characters</legend>
      {withCards.length ? withCards.map((c) => <label key={c.id} className="rc-check"><input type="checkbox" checked={chosen.includes(c.id)} onChange={() => setChosen(chosen.includes(c.id) ? chosen.filter((id) => id !== c.id) : [...chosen, c.id])}/>
        {c.name} <span className="rc-muted">{roughCutCards(wall, [c.id]).length}</span></label>) : <p className="rc-muted">No character has cards yet. Add or import each character's story first.</p>}
    </fieldset>
    <fieldset className="rc-fieldset"><legend>Use from your other stages</legend>
      {SOURCES.map((s) => { const has = hasMaterial(data, s); return <label key={s} className="rc-check" title={has ? "" : "Nothing written there yet"}><input type="checkbox" disabled={!has} checked={sources.includes(s)} onChange={() => setSources(sources.includes(s) ? sources.filter((v) => v !== s) : [...sources, s])}/>{SOURCE_LABELS[s]}{!has && <span className="rc-muted"> (empty)</span>}</label>; })}
    </fieldset>
    <div className="rc-doc">
      {document ? <span className="rc-docname">📄 {document.name} <span className="rc-muted">{document.text.length.toLocaleString()} characters</span> <button className="icon-button" aria-label="Remove story document" onClick={() => setDocument(null)}><X size={13}/></button></span>
        : <button className="secondary" onClick={() => file.current?.click()}><FileUp size={15}/> Attach a story document…</button>}
      <span className="rc-muted">Treatment, synopsis or story notes (Word, PDF or text). Optional.</span>
      {docError && <p className="rc-error">{docError}</p>}
      <input ref={file} type="file" hidden accept=".docx,.pdf,.txt,.md,.markdown,text/plain,text/markdown,application/pdf" onChange={(event) => void attach(event.target.files?.[0])}/>
    </div>
    <Field label="Name of the new arrangement"><input value={name} onChange={(event) => setName(event.target.value)}/></Field>
    {large && <p className="rc-size rc-large"><b>Big story ({cards.length} cards):</b> done in steps so nothing is rushed. First the season plan, then each {kindName.toLowerCase()} in detail ({episodes + 1} requests). Contradictions are checked within each {kindName.toLowerCase()}.</p>}
    <p className="rc-size">Sends {cards.length} cards{material ? `, your ${sources.map((s) => SOURCE_LABELS[s]).join(", ")}` : ""}{document ? ` and ${document.name}` : ""} to {aiSettings ? provider : "your AI provider"}: about {tokens.toLocaleString()} tokens. Your key stays on this device.</p>
    {error && <p className="rc-error" role="alert">{error}</p>}
  </Modal>;
}

/**
 * Re-assemble one episode (AI): the episode's own cards in a better order, with contradictions, gaps and a fresh title
 * checked. Only this episode changes, and only after the writer applies it; one Undo takes it back.
 */
export function EpisodeAiDialog({ wall, containerId, data, aiSettings, onAiSettings, onClose, onApply }: {
  wall: StoryWall; containerId: string; data?: Partial<ProjectData>; aiSettings: AiSettings | null; onAiSettings?(): void; onClose(): void;
  onApply(next: StoryWall, notice: string): void;
}) {
  const list = containersFor(wall);
  const index = list.findIndex((c) => c.id === containerId);
  const container = list[index];
  const scenes = cardsIn(wall, containerId).filter((c) => !isNote(c));
  const [flashbacks, setFlashbacks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pass, setPass] = useState<EpisodePass | null>(null);
  const [fixes, setFixes] = useState<Set<number>>(new Set());
  const [gaps, setGaps] = useState<Set<number>>(new Set());
  const [retitle, setRetitle] = useState(true);
  const sources = SOURCES.filter((s) => hasMaterial(data, s));
  const material = useMemo(() => storyMaterial(data ?? {}, sources, wall.characters.map((c) => c.name)), [data]);
  const kindName = containerKindName(wall);
  const context = { number: index + 1, total: list.length, title: container?.title, summary: container?.summary, previous: list[index - 1]?.summary, next: list[index + 1]?.summary };
  const request = episodeRequest(wall, scenes.map((c) => c.id), context, material);
  const tokens = estimateTokens(episodeSystem(flashbacks) + request) + 2500;
  const refOf = (id: string) => wall.cards.find((c) => c.id === id)?.ref ?? "?";
  const oldGaps = cardsIn(wall, containerId).filter((c) => isNote(c) && /^\s*GAP:/iu.test(c.description)).length;
  if (!container) return null;
  const toggle = (set: Set<number>, i: number, update: (next: Set<number>) => void) => { const next = new Set(set); if (next.has(i)) next.delete(i); else next.add(i); update(next); };

  const run = async () => {
    if (!aiSettings) return;
    setBusy(true); setError("");
    try {
      const result = parseEpisodePass(await askAi(aiSettings, request, fetch, { system: episodeSystem(flashbacks), maxTokens: 6000 }), wall, scenes.map((c) => c.id), flashbacks);
      setPass(result); setFixes(new Set()); setGaps(new Set(result.gaps.map((_, i) => i))); setRetitle(Boolean(result.title));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); }
  };

  if (pass) {
    const changed = pass.cards.some((id, i) => id !== scenes[i]?.id);
    return <Modal title={`Re-assembled: ${containerLabel(container)}`} eyebrow="Story Wall · AI" onClose={onClose} width={720} className="rough-cut"
      footer={<><button className="secondary" onClick={() => setPass(null)}>Back</button><span className="rc-spacer"/><button className="secondary" onClick={onClose}>Cancel</button>
        <button className="primary" onClick={() => onApply(applyEpisodePass(wall, containerId, pass, { fixes, gaps, retitle }), `${container.name} re-assembled. Only this ${kindName.toLowerCase()} changed; Undo takes it back.`)}>Apply to {container.name}</button></>}>
      <p className="rc-lead">Nothing has changed yet. Only {container.name} changes when you apply; sticky notes keep their place{oldGaps ? `, and its ${oldGaps} old GAP ${oldGaps === 1 ? "note is" : "notes are"} replaced by the ones ticked below` : ""}.</p>
      <section className="rc-section"><h3>New order {!changed && <span className="rc-muted">same as now</span>}</h3>
        <div className="rc-order"><div><span className="rc-muted">Now</span><div className="rc-refs">{scenes.map((c) => <span key={c.id} className="rc-ref">{c.ref}</span>)}</div></div>
          <div><span className="rc-muted">Suggested</span><div className="rc-refs">{pass.cards.map((id) => <span key={id} className="rc-ref">{refOf(id)}</span>)}</div></div></div>
        {pass.reordered > 0 && <p className="rc-muted">{pass.reordered} {pass.reordered === 1 ? "card was" : "cards were"} put back into the character's story order (flashbacks are off).</p>}
      </section>
      {(pass.title || pass.summary) && <section className="rc-section"><label className="rc-item"><input type="checkbox" checked={retitle} onChange={() => setRetitle(!retitle)}/>
        <span>Use the new title and summary: <b>{pass.title}</b>{pass.summary ? ` — ${pass.summary}` : ""}{container.title ? <span className="rc-muted"> (now: {container.title})</span> : null}</span></label></section>}
      {pass.contradictions.length > 0 && <section className="rc-section"><h3>Contradictions <span className="rc-muted">a fix changes that card everywhere; its original text is kept on the card</span></h3>
        {pass.contradictions.map((item, i) => <div key={i} className="rc-item rc-contradiction">
          <div><b>{item.cards.map(refOf).join(", ")}</b> — {item.problem}</div>
          {item.fix ? <><div className="rc-fix"><span className="rc-muted">Suggested fix to {refOf(item.fix.card)}:</span><p>{item.fix.text}</p></div>
            <button className={fixes.has(i) ? "primary" : "secondary"} aria-pressed={fixes.has(i)} onClick={() => toggle(fixes, i, setFixes)}>{fixes.has(i) ? "✓ Fix will be applied" : "Apply this fix"}</button></>
            : <p className="rc-muted">No fix suggested: worth a look yourself.</p>}
        </div>)}</section>}
      {pass.gaps.length > 0 && <section className="rc-section"><h3>Gaps <span className="rc-muted">added as GAP sticky notes</span></h3>
        {pass.gaps.map((gap, i) => <label key={i} className="rc-item"><input type="checkbox" checked={gaps.has(i)} onChange={() => toggle(gaps, i, setGaps)}/>
          <span><b>{gap.after ? `After ${refOf(gap.after)}` : "At the start"}</b> — {gap.note}</span></label>)}</section>}
    </Modal>;
  }

  return <Modal title={`Re-assemble ${containerLabel(container)}`} eyebrow="Story Wall · AI" onClose={busy ? () => undefined : onClose} width={560} className="rough-cut"
    footer={<><button className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
      {aiSettings ? <button className="primary" disabled={busy || scenes.length < 2} onClick={() => void run()}><Sparkles size={15}/> {busy ? "Reading the episode…" : `Re-assemble ${container.name}`}</button>
        : <button className="primary" onClick={onAiSettings}>Set up AI…</button>}</>}>
    <p className="rc-lead">The AI reworks just this {kindName.toLowerCase()}: a better order for its {scenes.length} cards, contradictions, gaps, and a fresh title. The rest of the wall stays as it is, and you review before anything changes.</p>
    <div className="rc-flash"><label className="sw-switch"><input type="checkbox" role="switch" checked={flashbacks} onChange={() => setFlashbacks(!flashbacks)}/><span aria-hidden="true"/>Allow flashbacks</label><small className="rc-muted">Off: every character's cards stay in their story order.</small></div>
    <p className="rc-size">Sends this {kindName.toLowerCase()}'s {scenes.length} cards{sources.length ? `, your ${sources.map((s) => SOURCE_LABELS[s]).join(", ")}` : ""} and the neighbouring {kindName.toLowerCase()}s' summaries to {aiSettings ? PROVIDER_NAMES[aiSettings.provider ?? "anthropic"] : "your AI provider"}: about {tokens.toLocaleString()} tokens. Your key stays on this device.</p>
    {error && <p className="rc-error" role="alert">{error}</p>}
  </Modal>;
}
