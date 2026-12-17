import { DEFAULT_MODELS, maskKey, PROVIDER_NAMES, type AiConfig, type AiProvider } from "../../lib/ai-breakdown";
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

/** AI Settings: the user's own Anthropic and/or OpenAI key, kept on this device only, and which one to use. */
export function AiSettingsDialog({ config, onSave, onClose }: {
  config: AiConfig; onSave(config: AiConfig | null): void; onClose(): void;
}) {
  const [provider, setProvider] = useState<AiProvider>(config.provider);
  const [keys, setKeys] = useState<Record<AiProvider, { apiKey: string; model: string }>>({
    anthropic: { apiKey: config.anthropic?.apiKey ?? "", model: config.anthropic?.model ?? DEFAULT_MODELS.anthropic },
    openai: { apiKey: config.openai?.apiKey ?? "", model: config.openai?.model ?? DEFAULT_MODELS.openai },
  });
  const edit = (which: AiProvider, change: Partial<{ apiKey: string; model: string }>) => setKeys((current) => ({ ...current, [which]: { ...current[which], ...change } }));
  const ready = Boolean(keys[provider].apiKey.trim());
  const save = () => { if (ready) onSave({ provider, anthropic: keys.anthropic, openai: keys.openai }); };
  const hadKey = Boolean(config.anthropic || config.openai);
  return <Modal title="AI Settings" eyebrow="Your own AI key" onClose={onClose} width={600}
    footer={<>{hadKey && <button className="secondary danger" onClick={() => onSave(null)}>Remove all keys</button>}<span style={{ flex: 1 }}/>
      <button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!ready} onClick={save}>Save</button></>}>
    <p className="hint">Tag suggestions and story beats use your own AI account. Text is sent only when you press <b>Suggest tags</b> or <b>Break into story beats</b>: just that scene or story goes to the service you choose. Nothing is added until you tick it.</p>
    <form onSubmit={(event) => { event.preventDefault(); save(); }}>
      <fieldset className="ai-provider"><legend>Use</legend>
        {(["anthropic", "openai"] as AiProvider[]).map((which) => <label key={which} className={provider === which ? "chosen" : ""}>
          <input type="radio" name="ai-provider" checked={provider === which} onChange={() => setProvider(which)}/>
          <span><b>{PROVIDER_NAMES[which]}</b><small>{keys[which].apiKey.trim() ? `Key added (${maskKey(keys[which].apiKey.trim())})` : "No key yet"}</small></span>
        </label>)}
      </fieldset>
      {(["anthropic", "openai"] as AiProvider[]).filter((which) => which === provider).map((which) => <div key={which}>
        <Field label={`${which === "openai" ? "OpenAI" : "Anthropic"} API key`} hint={`Kept on this device only, never in the project, Google Drive, backups or exports. Get one at ${which === "openai" ? "platform.openai.com" : "console.anthropic.com"}; the account needs credit.`}>
          <input type="password" autoComplete="off" spellCheck={false} value={keys[which].apiKey} placeholder={which === "openai" ? "sk-…" : "sk-ant-…"} onChange={(event) => edit(which, { apiKey: event.target.value })}/>
        </Field>
        <Field label="Model" hint={which === "openai" ? "gpt-6.2-sol is a good everyday choice; gpt-6.2-astra is stronger but costs more." : "claude-sonnet-5-5 is a good balance of quality and cost; claude-haiku-5-5 is cheaper and faster."}>
          <input list={`ai-models-${which}`} value={keys[which].model} onChange={(event) => edit(which, { model: event.target.value })}/>
        </Field>
        <datalist id={`ai-models-${which}`}>{(which === "openai" ? ["gpt-6.2-sol", "gpt-6.2-astra", "gpt-6-luna"] : ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"]).map((model) => <option key={model} value={model}/>)}</datalist>
        {keys[which].apiKey && <button type="button" className="link-button" onClick={() => edit(which, { apiKey: "" })}>Remove this key</button>}
      </div>)}
    </form>
  </Modal>;
}
