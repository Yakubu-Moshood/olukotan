import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, ClipboardCheck, FileDown, Sparkles, TriangleAlert, X } from "lucide-react";
import { askAi, type AiSettings } from "../lib/ai-breakdown";
import { printNode } from "../lib/print-node";
import {
  AREAS, coveragePrompt, coverageRequest, emptyReview, estimateTokens, FORMATS, GRADES, gridChange, guessFormat, newReportId, parseCoverage, scriptForReader,
  scriptNumbers, writerIntent, type ReviewFormat,
} from "../lib/review";
import type { SceneRow } from "../lib/scene-index";
import type { CoverageArea, CoverageGrade, CoverageIssue, CoverageReport, ProjectData, ScriptReview } from "../types";

/**
 * Review: see your script as a reader does. Script numbers (instant, no AI) and an optional AI reader's coverage on the
 * writer's own key, short enough to read in two minutes. The reader identifies problems and asks; it never rewrites.
 */
export function ReviewView({ data, rows, elements, pages, readOnly, aiSettings, onAiSettings, onChange, onJump, onNotice }: {
  data: ProjectData; rows: SceneRow[]; elements: { type: string; text: string }[]; pages: number; readOnly?: boolean;
  aiSettings?: AiSettings | null; onAiSettings?(): void; onChange(value: ScriptReview): void; onJump(elementIndex: number): void; onNotice(text: string): void;
}) {
  const review = data.review ?? emptyReview();
  const [format, setFormat] = useState<ReviewFormat>(() => guessFormat(data, pages));
  const [shownId, setShownId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [focus, setFocus] = useState("");
  const [selfGrid, setSelfGrid] = useState<Partial<Record<CoverageArea, CoverageGrade>>>({});
  const [outlineOpen, setOutlineOpen] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const editable = !readOnly;
  const numbers = useMemo(() => scriptNumbers(rows, pages, format), [rows, pages, format]);
  const reports = review.reports;
  const report = reports.find((item) => item.id === shownId) ?? reports.at(-1);
  const previous = report ? reports[reports.indexOf(report) - 1] : undefined;
  const live = rows.filter((row) => !row.omitted);
  const script = useMemo(() => scriptForReader(rows, elements), [rows, elements]);
  const intent = useMemo(() => writerIntent(data), [data]);
  const tokens = estimateTokens(script + intent) + 1500;
  const jump = (scene: number) => { const row = live.find((item) => item.ordinal === scene); if (row) onJump(row.elementIndex); };
  const save = (next: ScriptReview) => onChange(next);
  const draft = data.drafts?.find((item) => item.id === data.currentDraftId);

  const read = async () => {
    if (!aiSettings) { onAiSettings?.(); return; }
    if (!live.length) { onNotice("There are no scenes to read yet. Write or import your script first."); return; }
    setReading(true);
    try {
      const reply = await askAi(aiSettings, coverageRequest(script, intent, focus), fetch, { system: coveragePrompt(format, review.showVerdict), maxTokens: 4000 });
      const parsed = parseCoverage(reply, live.length);
      const made: CoverageReport = {
        id: newReportId(), createdAt: new Date().toISOString(), provider: aiSettings.provider === "openai" ? "OpenAI" : "Anthropic", format, focus: focus.trim(),
        draftId: draft?.id, draftName: draft?.name, pages, scenes: live.length, writerLogline: data.idea?.logline.trim() ?? "",
        ...parsed, ...(Object.keys(selfGrid).length ? { selfGrid } : {}),
      };
      save({ ...review, reports: [...reports, made] }); setShownId(made.id); setStarting(false); setSelfGrid({}); setFocus("");
    } catch (error) { onNotice(`The reader couldn't finish: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setReading(false); }
  };
  const setIssue = (issue: CoverageIssue, status: CoverageIssue["status"]) => {
    if (!report) return;
    save({ ...review, reports: reports.map((item) => item.id === report.id ? { ...item, issues: item.issues.map((entry) => entry.id === issue.id ? { ...entry, status: entry.status === status ? undefined : status } : entry) } : item) });
  };
  const showStart = !report || starting;

  return <div className="review">
    <header className="si-top">
      <div className="pf-brand"><ClipboardCheck size={20}/><div><h2>Review</h2><em>See your script as a reader does</em></div></div>
      <label className="rv-format">Format<select value={format} onChange={(event) => setFormat(event.target.value as ReviewFormat)}>{FORMATS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <span className="pf-spacer"/>
      <label className="sw-switch" title="Recommend / Consider / Pass, as in industry coverage"><input type="checkbox" role="switch" checked={review.showVerdict} disabled={!editable} onChange={() => save({ ...review, showVerdict: !review.showVerdict })}/><span aria-hidden="true"/>Verdict</label>
      {report && !showStart && <button className="secondary" onClick={() => { if (printRef.current) printNode(printRef.current, "A4"); }}><FileDown size={15}/> Save report as PDF</button>}
    </header>
    <div className="rv-body"><div className="rv-main">
      <section className="rv-card" aria-label="Script numbers">
        <div className="rv-card-head"><h3>Script numbers</h3><small>Instant facts from your script. No AI.</small></div>
        <div className="rv-stats">
          <span className={`rv-stat ${numbers.lengthOk ? "ok" : "warn"}`}><b>{pages}</b> pages</span>
          <span className="rv-stat"><b>{numbers.scenes}</b> scenes</span>
          {numbers.carriers.slice(0, 4).map((carrier) => <span key={carrier.name} className="rv-stat rv-carrier" title={`${carrier.name} is in ${carrier.scenes} of ${numbers.scenes} scenes`}><b>{carrier.share}%</b> {carrier.name}<i style={{ width: `${carrier.share}%` }}/></span>)}
        </div>
        {numbers.flags.length > 0 ? <ul className="rv-flags">{numbers.flags.map((flag) => <li key={flag.text}><TriangleAlert size={13}/>{flag.scene ? <button className="link-button" onClick={() => jump(flag.scene!)}>{flag.text}</button> : flag.text}</li>)}</ul>
          : live.length > 0 && <p className="rv-good"><Check size={14}/> Nothing unusual in the numbers.</p>}
        <details className="rv-outline" open={outlineOpen} onToggle={(event) => setOutlineOpen((event.target as HTMLDetailsElement).open)}>
          <summary><b>Reverse outline</b><span>{live.length} scenes, one line each: tap to go to the scene</span><ChevronDown size={15}/></summary>
          {outlineOpen && <table><thead><tr><th>#</th><th>Page</th><th>Scene</th><th>Length</th><th>Who's in it</th></tr></thead>
            <tbody>{live.map((row) => <tr key={row.sceneId} onClick={() => onJump(row.elementIndex)}><td>{row.ordinal}</td><td>{row.page}</td><td>{row.heading}{row.summary && <small>{row.summary}</small>}</td><td>{row.length}</td><td>{row.characters.join(", ")}</td></tr>)}</tbody></table>}
        </details>
      </section>

      <section className="rv-card" aria-label="Reader's coverage">
        <div className="rv-card-head"><h3>Reader's coverage</h3>
          {reports.length > 0 && <select aria-label="Report" value={report?.id ?? ""} onChange={(event) => { setShownId(event.target.value); setStarting(false); }}>
            {[...reports].reverse().map((item) => <option key={item.id} value={item.id}>{new Date(item.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}{item.draftName ? ` · ${item.draftName}` : ""} · {item.pages} pp</option>)}</select>}
          <span className="pf-spacer"/>
          {report && !showStart && editable && <button className="secondary" onClick={() => setStarting(true)}><Sparkles size={14}/> Read again</button>}
        </div>

        {showStart ? <div className="rv-start">
          <div className="rv-self">
            <b>Rate yourself first <small>(optional)</small></b>
            <p className="hint">A few taps, before you see the reader's grades. The gaps between the two show where you may be too close to the script.</p>
            <div className="rv-self-grid">{AREAS.map((area) => <div key={area}><span>{area}</span><div>{GRADES.map((grade) => <button key={grade} className={selfGrid[area] === grade ? "on" : ""} aria-pressed={selfGrid[area] === grade}
              onClick={() => setSelfGrid({ ...selfGrid, [area]: selfGrid[area] === grade ? undefined : grade })}>{grade}</button>)}</div></div>)}</div>
          </div>
          <label className="rv-focus">Anything you want the reader to focus on? <small>(optional)</small><input value={focus} placeholder="e.g. Is the middle too slow? Does the ending land?" onChange={(event) => setFocus(event.target.value)}/></label>
          <p className="rv-privacy">The reader reads your whole script ({live.length} scenes, about {tokens.toLocaleString()} tokens) using your own {aiSettings ? (aiSettings.provider === "openai" ? "OpenAI" : "Anthropic") : "AI"} key. Your script is sent to that provider for this read; the cost depends on your provider's prices. It also sees what you planned (logline, Structure beats, main characters' goals) to compare with the page. It never rewrites anything.</p>
          <div className="rv-start-actions">
            <button className="primary" disabled={reading || !live.length || !editable} onClick={() => void read()}><Sparkles size={15}/> {reading ? "Reading your script…" : aiSettings ? "Read my script" : "Add an AI key…"}</button>
            {report && <button className="secondary" onClick={() => setStarting(false)}>Back to the last report</button>}
            {reading && <small>This can take a minute or two for a full script.</small>}
          </div>
        </div> : report && <Report report={report} previous={previous} showVerdict={review.showVerdict} editable={editable} onJump={jump} onIssue={setIssue}/>}
      </section>
      <div className="pf-print-source" aria-hidden="true">{report && <div ref={printRef}><ReportPrint report={report} title={data.pitch?.title || data.idea?.workingTitle || ""} showVerdict={review.showVerdict}/></div>}</div>
    </div></div>
  </div>;
}

const gradeClass = (grade?: CoverageGrade) => grade ? `g-${grade.toLowerCase()}` : "";

function Report({ report, previous, showVerdict, editable, onJump, onIssue }: {
  report: CoverageReport; previous?: CoverageReport; showVerdict: boolean; editable: boolean; onJump(scene: number): void; onIssue(issue: CoverageIssue, status: CoverageIssue["status"]): void;
}) {
  const change = gridChange(report, previous);
  const [open, setOpen] = useState<string | null>(report.issues[0]?.id ?? null);
  const scenes = (list: number[]) => list.length > 0 && <span className="rv-scenes">{list.map((scene) => <button key={scene} onClick={() => onJump(scene)} title="Go to this scene">Sc. {scene}</button>)}</span>;
  return <div className="rv-report">
    <div className="rv-headline">
      <div className="rv-loglines">
        <div><small>The reader's logline</small><p>{report.readerLogline || "—"}</p></div>
        <div><small>Your logline</small><p>{report.writerLogline || <i>Not written yet (Story Idea)</i>}</p></div>
      </div>
      <div className="rv-grid">{report.grid.map((item) => <div key={item.area} className={`rv-chip ${gradeClass(item.grade)}`} title={item.why}>
        <span>{item.area}</span><b>{item.grade}{change[item.area] ? change[item.area]! > 0 ? <ArrowUp size={12}/> : <ArrowDown size={12}/> : null}</b>
        {report.selfGrid?.[item.area] && <small className={report.selfGrid[item.area] === item.grade ? "" : "differs"}>You: {report.selfGrid[item.area]}</small>}
        <em>{item.why}</em></div>)}</div>
      {showVerdict && report.verdict && <p className={`rv-verdict v-${report.verdict.toLowerCase()}`}><b>{report.verdict}</b> {report.verdictWhy}</p>}
      <small className="rv-meta">Read {new Date(report.createdAt).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}{report.draftName ? ` · ${report.draftName}` : ""} · {report.pages} pages, {report.scenes} scenes · {report.provider}{previous ? " · arrows compare with the previous read" : ""}</small>
    </div>
    <h4>Top issues</h4>
    <ol className="rv-issues">{report.issues.map((issue) => <li key={issue.id} className={`rv-issue ${issue.status ?? ""}`}>
      <button className="rv-issue-head" aria-expanded={open === issue.id} onClick={() => setOpen(open === issue.id ? null : issue.id)}><b>{issue.title}</b><ChevronDown size={15}/></button>
      {scenes(issue.scenes)}
      {open === issue.id && <div className="rv-issue-body">{issue.cause && <p><small>Likely cause</small>{issue.cause}</p>}{issue.question && <p className="rv-question"><small>Ask yourself</small>{issue.question}</p>}</div>}
      {editable && <div className="rv-status">{(["fixed", "disagree", "later"] as const).map((status) => <button key={status} className={issue.status === status ? "on" : ""} onClick={() => onIssue(issue, status)}>{status === "fixed" ? "Fixed" : status === "disagree" ? "Disagree" : "Later"}</button>)}</div>}
    </li>)}</ol>
    {report.strengths.length > 0 && <><h4>Strengths</h4><ul className="rv-strengths">{report.strengths.map((item) => <li key={item}><Check size={13}/>{item}</li>)}</ul></>}
    {report.threads.length > 0 && <><h4>Loose threads</h4><ul className="rv-threads">{report.threads.map((item) => <li key={item.text}>{item.text} {scenes(item.scenes)}</li>)}</ul></>}
    {report.formatChecks.length > 0 && <><h4>Format checks</h4><ul className="rv-checks">{report.formatChecks.map((item) => <li key={item.check} className={item.ok ? "ok" : "no"}>{item.ok ? <Check size={13}/> : <X size={13}/>}<b>{item.check}</b> {item.note}</li>)}</ul></>}
    <p className="rv-disclaimer">A second opinion, not a verdict on you or your story. The reader can be wrong; you decide what to act on.</p>
  </div>;
}

/** The report as a clean page to save as PDF and share. */
function ReportPrint({ report, title, showVerdict }: { report: CoverageReport; title: string; showVerdict: boolean }) {
  return <article className="pp-doc rv-print">
    <h1>{title || "Script"} · Coverage</h1>
    <p className="pp-doc-sub">{new Date(report.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}{report.draftName ? ` · ${report.draftName}` : ""} · {report.pages} pages, {report.scenes} scenes</p>
    <h2>Logline (as read)</h2><p>{report.readerLogline}</p>
    {report.writerLogline && <><h2>Writer's logline</h2><p>{report.writerLogline}</p></>}
    <h2>Ratings</h2><table className="rv-print-grid"><tbody>{report.grid.map((item) => <tr key={item.area}><th>{item.area}</th><td><b>{item.grade}</b></td><td>{item.why}</td></tr>)}</tbody></table>
    {showVerdict && report.verdict && <p><b>Verdict: {report.verdict}.</b> {report.verdictWhy}</p>}
    <h2>Top issues</h2><ol>{report.issues.map((issue) => <li key={issue.id}><b>{issue.title}</b>{issue.scenes.length ? ` (scenes ${issue.scenes.join(", ")})` : ""}. {issue.cause} <i>{issue.question}</i></li>)}</ol>
    {report.strengths.length > 0 && <><h2>Strengths</h2><ul>{report.strengths.map((item) => <li key={item}>{item}</li>)}</ul></>}
    {report.threads.length > 0 && <><h2>Loose threads</h2><ul>{report.threads.map((item) => <li key={item.text}>{item.text}{item.scenes.length ? ` (scenes ${item.scenes.join(", ")})` : ""}</li>)}</ul></>}
    {report.formatChecks.length > 0 && <><h2>Format checks</h2><ul>{report.formatChecks.map((item) => <li key={item.check}>{item.ok ? "✓" : "✗"} <b>{item.check}</b> {item.note}</li>)}</ul></>}
  </article>;
}
