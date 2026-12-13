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
