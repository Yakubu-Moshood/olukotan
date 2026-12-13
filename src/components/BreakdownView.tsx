import { Download, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { BREAKDOWN_CATEGORIES, categoryOf, elementsList, type SceneBreakdown } from "../lib/breakdown";

/**
 * Breakdown view: a sheet per scene (what that scene needs, by department) and the elements list
 * (every item with the scenes it is in). Built live from the tags in the script.
 */
export function BreakdownView({ sheets, onJump, onDeleteItem, onExport }: {
  sheets: SceneBreakdown[]; onJump(elementIndex: number): void; onDeleteItem(itemId: string): void; onExport(): void;
}) {
  const [tab, setTab] = useState<"sheets" | "elements">("sheets");
  const [selected, setSelected] = useState(0);
  const sheet = sheets[Math.min(selected, sheets.length - 1)];
  const list = useMemo(() => elementsList(sheets), [sheets]);
  const tagged = list.filter((row) => !row.item.id.startsWith("cue:")).length;
  return <section className="breakdown-view" aria-label="Script breakdown">
    <header className="bd-header">
      <div><h2>Breakdown</h2><p>{sheets.length} scenes · {tagged} tagged items · select words in the script and press Ctrl+Shift+T to tag them</p></div>
      <div className="bd-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "sheets"} className={tab === "sheets" ? "active" : ""} onClick={() => setTab("sheets")}>Scene sheets</button>
        <button role="tab" aria-selected={tab === "elements"} className={tab === "elements" ? "active" : ""} onClick={() => setTab("elements")}>Elements</button>
        <button className="secondary" onClick={onExport}><Download size={15}/> Export CSV</button>
      </div>
    </header>
    {!sheets.length ? <p className="bd-empty">Add a scene heading to start a breakdown.</p> : tab === "sheets" ? <div className="bd-body">
      <nav className="bd-scenes" aria-label="Scenes">
        {sheets.map((item, index) => <button key={item.scene.sceneId} className={`bd-scene ${index === selected ? "active" : ""} ${item.scene.intExt?.startsWith("EXT") ? "ext" : "int"} ${item.dayNight === "Night" ? "night" : "day"}`} onClick={() => setSelected(index)}>
          <b>{item.scene.number ?? item.scene.ordinal}</b><span>{item.scene.heading}</span><small>{item.scene.length} pg{item.categories.length ? ` · ${item.categories.reduce((sum, category) => sum + category.entries.length, 0)} items` : ""}</small>
        </button>)}
      </nav>
      {sheet && <article className="bd-sheet">
        <header>
          <div className="bd-sheet-title"><span className="bd-number">{sheet.scene.number ?? sheet.scene.ordinal}</span><h3>{sheet.scene.heading}</h3></div>
          <dl>
            <div><dt>INT/EXT</dt><dd>{sheet.scene.intExt ?? "—"}</dd></div>
            <div><dt>Day/Night</dt><dd>{sheet.dayNight || "—"}</dd></div>
            <div><dt>Page</dt><dd>{sheet.scene.page ?? "—"}</dd></div>
            <div><dt>Length</dt><dd>{sheet.scene.length}</dd></div>
          </dl>
          <button className="secondary" onClick={() => onJump(sheet.scene.elementIndex)}>Go to scene</button>
        </header>
        {sheet.scene.summary && <p className="bd-summary">{sheet.scene.summary}</p>}
        <div className="bd-departments">
          {sheet.categories.length ? sheet.categories.map((category) => <section key={category.id} className="bd-department" style={{ ["--tag" as string]: category.colour }}>
            <h4>{category.label}</h4>
            <ul>{category.entries.map((entry) => <li key={entry.item.id}>{entry.item.name}{entry.auto ? <small> (speaks)</small> : entry.mentions > 1 ? <small> ×{entry.mentions}</small> : null}</li>)}</ul>
          </section>) : <p className="bd-empty">Nothing tagged in this scene yet.</p>}
        </div>
      </article>}
    </div> : <div className="bd-elements">
      {BREAKDOWN_CATEGORIES.map((category) => {
        const rows = list.filter((row) => row.item.category === category.id);
        if (!rows.length) return null;
        return <section key={category.id} className="bd-department" style={{ ["--tag" as string]: category.colour }}>
          <h4>{category.label} <small>{rows.length}</small></h4>
          <table><tbody>{rows.map((row) => <tr key={row.item.id}>
            <td>{row.item.name}</td>
            <td className="bd-scene-list">Sc. {row.scenes.join(", ")}</td>
            <td>{!row.item.id.startsWith("cue:") && <button className="icon-button" aria-label={`Delete ${row.item.name} and its tags`} title="Delete item and its tags" onClick={() => onDeleteItem(row.item.id)}><Trash2 size={14}/></button>}</td>
          </tr>)}</tbody></table>
        </section>;
      })}
    </div>}
  </section>;
}

export const tagColour = (category: string) => categoryOf(category).colour;
