import { useMemo, useState } from "react";
import type { BreakdownItem } from "../../types";
import { BREAKDOWN_CATEGORIES, type BreakdownCategoryId } from "../../lib/breakdown";
import { Field, Modal } from "./Modal";

/** Production → Breakdown → Tag Selection: file the highlighted words under a breakdown category. */
export function TagDialog({ text, items, initialCategory = "props", onTag, onClose }: {
  text: string; items: BreakdownItem[]; initialCategory?: BreakdownCategoryId;
  onTag(category: BreakdownCategoryId, name: string): void; onClose(): void;
}) {
  const [category, setCategory] = useState<BreakdownCategoryId>(initialCategory);
  const [name, setName] = useState(text.replace(/\s+/gu, " ").trim());
  const existing = useMemo(() => items.filter((item) => item.category === category), [items, category]);
  const submit = () => { if (name.trim()) onTag(category, name.trim()); };
  return <Modal title="Tag for Breakdown" eyebrow="Production" onClose={onClose} width={520}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!name.trim()} onClick={submit}>Tag</button></>}>
    <p className="hint">Tagging “{text.length > 60 ? `${text.slice(0, 60)}…` : text}”. Everything tagged appears on that scene's breakdown sheet.</p>
    <div className="bd-category-grid" role="radiogroup" aria-label="Category">
      {BREAKDOWN_CATEGORIES.map((option) => <button key={option.id} type="button" role="radio" aria-checked={category === option.id}
        className={`bd-category ${category === option.id ? "active" : ""}`} style={{ ["--tag" as string]: option.colour }} onClick={() => setCategory(option.id)}>
        <span className="bd-swatch"/>{option.label}</button>)}
    </div>
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <Field label="Item name" hint={existing.length ? "Pick an existing item to count this as the same thing." : "The same name in the same category counts as one item across scenes."}>
        <input autoFocus value={name} list="bd-existing" onChange={(event) => setName(event.target.value)}/>
      </Field>
      <datalist id="bd-existing">{existing.map((item) => <option key={item.id} value={item.name}/>)}</datalist>
    </form>
  </Modal>;
}

/** Production → Breakdown → AI Suggestions Settings: the user's own Anthropic API key, kept on this device only. */
export function AiSettingsDialog({ settings, onSave, onClose }: {
  settings: import("../../lib/ai-breakdown").AiSettings | null; onSave(settings: import("../../lib/ai-breakdown").AiSettings | null): void; onClose(): void;
}) {
  const [apiKey, setApiKey] = useState(settings?.apiKey ?? "");
  const [model, setModel] = useState(settings?.model ?? "claude-sonnet-5-5");
  return <Modal title="AI Suggestions" eyebrow="Production" onClose={onClose} width={560}
    footer={<>{settings && <button className="secondary danger" onClick={() => onSave(null)}>Remove key</button>}<span style={{ flex: 1 }}/>
      <button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!apiKey.trim()} onClick={() => onSave({ apiKey: apiKey.trim(), model: model.trim() })}>Save</button></>}>
    <p className="hint">Breakdown sheets can suggest tags using Claude with your own Anthropic API key. When you press <b>Suggest tags</b>, that one scene's text is sent to Anthropic; nothing is sent otherwise, and nothing is tagged until you tick it.</p>
    <form onSubmit={(event) => { event.preventDefault(); if (apiKey.trim()) onSave({ apiKey: apiKey.trim(), model: model.trim() }); }}>
      <Field label="Anthropic API key" hint="Kept on this device only. It is never saved in the project, Google Drive, backups or exports. Add it separately on each device.">
        <input type="password" autoComplete="off" spellCheck={false} value={apiKey} placeholder="sk-ant-…" onChange={(event) => setApiKey(event.target.value)}/>
      </Field>
      <Field label="Model" hint="claude-sonnet-5-5 is a good balance of quality and cost; claude-haiku-5-5 is cheaper and faster.">
        <input list="ai-models" value={model} onChange={(event) => setModel(event.target.value)}/>
      </Field>
      <datalist id="ai-models"><option value="claude-sonnet-5-5"/><option value="claude-haiku-5-5"/><option value="claude-opus-5-5"/></datalist>
    </form>
  </Modal>;
}
