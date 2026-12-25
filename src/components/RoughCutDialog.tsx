import { useMemo, useRef, useState } from "react";
import { FileUp, Sparkles, X } from "lucide-react";
import { askAi, PROVIDER_NAMES, type AiSettings } from "../lib/ai-breakdown";
import { docxPlainText } from "../lib/docx-import";
import {
  applyEpisodeBuild, BEATS, fillBeatGaps, buildRequest, buildSystem, createRoughCut, episodeOutline, estimateTokens, mergePlan, outlineRequest, outlineSystem,
  parseBuild, parseOutline, parseSort, roughCutCards, roughCutSize, runtimeOf, SCENE_RANGE, SOURCE_LABELS, sortRequest, sortSystem, storyMaterial,
  type EpisodeBuild, type RoughCutOptions, type RoughCutPlan, type RoughCutSource, type Runtime, type SeasonOutline,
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

/** Runs jobs a few at a time, in order of starting. */
async function pool<T>(count: number, size: number, job: (i: number) => Promise<T>): Promise<T[]> {
  const out: T[] = new Array(count);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, count) }, async () => { while (next < count) { const i = next++; out[i] = await job(i); } }));
  return out;
}
/** One request, tried again once if it fails (a busy service or a reply that wasn't JSON). */
async function twice<T>(run: () => Promise<T>): Promise<T> { try { return await run(); } catch { return run(); } }

const toggleIn = (set: Set<string>, key: string) => { const next = new Set(set); if (next.has(key)) next.delete(key); else next.add(key); return next; };

/**
 * Assemble rough cut (AI), story first: setup → season outline (the writer edits it) → cards sorted and episodes built →
 * review → Create rough cut makes a new arrangement with its own episodes. Nothing changes before Create; Main is never
 * touched; one Undo takes it all back.
 */
export function RoughCutDialog({ wall, data, aiSettings, onAiSettings, onClose, onCreate }: {
  wall: StoryWall; data?: Partial<ProjectData>; aiSettings: AiSettings | null; onAiSettings?(): void; onClose(): void;
  onCreate(next: StoryWall, notice: string): void;
}) {
  const withCards = wall.characters.filter((c) => wall.cards.some((card) => !isNote(card) && !card.sharedFrom?.length && card.ownerId === c.id));
  const shared = containersFor(wall).length;
  const [episodes, setEpisodes] = useState(Math.max(1, shared || 6));
  const [runtime, setRuntime] = useState<Runtime>(runtimeOf(wall.runtimeTarget));
  const [useTarget, setUseTarget] = useState(false);
  const [target, setTarget] = useState(Math.round((SCENE_RANGE[runtimeOf(wall.runtimeTarget)][0] + SCENE_RANGE[runtimeOf(wall.runtimeTarget)][1]) / 2));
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
  const [outline, setOutline] = useState<SeasonOutline | null>(null);
  const [plan, setPlan] = useState<RoughCutPlan | null>(null);
  const [merge, setMerge] = useState(true);
  const [fixes, setFixes] = useState<Set<string>>(new Set());
  const [gaps, setGaps] = useState<Set<string>>(new Set());
  const [showUnused, setShowUnused] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const options: RoughCutOptions = { episodes, runtime, scenesPerEpisode: useTarget ? target : null, allowFlashbacks: flashbacks, characterIds: chosen, sources, document: document ?? undefined };
  const chosenNames = wall.characters.filter((c) => chosen.includes(c.id)).map((c) => c.name);
  const material = useMemo(() => storyMaterial(data ?? {}, sources, chosenNames), [data, sources, chosenNames.join("|")]);
  const cards = roughCutCards(wall, chosen);
  const size = useMemo(() => roughCutSize(wall, options, material), [wall, material, episodes, runtime, chosen.join("|"), document, flashbacks, useTarget, target]);
  const kindName = containerKindName(wall);
  const kind = kindName.toLowerCase();
  const provider = PROVIDER_NAMES[aiSettings?.provider ?? "anthropic"];
  const refOf = (id: string) => wall.cards.find((c) => c.id === id)?.ref ?? "?";
  const titleOf = (id: string) => wall.cards.find((c) => c.id === id)?.shortTitle;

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

  // Step 1: the season outline, which the writer reads and edits before any card moves.
  const planSeason = async () => {
    if (!aiSettings) return;
    setBusy(true); setError(""); setProgress("Reading your story and planning the season…");
    try {
      const reply = await twice(() => askAi(aiSettings, outlineRequest(wall, options, material), fetch, { system: outlineSystem(options), maxTokens: 16000 }));
      setOutline(parseOutline(reply, options));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); setProgress(""); }
  };

  // Steps 2 and 3: sort every character's cards into episodes, then build each episode from its cards.
  const build = async () => {
    if (!aiSettings || !outline) return;
    setBusy(true); setError("");
    const warnings: string[] = [];
    try {
      const owners = chosen.filter((id) => cards.some((c) => c.ownerId === id));
      const episodeOf = new Map<string, number>();
      let sorted = 0;
      setProgress(`Sorting cards into ${kind}s: 0 of ${owners.length} characters…`);
      await pool(owners.length, 3, async (i) => {
        const ids = cards.filter((c) => c.ownerId === owners[i]).map((c) => c.id);
        try {
          const reply = await twice(() => askAi(aiSettings, sortRequest(wall, owners[i], ids, outline), fetch, { system: sortSystem(options), maxTokens: 8000 }));
          for (const [id, n] of parseSort(reply, ids, outline.episodes.length, flashbacks)) episodeOf.set(id, n);
        } catch {
          warnings.push(`${wall.characters.find((c) => c.id === owners[i])?.name ?? "A character"}'s cards couldn't be sorted, so they're left out of this cut.`);
          ids.forEach((id) => episodeOf.set(id, 0));
        }
        setProgress(`Sorting cards into ${kind}s: ${++sorted} of ${owners.length} characters…`);
      });
      let built = 0;
      setProgress(`Building ${kind}s: 0 of ${outline.episodes.length}…`);
      const builds = await pool<EpisodeBuild | null>(outline.episodes.length, 3, async (i) => {
        const ids = cards.filter((c) => episodeOf.get(c.id) === i + 1).map((c) => c.id);
        try {
          const reply = await twice(() => askAi(aiSettings, buildRequest(wall, options, outline, i, ids, material), fetch, { system: buildSystem(options), maxTokens: 12000 }));
          return parseBuild(reply, wall, ids, options);
        } catch {
          warnings.push(`${kindName} ${i + 1} couldn't be built, so it keeps its outline with no cards. You can re-assemble it later from its ⋯ menu.`);
          return { title: "", summary: "", scenes: [], gaps: [], unused: ids, contradictions: [], outOfOrder: 0 };
        } finally { setProgress(`Building ${kind}s: ${++built} of ${outline.episodes.length}…`); }
      });
      const result = mergePlan(outline, builds, cards.filter((c) => !episodeOf.get(c.id)).map((c) => c.id), warnings);
      setPlan(result);
      setFixes(new Set());
      setGaps(new Set(result.episodes.flatMap((e, ei) => e.gaps.map((_, i) => `${ei}:${i}`))));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); setProgress(""); }
  };

  const create = () => {
    if (!plan) return;
    const next = createRoughCut(wall, plan, { merge, fixes, gaps }, name.trim() || "Rough cut (AI)", runtime, kindName);
    const scenes = plan.episodes.reduce((n, e) => n + e.scenes.length, 0);
    onCreate(next, `${name.trim() || "Rough cut (AI)"} created: ${scenes} scenes in ${plan.episodes.length} ${kind}s, ${gaps.size} gaps to fill. Main is unchanged; Undo takes it back.`);
  };

  const editOutline = (ei: number, change: (e: SeasonOutline["episodes"][number]) => SeasonOutline["episodes"][number]) =>
    setOutline((o) => o && { episodes: o.episodes.map((e, i) => i === ei ? change(e) : e) });

  // ── Review the built rough cut ──
  if (plan) {
    const totalScenes = plan.episodes.reduce((n, e) => n + e.scenes.length, 0);
    const merged = plan.episodes.reduce((n, e) => n + e.scenes.filter((s) => s.cards.length > 1).length, 0);
    const [low, high] = SCENE_RANGE[runtime];
    return <Modal title="Your rough cut" eyebrow="Story Wall · Assemble rough cut" onClose={onClose} width={960} className="rough-cut"
      footer={<><button className="secondary" onClick={() => setPlan(null)}>Back to the outline</button><span className="rc-spacer"/><button className="secondary" onClick={onClose}>Cancel</button>
        <button className="primary" onClick={create}>Create rough cut</button></>}>
      {plan.warnings.map((w, i) => <p key={i} className="rc-error" role="status">{w}</p>)}
      <p className="rc-lead">Nothing has changed yet. {totalScenes} scenes in {plan.episodes.length} {kind}s, built to the outline beat by beat. <b>Create rough cut</b> makes it a new arrangement, <b>{name}</b>; Main stays as it is.</p>
      {merged > 0 && <label className="rc-item"><input type="checkbox" checked={merge} onChange={() => setMerge(!merge)}/><span><b>Merge cards that tell the same moment into one scene</b> ({merged} scenes). Each becomes one new shared card; the original cards are kept, unchanged.</span></label>}
      <div className="rc-season">{plan.episodes.map((episode, ei) => {
        const off = episode.scenes.length && (episode.scenes.length < low - 4 || episode.scenes.length > high + 4);
        return <details key={ei} className="rc-ep" open={ei === 0}>
          <summary><b>{kindName} {ei + 1}{episode.title ? ` · ${episode.title}` : ""}</b> <span className={off ? "rc-warn" : "rc-muted"}>{episode.scenes.length} scenes{off ? ` (aim ${low}-${high})` : ""}</span>{episode.gaps.length > 0 && <span className="rc-gapcount">{episode.gaps.length} {episode.gaps.length === 1 ? "gap" : "gaps"}</span>}</summary>
          {episode.summary && <p className="rc-sum">{episode.summary}</p>}
          {BEATS[runtime].map((beat) => {
            const scenes = episode.scenes.filter((s) => s.beat === beat);
            const beatGaps = episode.gaps.map((g, i) => ({ g, i })).filter(({ g }) => g.beat === beat);
            if (!scenes.length && !beatGaps.length) return null;
            return <div key={beat} className="rc-beat"><div className="rc-beat-name">{beat}</div><div className="rc-beat-body">
              {scenes.map((scene, si) => <div key={si} className="rc-scene"><span className="rc-refs">{scene.cards.map((id) => <span key={id} className="rc-ref" title={titleOf(id)}>{refOf(id)}</span>)}</span>{scene.why && <span className="rc-why">{scene.why}</span>}</div>)}
              {beatGaps.map(({ g, i }) => <label key={i} className="rc-gap"><input type="checkbox" checked={gaps.has(`${ei}:${i}`)} onChange={() => setGaps(toggleIn(gaps, `${ei}:${i}`))}/><span><b>GAP</b> {g.note}</span></label>)}
            </div></div>;
          })}
          {episode.outOfOrder > 0 && <p className="rc-muted">{episode.outOfOrder} {episode.outOfOrder === 1 ? "scene plays" : "scenes play"} before an earlier scene of the same character.</p>}
          {episode.contradictions.map((item, i) => <div key={i} className="rc-item rc-contradiction">
            <div><b>{item.cards.map(refOf).join(", ")}</b> — {item.problem}</div>
            {item.fix ? <><div className="rc-fix"><span className="rc-muted">Suggested fix to {refOf(item.fix.card)}:</span><p>{item.fix.text}</p></div>
              <button className={fixes.has(`${ei}:${i}`) ? "primary" : "secondary"} aria-pressed={fixes.has(`${ei}:${i}`)} onClick={() => setFixes(toggleIn(fixes, `${ei}:${i}`))}>{fixes.has(`${ei}:${i}`) ? "✓ Fix will be applied" : "Apply this fix"}</button></>
              : <p className="rc-muted">No fix suggested: worth a look yourself.</p>}
          </div>)}
        </details>;
      })}</div>
      {plan.unused.length > 0 && <section className="rc-section">
        <h3>Not in this cut: {plan.unused.length} cards <span className="rc-muted">they stay in Unassigned, ready to use</span> <button className="link" onClick={() => setShowUnused(!showUnused)}>{showUnused ? "Hide" : "Show"}</button></h3>
        {showUnused && <div className="rc-refs">{plan.unused.map((id) => <span key={id} className="rc-ref" title={titleOf(id)}>{refOf(id)}</span>)}</div>}
      </section>}
    </Modal>;
  }

  // ── Read and edit the season outline ──
  if (outline) {
    const empty = outline.episodes.reduce((n, e) => n + e.beats.filter((b) => !b.text.trim()).length, 0);
    return <Modal title="Season outline" eyebrow="Story Wall · Assemble rough cut · step 1 of 2" onClose={busy ? () => undefined : onClose} width={900} className="rough-cut"
      footer={<><button className="secondary" disabled={busy} onClick={() => setOutline(null)}>Back</button><span className="rc-spacer"/>
        <button className="secondary" disabled={busy} onClick={() => void planSeason()}>Plan again</button>
        <button className="primary" disabled={busy} onClick={() => void build()}><Sparkles size={15}/> {busy ? progress || "Working…" : "Build the rough cut from this outline"}</button></>}>
      <p className="rc-lead">This is the season, planned from your story document to a {runtime}-minute structure. <b>Read it and change anything that's wrong</b>: every card is sorted and every {kind} is built from it. An empty beat means the story has nothing there yet; it becomes a GAP note.{empty ? ` (${empty} empty ${empty === 1 ? "beat" : "beats"})` : ""}</p>
      {error && <p className="rc-error" role="alert">{error}</p>}
      <div className="rc-season">{outline.episodes.map((episode, ei) => <details key={ei} className="rc-ep" open={ei < 2}>
        <summary><b>{kindName} {ei + 1}</b> {episode.title && <span>· {episode.title}</span>}</summary>
        <div className="rc-outline">
          <label>Title<input value={episode.title} onChange={(e) => { const v = e.target.value; editOutline(ei, (x) => ({ ...x, title: v })); }}/></label>
          <label>Summary<textarea rows={2} value={episode.summary} onChange={(e) => { const v = e.target.value; editOutline(ei, (x) => ({ ...x, summary: v })); }}/></label>
          {episode.beats.map((beat, bi) => <label key={beat.beat} className={beat.text.trim() ? "" : "rc-empty"}>{beat.beat}<textarea rows={2} value={beat.text} placeholder="Nothing yet: this becomes a gap"
            onChange={(e) => { const v = e.target.value; editOutline(ei, (x) => ({ ...x, beats: x.beats.map((b, j) => j === bi ? { ...b, text: v } : b) })); }}/></label>)}
        </div>
      </details>)}</div>
    </Modal>;
  }

  // ── Setup ──
  return <Modal title="Assemble rough cut" eyebrow="Story Wall · AI" onClose={busy ? () => undefined : onClose} width={660} className="rough-cut"
    footer={<><button className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
      {aiSettings ? <button className="primary" disabled={busy || !cards.length || episodes < 1} onClick={() => void planSeason()}><Sparkles size={15}/> {busy ? progress || "Working…" : "Plan the season"}</button>
        : <button className="primary" onClick={onAiSettings}>Set up AI…</button>}</>}>
    <p className="rc-lead">Story first: the AI reads your story document and plans the season to a proper {kind} structure, and <b>you check that outline</b>. Then it sorts every card into its {kind}, merges cards that tell the same moment, leaves out what this cut doesn't need, and marks every missing beat as a gap. You review everything before anything changes. It never writes scenes.</p>
    {!document && <p className="rc-size rc-large">Attach your story document below for the best result: the outline follows it.</p>}
    <div className="rc-grid">
      <Field label={`Number of ${kind}s`}><input type="number" min={1} max={40} value={episodes} onChange={(event) => setEpisodes(Math.max(1, Math.min(40, Number(event.target.value) || 1)))}/></Field>
      <Field label={`${kindName} length`}><select value={runtime} onChange={(event) => { const r = Number(event.target.value) as Runtime; setRuntime(r); setTarget(Math.round((SCENE_RANGE[r][0] + SCENE_RANGE[r][1]) / 2)); }}>
        <option value={30}>30 minutes ({SCENE_RANGE[30].join("-")} scenes)</option><option value={60}>60 minutes ({SCENE_RANGE[60].join("-")} scenes)</option></select></Field>
    </div>
    <div className="rc-target">
      <label className="sw-switch"><input type="checkbox" role="switch" checked={useTarget} onChange={() => setUseTarget(!useTarget)}/><span aria-hidden="true"/>Exact scenes per {kind}</label>
      {useTarget ? <input type="number" aria-label={`Scenes per ${kind}`} min={5} max={80} value={target} onChange={(event) => setTarget(Math.max(5, Math.min(80, Number(event.target.value) || 5)))}/> : <small className="rc-muted">Off: {SCENE_RANGE[runtime].join("-")}, as the length suggests.</small>}
    </div>
    <div className="rc-flash"><label className="sw-switch"><input type="checkbox" role="switch" checked={flashbacks} onChange={() => setFlashbacks(!flashbacks)}/><span aria-hidden="true"/>Allow flashbacks</label><small className="rc-muted">Off: every character's cards stay in their story order.</small></div>
    <div className="rc-doc">
      {document ? <span className="rc-docname">📄 {document.name} <span className="rc-muted">{document.text.length.toLocaleString()} characters</span> <button className="icon-button" aria-label="Remove story document" onClick={() => setDocument(null)}><X size={13}/></button></span>
        : <button className="secondary" onClick={() => file.current?.click()}><FileUp size={15}/> Attach your story document…</button>}
      <span className="rc-muted">Treatment, synopsis or story bible (Word, PDF or text). Read in full.</span>
      {docError && <p className="rc-error">{docError}</p>}
      <input ref={file} type="file" hidden accept=".docx,.pdf,.txt,.md,.markdown,text/plain,text/markdown,application/pdf" onChange={(event) => void attach(event.target.files?.[0])}/>
    </div>
    <fieldset className="rc-fieldset"><legend>Characters</legend>
      {withCards.length ? withCards.map((c) => <label key={c.id} className="rc-check"><input type="checkbox" checked={chosen.includes(c.id)} onChange={() => setChosen(chosen.includes(c.id) ? chosen.filter((id) => id !== c.id) : [...chosen, c.id])}/>
        {c.name} <span className="rc-muted">{roughCutCards(wall, [c.id]).length}</span></label>) : <p className="rc-muted">No character has cards yet. Add or import each character's story first.</p>}
    </fieldset>
    <fieldset className="rc-fieldset"><legend>Also use from your other stages</legend>
      {SOURCES.map((s) => { const has = hasMaterial(data, s); return <label key={s} className="rc-check" title={has ? "" : "Nothing written there yet"}><input type="checkbox" disabled={!has} checked={sources.includes(s)} onChange={() => setSources(sources.includes(s) ? sources.filter((v) => v !== s) : [...sources, s])}/>{SOURCE_LABELS[s]}{!has && <span className="rc-muted"> (empty)</span>}</label>; })}
    </fieldset>
    <Field label="Name of the new arrangement"><input value={name} onChange={(event) => setName(event.target.value)}/></Field>
    <p className="rc-size">Plans the season in 1 request, then sorts {cards.length} cards and builds {episodes} {kind}s: about {size.requests} requests and {size.tokens.toLocaleString()} tokens in all, sent to {aiSettings ? provider : "your AI provider"}. Your key stays on this device.</p>
    {error && <p className="rc-error" role="alert">{error}</p>}
  </Modal>;
}

/**
 * Re-assemble one episode (AI): its cards rebuilt to its outline beats (or the structure's beats), with contradictions,
 * gaps and a fresh title checked. Only this episode changes, and only after the writer applies it; one Undo takes it back.
 */
export function EpisodeAiDialog({ wall, containerId, data, aiSettings, onAiSettings, onClose, onApply }: {
  wall: StoryWall; containerId: string; data?: Partial<ProjectData>; aiSettings: AiSettings | null; onAiSettings?(): void; onClose(): void;
  onApply(next: StoryWall, notice: string): void;
}) {
  const container = containersFor(wall).find((c) => c.id === containerId);
  const scenes = cardsIn(wall, containerId).filter((c) => !isNote(c));
  const [runtime, setRuntime] = useState<Runtime>(runtimeOf(wall.runtimeTarget));
  const [flashbacks, setFlashbacks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<EpisodeBuild | null>(null);
  const [merge, setMerge] = useState(true);
  const [fixes, setFixes] = useState<Set<number>>(new Set());
  const [gaps, setGaps] = useState<Set<number>>(new Set());
  const [retitle, setRetitle] = useState(true);
  const [moveUnused, setMoveUnused] = useState(false);
  const sources = SOURCES.filter((s) => hasMaterial(data, s));
  const material = useMemo(() => storyMaterial(data ?? {}, sources, wall.characters.map((c) => c.name)), [data]);
  const kindName = containerKindName(wall);
  const options: RoughCutOptions = { episodes: 1, runtime, scenesPerEpisode: null, allowFlashbacks: flashbacks, characterIds: wall.characters.map((c) => c.id), sources };
  const { outline, index } = episodeOutline(wall, containerId, runtime);
  const ids = scenes.map((c) => c.id);
  const request = buildRequest(wall, options, outline, index, ids, material);
  const tokens = estimateTokens(buildSystem(options) + request) + 2500;
  const refOf = (id: string) => wall.cards.find((c) => c.id === id)?.ref ?? "?";
  const oldGaps = cardsIn(wall, containerId).filter((c) => isNote(c) && /^\s*GAP:/iu.test(c.description)).length;
  if (!container) return null;

  const run = async () => {
    if (!aiSettings) return;
    setBusy(true); setError("");
    try {
      const built = fillBeatGaps(parseBuild(await twice(() => askAi(aiSettings, request, fetch, { system: buildSystem(options), maxTokens: 12000 })), wall, ids, options), outline.episodes[index]);
      setResult(built); setFixes(new Set()); setGaps(new Set(built.gaps.map((_, i) => i))); setRetitle(Boolean(built.title));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); }
  };

  if (result) {
    const toggle = (set: Set<number>, i: number) => { const next = new Set(set); if (next.has(i)) next.delete(i); else next.add(i); return next; };
    return <Modal title={`Re-assembled: ${containerLabel(container)}`} eyebrow="Story Wall · AI" onClose={onClose} width={760} className="rough-cut"
      footer={<><button className="secondary" onClick={() => setResult(null)}>Back</button><span className="rc-spacer"/><button className="secondary" onClick={onClose}>Cancel</button>
        <button className="primary" onClick={() => onApply(applyEpisodeBuild(wall, containerId, result, runtime, { merge, fixes, gaps, retitle, moveUnused }), `${container.name} re-assembled. Only this ${kindName.toLowerCase()} changed; Undo takes it back.`)}>Apply to {container.name}</button></>}>
      <p className="rc-lead">Nothing has changed yet. Only {container.name} changes when you apply. Sticky notes keep their place{oldGaps ? `, and its ${oldGaps} old GAP ${oldGaps === 1 ? "note is" : "notes are"} replaced by the ticked ones below` : ""}.</p>
      {(result.title || result.summary) && <label className="rc-item"><input type="checkbox" checked={retitle} onChange={() => setRetitle(!retitle)}/><span>Use the new title and summary: <b>{result.title}</b>{result.summary ? ` — ${result.summary}` : ""}</span></label>}
      {result.scenes.some((s) => s.cards.length > 1) && <label className="rc-item"><input type="checkbox" checked={merge} onChange={() => setMerge(!merge)}/><span>Merge cards that tell the same moment into one scene (originals kept).</span></label>}
      <div className="rc-ep">{BEATS[runtime].map((beat) => {
        const list = result.scenes.filter((s) => s.beat === beat);
        const beatGaps = result.gaps.map((g, i) => ({ g, i })).filter(({ g }) => g.beat === beat);
        if (!list.length && !beatGaps.length) return null;
        return <div key={beat} className="rc-beat"><div className="rc-beat-name">{beat}</div><div className="rc-beat-body">
          {list.map((scene, si) => <div key={si} className="rc-scene"><span className="rc-refs">{scene.cards.map((id) => <span key={id} className="rc-ref">{refOf(id)}</span>)}</span>{scene.why && <span className="rc-why">{scene.why}</span>}</div>)}
          {beatGaps.map(({ g, i }) => <label key={i} className="rc-gap"><input type="checkbox" checked={gaps.has(i)} onChange={() => setGaps(toggle(gaps, i))}/><span><b>GAP</b> {g.note}</span></label>)}
        </div></div>;
      })}</div>
      {result.unused.length > 0 && <label className="rc-item"><input type="checkbox" checked={moveUnused} onChange={() => setMoveUnused(!moveUnused)}/><span>Move the {result.unused.length} cards the AI would leave out to Unassigned: {result.unused.map(refOf).join(", ")}. Off: they stay at the end of the {kindName.toLowerCase()}.</span></label>}
      {result.contradictions.map((item, i) => <div key={i} className="rc-item rc-contradiction">
        <div><b>{item.cards.map(refOf).join(", ")}</b> — {item.problem}</div>
        {item.fix ? <><div className="rc-fix"><span className="rc-muted">Suggested fix to {refOf(item.fix.card)}:</span><p>{item.fix.text}</p></div>
          <button className={fixes.has(i) ? "primary" : "secondary"} aria-pressed={fixes.has(i)} onClick={() => setFixes(toggle(fixes, i))}>{fixes.has(i) ? "✓ Fix will be applied" : "Apply this fix"}</button></>
          : <p className="rc-muted">No fix suggested: worth a look yourself.</p>}
      </div>)}
    </Modal>;
  }

  return <Modal title={`Re-assemble ${containerLabel(container)}`} eyebrow="Story Wall · AI" onClose={busy ? () => undefined : onClose} width={560} className="rough-cut"
    footer={<><button className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
      {aiSettings ? <button className="primary" disabled={busy || scenes.length < 2} onClick={() => void run()}><Sparkles size={15}/> {busy ? "Reading the episode…" : `Re-assemble ${container.name}`}</button>
        : <button className="primary" onClick={onAiSettings}>Set up AI…</button>}</>}>
    <p className="rc-lead">The AI rebuilds just this {kindName.toLowerCase()} {container.beats?.length ? "to its outline beats" : "to a proper episode structure"}: its {scenes.length} cards in beat order, cards that tell the same moment merged, gaps marked where a beat is missing, contradictions checked. The rest of the wall stays as it is, and you review before anything changes.</p>
    <Field label={`${kindName} length`}><select value={runtime} onChange={(event) => setRuntime(Number(event.target.value) as Runtime)}><option value={30}>30 minutes</option><option value={60}>60 minutes</option></select></Field>
    <div className="rc-flash"><label className="sw-switch"><input type="checkbox" role="switch" checked={flashbacks} onChange={() => setFlashbacks(!flashbacks)}/><span aria-hidden="true"/>Allow flashbacks</label><small className="rc-muted">Off: every character's cards stay in their story order.</small></div>
    <p className="rc-size">Sends this {kindName.toLowerCase()}'s {scenes.length} cards{sources.length ? `, your ${sources.map((s) => SOURCE_LABELS[s]).join(", ")}` : ""} and the neighbouring {kindName.toLowerCase()}s' summaries to {aiSettings ? PROVIDER_NAMES[aiSettings.provider ?? "anthropic"] : "your AI provider"}: about {tokens.toLocaleString()} tokens. Your key stays on this device.</p>
    {error && <p className="rc-error" role="alert">{error}</p>}
  </Modal>;
}
