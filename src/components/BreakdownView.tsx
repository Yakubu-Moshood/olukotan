import { Download, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { BREAKDOWN_CATEGORIES, categoryOf, elementsList, type SceneBreakdown } from "../lib/breakdown";
import { formatEighths } from "../lib/scene-index";
import { shortStoryDay, storyDayChoices, storyDayGroups, type StoryDay } from "../lib/story-days";

/**
 * Breakdown view: a sheet per scene (what that scene needs, by department) and the elements list
 * (every item with the scenes it is in). Built live from the tags in the script.
 */
export function BreakdownView({ sheets, onJump, onDeleteItem, onExport, onSetStoryDay, readOnly }: {
  sheets: SceneBreakdown[]; onJump(elementIndex: number): void; onDeleteItem(itemId: string): void; onExport(): void;
  /** Sets a scene's story day by hand; undefined goes back to working it out from the heading. */
  onSetStoryDay(sceneId: string, label: string | undefined): void; readOnly?: boolean;
}) {
  const [tab, setTab] = useState<"sheets" | "days" | "elements">("sheets");
  const [selected, setSelected] = useState(0);
  const sheet = sheets[Math.min(selected, sheets.length - 1)];
  const list = useMemo(() => elementsList(sheets), [sheets]);
  const tagged = list.filter((row) => !row.item.id.startsWith("cue:")).length;
  const days = useMemo(() => new Map(sheets.flatMap((item) => item.storyDay ? [[item.scene.sceneId, item.storyDay] as [string, StoryDay]] : [])), [sheets]);
  const groups = useMemo(() => storyDayGroups(sheets.map((item) => item.scene), days), [sheets, days]);
  const choices = useMemo(() => storyDayChoices(days), [days]);
  const showScene = (sceneId: string) => { const index = sheets.findIndex((item) => item.scene.sceneId === sceneId); if (index >= 0) { setSelected(index); setTab("sheets"); } };
  return <section className="breakdown-view" aria-label="Script breakdown">
    <header className="bd-header">
      <div><h2>Breakdown</h2><p>{sheets.length} scenes · {groups.filter((group) => group.day !== undefined).length} story days · {tagged} tagged items · select words in the script and press Ctrl+Shift+T to tag them</p></div>
      <div className="bd-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "sheets"} className={tab === "sheets" ? "active" : ""} onClick={() => setTab("sheets")}>Scene sheets</button>
        <button role="tab" aria-selected={tab === "days"} className={tab === "days" ? "active" : ""} onClick={() => setTab("days")}>Story days</button>
        <button role="tab" aria-selected={tab === "elements"} className={tab === "elements" ? "active" : ""} onClick={() => setTab("elements")}>Elements</button>
        <button className="secondary" onClick={onExport}><Download size={15}/> Export CSV</button>
      </div>
    </header>
    {!sheets.length ? <p className="bd-empty">Add a scene heading to start a breakdown.</p> : tab === "sheets" ? <div className="bd-body">
      <nav className="bd-scenes" aria-label="Scenes">
        {sheets.map((item, index) => <button key={item.scene.sceneId} className={`bd-scene ${index === selected ? "active" : ""} ${item.scene.intExt?.startsWith("EXT") ? "ext" : "int"} ${item.dayNight === "Night" ? "night" : "day"}`} onClick={() => setSelected(index)}>
          <b>{item.scene.number ?? item.scene.ordinal}</b><span>{item.scene.heading}</span>{item.storyDay && <i className={`bd-day ${item.storyDay.night ? "night" : ""} ${item.storyDay.manual ? "manual" : ""}`} title={item.storyDay.label}>{shortStoryDay(item.storyDay.label)}</i>}<small>{item.scene.length} pg{item.categories.length ? ` · ${item.categories.reduce((sum, category) => sum + category.entries.length, 0)} items` : ""}</small>
        </button>)}
      </nav>
      {sheet && <article className="bd-sheet">
        <header>
          <div className="bd-sheet-title"><span className="bd-number">{sheet.scene.number ?? sheet.scene.ordinal}</span><h3>{sheet.scene.heading}</h3></div>
          <dl>
            <div><dt>INT/EXT</dt><dd>{sheet.scene.intExt ?? "—"}</dd></div>
            <div><dt>Day/Night</dt><dd>{sheet.dayNight || "—"}</dd></div>
            <div className="bd-story-day"><dt>Story day</dt><dd>{readOnly || !sheet.storyDay ? sheet.storyDay?.label ?? "—" :
              <select aria-label="Story day" value={sheet.storyDay.manual ? sheet.storyDay.label : ""} onChange={(event) => onSetStoryDay(sheet.scene.sceneId, event.target.value || undefined)}>
                <option value="">{sheet.storyDay.automatic} (automatic)</option>
                {[...new Set([...choices, ...(sheet.storyDay.manual ? [sheet.storyDay.label] : [])])].map((choice) => <option key={choice} value={choice}>{choice}</option>)}
              </select>}</dd></div>
            <div><dt>Page</dt><dd>{sheet.scene.page ?? "—"}</dd></div>
            <div><dt>Length</dt><dd>{sheet.scene.length}</dd></div>
          </dl>
          <button className="secondary" onClick={() => onJump(sheet.scene.elementIndex)}>Go to scene</button>
        </header>
        {sheet.storyDay?.reason && !sheet.storyDay.manual && <p className="bd-day-note">Starts {sheet.storyDay.label}: {sheet.storyDay.reason.toLowerCase()}. If that's wrong, pick the right story day above.</p>}
        {sheet.scene.summary && <p className="bd-summary">{sheet.scene.summary}</p>}
        <div className="bd-departments">
          {sheet.categories.length ? sheet.categories.map((category) => <section key={category.id} className="bd-department" style={{ ["--tag" as string]: category.colour }}>
            <h4>{category.label}</h4>
            <ul>{category.entries.map((entry) => <li key={entry.item.id}>{entry.item.name}{entry.auto ? <small> (speaks)</small> : entry.mentions > 1 ? <small> ×{entry.mentions}</small> : null}</li>)}</ul>
          </section>) : <p className="bd-empty">Nothing tagged in this scene yet.</p>}
        </div>
      </article>}
    </div> : tab === "days" ? <div className="bd-days">
      {groups.map((group) => {
        const looks = (id: string) => [...new Set(group.rows.flatMap((row) => sheets.find((item) => item.scene.sceneId === row.sceneId)?.categories.find((category) => category.id === id)?.entries.map((entry) => entry.item.name) ?? []))];
        const wardrobe = looks("wardrobe"), makeup = looks("makeup");
        return <section key={group.label} className={`bd-day-card ${group.night ? "night" : ""} ${group.flashback ? "flashback" : ""}`}>
          <h4>{group.label} <small>{group.rows.length} {group.rows.length === 1 ? "scene" : "scenes"}{group.eighths ? ` · ${formatEighths(group.eighths)} pg` : ""}</small></h4>
          <ul className="bd-day-scenes">{group.rows.map((row) => <li key={row.sceneId}><button className="link" onClick={() => showScene(row.sceneId)}><b>{row.number ?? row.ordinal}</b> {row.heading}</button></li>)}</ul>
          {group.characters.length > 0 && <p><span>Cast</span>{group.characters.join(", ")}</p>}
          {wardrobe.length > 0 && <p><span>Wardrobe</span>{wardrobe.join(", ")}</p>}
          {makeup.length > 0 && <p><span>Make-up & Hair</span>{makeup.join(", ")}</p>}
        </section>;
      })}
      <p className="bd-empty">Story days are worked out from the scene headings: going back to morning (or an earlier time of day) starts a new day, and CONTINUOUS, SAME TIME and MOMENTS LATER carry on the day before. Set any scene by hand on its sheet; the scenes after it follow on.</p>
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
