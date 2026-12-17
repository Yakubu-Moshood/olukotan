import { useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, FileUp, HelpCircle, Lightbulb, Sparkles, UserPlus, X } from "lucide-react";
import { askAi, type AiSettings } from "../lib/ai-breakdown";
import { docxPlainText } from "../lib/docx-import";
import { appendToDump, emptyIdea, gapsPrompt, gapsRequest, IDEA_EXTRAS, IDEA_QUESTIONS, parseQuestions, spotNames, wordCount, type IdeaExtra } from "../lib/story-idea";
import type { StoryIdea } from "../types";
import { RichTextArea } from "./RichTextArea";

type Tab = "dump" | "synopsis";

/**
 * Story Idea: the first stage. The writer gets the idea down in prose, however messy, then moves on to Profolio.
 * Olukotan asks questions and spots names; it never writes the idea.
 */
export function StoryIdeaView({ idea: saved, castNames, readOnly, aiSettings, onAiSettings, onChange, onBuildCharacters, onNotice }: {
  idea?: StoryIdea; castNames: string[]; readOnly?: boolean; aiSettings?: AiSettings | null; onAiSettings?(): void;
  onChange(value: StoryIdea): void; onBuildCharacters(names: string[]): void; onNotice(text: string): void;
}) {
  const idea = saved ?? emptyIdea();
  const [tab, setTab] = useState<Tab>(() => idea.synopsis.trim() && !idea.dump.trim() ? "synopsis" : "dump");
  const [showQuestions, setShowQuestions] = useState(() => { try { const saved = localStorage.getItem("olukotan-idea-questions"); return saved ? saved !== "hidden" : window.innerWidth >= 900; } catch { return true; } });
  const [gaps, setGaps] = useState<string[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [unticked, setUnticked] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const editable = !readOnly;
  const set = (patch: Partial<StoryIdea>) => onChange({ ...idea, ...patch, updatedAt: new Date().toISOString() });
  const names = useMemo(() => spotNames(`${idea.dump}\n${idea.synopsis}\n${idea.logline}`, castNames), [idea.dump, idea.synopsis, idea.logline, castNames]);
  const picked = names.map((item) => item.name).filter((name) => !unticked.includes(name));
  const filledExtras = IDEA_EXTRAS.filter((item) => idea[item.key].trim()).length;
  const toggleQuestions = () => { const next = !showQuestions; setShowQuestions(next); try { localStorage.setItem("olukotan-idea-questions", next ? "shown" : "hidden"); } catch { /* this session only */ } };

  const openFile = async (file?: File) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    try {
      const text = /\.docx$/iu.test(file.name) ? await docxPlainText(new Uint8Array(await file.arrayBuffer()))
        : /\.pdf$/iu.test(file.name) ? await (await import("../lib/pdf-text")).pdfPlainText(new Uint8Array(await file.arrayBuffer()))
        : /\.(doc|pages|odt|rtf)$/iu.test(file.name) ? (() => { throw new Error("Save it as a Word .docx (or plain text) first, then open that."); })()
        : await file.text();
      if (!text.trim()) { onNotice(`${file.name} has no text in it.`); return; }
      const key = tab === "synopsis" ? "synopsis" : "dump";
      set({ [key]: appendToDump(idea[key], text, file.name) });
      onNotice(idea[key].trim() ? `${file.name} added under what you'd written.` : `${file.name} brought in.`);
    } catch (error) { onNotice(`Couldn't open ${file.name}: ${error instanceof Error ? error.message : String(error)}`); }
  };

  const askGaps = async () => {
    if (!aiSettings) { onAiSettings?.(); return; }
    setAsking(true);
    try { setGaps(parseQuestions(await askAi(aiSettings, gapsRequest(idea), fetch, { system: gapsPrompt(), maxTokens: 700 }))); }
    catch (error) { onNotice(`The AI couldn't look at it just now: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setAsking(false); }
  };
  const hasText = Boolean(idea.dump.trim() || idea.synopsis.trim());

  return <div className="story-idea">
    <header className="si-top">
      <div className="pf-brand"><Lightbulb size={20}/><div><h2>Story Idea</h2><em>Get it down, however messy</em></div></div>
      <div className="si-tabs" role="tablist" aria-label="Story Idea pages">
        <button role="tab" aria-selected={tab === "dump"} className={tab === "dump" ? "on" : ""} onClick={() => setTab("dump")}>Idea dump</button>
        <button role="tab" aria-selected={tab === "synopsis"} className={tab === "synopsis" ? "on" : ""} onClick={() => setTab("synopsis")}>Synopsis</button>
      </div>
      <span className="pf-spacer"/>
      {editable && <button className="secondary" onClick={() => fileInput.current?.click()} title="Bring in an idea you've already written (Word, PDF or text)"><FileUp size={15}/> Open a file…</button>}
      <button className={`secondary ${showQuestions ? "on" : ""}`} onClick={toggleQuestions} aria-pressed={showQuestions}><HelpCircle size={15}/> Questions</button>
      <input ref={fileInput} type="file" accept=".docx,.pdf,.txt,.md,.markdown,text/plain,text/markdown,application/pdf" hidden onChange={(event) => void openFile(event.target.files?.[0])}/>
    </header>
    <div className={`si-body ${showQuestions ? "with-questions" : ""}`}>
      <section className="si-page">
        {tab === "dump" ? <>
          <p className="si-hint">Anything goes: half-thoughts, a scene you can see, a line of dialogue, who's in it. Nobody else sees this page unless you share the project.</p>
          <RichTextArea key="dump" label="Idea dump" rows={18} value={idea.dump} disabled={!editable} placeholder="Start anywhere…" onChange={(dump) => set({ dump })}/>
          <p className="si-count">{wordCount(idea.dump)} words</p>
        </> : <div className={`si-synopsis ${idea.dump.trim() ? "with-reference" : ""}`}>
          <div>
            <p className="si-hint">The tidier telling, in your own words, when you're ready. Beginning, middle and end; it doesn't have to be final.</p>
            <RichTextArea key="synopsis" label="Synopsis" rows={18} value={idea.synopsis} disabled={!editable} placeholder="Write the synopsis…" onChange={(synopsis) => set({ synopsis })}/>
            <p className="si-count">{wordCount(idea.synopsis)} words</p>
          </div>
          {idea.dump.trim() && <aside className="si-reference" aria-label="Your idea dump, for reference"><h4>Your idea dump</h4><div>{idea.dump.split("\n").map((line, index) => <p key={index}>{line.replace(/\*\*|__|\*/gu, "") || "\u00a0"}</p>)}</div></aside>}
        </div>}

        <details className="pf-section si-extras">
          <summary><b>Title, logline and more</b><span>{filledExtras ? `${filledExtras} of ${IDEA_EXTRAS.length} filled` : "Optional: open when you want them"}</span><ChevronDown size={16}/></summary>
          <div className="pf-fields">{IDEA_EXTRAS.map((item) => <div key={item.key} className={`pf-field ${item.long ? "long" : ""}`}>
            <div className="pf-label"><label htmlFor={`si-${item.key}`}>{item.label}</label></div>
            {item.long ? <textarea id={`si-${item.key}`} rows={2} value={idea[item.key]} placeholder={item.placeholder} disabled={!editable} onChange={(event) => set({ [item.key as IdeaExtra]: event.target.value })}/>
              : <input id={`si-${item.key}`} value={idea[item.key]} placeholder={item.placeholder} disabled={!editable} onChange={(event) => set({ [item.key as IdeaExtra]: event.target.value })}/>}
          </div>)}</div>
        </details>

        <section className="si-next" aria-label="Next: build your characters">
          <div className="si-next-head"><UserPlus size={18}/><div><b>Next: build your characters</b><small>{names.length ? "These look like people in your idea. Untick anyone who isn't a character." : castNames.length ? "Your characters are waiting in Profolio." : "Name your characters in the idea and they'll show up here, or add them in Profolio."}</small></div></div>
          {names.length > 0 && <div className="si-names">{names.map((item) => { const on = picked.includes(item.name); return <label key={item.name} className={on ? "on" : ""}>
            <input type="checkbox" checked={on} disabled={!editable} onChange={() => setUnticked(on ? [...unticked, item.name] : unticked.filter((name) => name !== item.name))}/>{item.name}<small>×{item.count}</small></label>; })}</div>}
          <button className="primary" onClick={() => onBuildCharacters(editable ? picked : [])}>
            {editable && picked.length ? `Add ${picked.length} to Profolio and continue` : "Go to Profolio"} <ArrowRight size={15}/></button>
        </section>
      </section>

      {showQuestions && <aside className="si-questions" aria-label="Questions to get you going">
        <div className="si-q-head"><b>Questions to get you going</b><button className="icon-button" aria-label="Hide questions" onClick={toggleQuestions}><X size={14}/></button></div>
        <p className="si-hint">Answer any of these in your own words, on the page, if they help. Skip the rest.</p>
        {IDEA_QUESTIONS.map((group) => <div key={group.heading} className="si-q-group"><h5>{group.heading}</h5><ul>{group.questions.map((question) => <li key={question}>{question}</li>)}</ul></div>)}
        <div className="si-gaps">
          <h5>What's missing?</h5>
          <p className="si-hint">{aiSettings ? "The AI reads your idea and asks about the gaps. It won't write anything for you." : "Add an AI key to have it read your idea and ask about the gaps. It won't write anything for you."}</p>
          <button className="secondary" disabled={asking || (Boolean(aiSettings) && !hasText)} onClick={() => void askGaps()}><Sparkles size={14}/> {asking ? "Reading…" : aiSettings ? "What's missing?" : "Add an AI key…"}</button>
          {gaps && <ul className="si-gap-list">{gaps.map((question) => <li key={question}>{question}</li>)}</ul>}
        </div>
      </aside>}
    </div>
  </div>;
}
