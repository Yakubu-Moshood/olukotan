import { formatDraftDate, makeDraft, uniqueName } from "./drafts";
import { approximatePageCount } from "./screenplay";
import { migrateProjectData, type ProjectData } from "../types";

/** Unsaved work found when a project opens: the script and, since December 2026, everything planned around it. */
export interface Recovery { content: string; modifiedAt: number; projectData?: ProjectData }

/** Whether the unsaved copy holds anything the saved project doesn't. */
export function differs(recovery: Recovery, screenplay: string, data?: ProjectData): boolean {
  if (recovery.content !== screenplay) return true;
  return recovery.projectData !== undefined && JSON.stringify(migrateProjectData(recovery.projectData)) !== JSON.stringify(migrateProjectData(data));
}

/** Keeps work that isn't going on screen (not restored, or overtaken by another device) as a draft the writer can open or delete later. */
export function keepAsDraft(recovery: Recovery, current: ProjectData, name = "Unsaved work", note = "Found when the project opened, and not restored."): ProjectData {
  const drafts = current.drafts ?? [], when = new Date(recovery.modifiedAt).toISOString();
  const words = recovery.content.split(/\s+/u).filter(Boolean).length;
  const draft = makeDraft({ name: uniqueName(`${name}, ${formatDraftDate(when)}`, drafts), note, screenplay: recovery.content, data: recovery.projectData ?? current, pages: approximatePageCount(recovery.content), words }, when);
  return { ...current, drafts: [...drafts, draft] };
}
