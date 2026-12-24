import { approximatePageCount } from "./screenplay";
import { migrateProjectData, type ProjectData, type ProjectManifest } from "../types";
import { readZip } from "./docx-import";
import { zip } from "./exporters";

const SCREENPLAY = "screenplay.fountain", MANIFEST = "olukotan-project.json";
/** The same name as in a project folder, so an unzipped backup also opens as a project on the PC. */
const DATA = "screenplay-data.json";
/** What backups made before 24 December 2026 called it. */
const OLD_DATA = "project-data.json";

/** File → Backup: one ZIP with the screenplay, everything planned around it, and the project's details. */
export function backupArchive(manifest: ProjectManifest, screenplay: string, projectData: ProjectData): Uint8Array {
  return zip({
    [SCREENPLAY]: screenplay,
    [MANIFEST]: JSON.stringify(manifest, null, 2),
    [DATA]: JSON.stringify(projectData, null, 2),
    "README.txt": `Olukotan backup of “${manifest.title}”, made ${new Date().toLocaleString("en-GB")}.\nTo restore it, open Olukotan and choose Restore a backup on the home screen.\nThe screenplay is plain Fountain text and opens in any text editor.\n`,
  });
}

export function backupFileName(title: string, now = new Date()) {
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
  return `${title.replace(/[<>:"/\\|?*]/gu, "")} backup ${stamp}.zip`;
}

export interface Backup { manifest: ProjectManifest; screenplay: string; projectData: ProjectData; /** False when the ZIP held a script but no planning file. */ hasPlanning: boolean }

/** Reads a backup ZIP. Throws, in plain words, when it isn't one or can't be read completely: a half-read backup is never restored. */
export async function readBackup(bytes: Uint8Array): Promise<Backup> {
  const files = await readZip(bytes, /(?:^|\/)(?:screenplay\.fountain|olukotan-project\.json|screenplay-data\.json|project-data\.json)$/u, "This isn't an Olukotan backup: it isn't a ZIP file, or it is incomplete. Nothing was changed.");
  // A folder zipped by hand has the folder's name in front; use the shallowest copy.
  const text = (name: string) => {
    const path = [...files.keys()].filter((key) => key === name || key.endsWith(`/${name}`)).sort((a, b) => a.length - b.length)[0];
    return path === undefined ? undefined : new TextDecoder().decode(files.get(path));
  };
  const parse = (name: string, value: string) => { try { return JSON.parse(value); } catch { throw new Error(`This backup is damaged: ${name} can't be read. Nothing was changed.`); } };
  const screenplay = text(SCREENPLAY), manifestText = text(MANIFEST);
  if (screenplay === undefined || manifestText === undefined) throw new Error("This ZIP isn't an Olukotan backup: it has no Olukotan project inside. Nothing was changed.");
  const manifest = parse(MANIFEST, manifestText) as ProjectManifest;
  if (manifest?.application !== "Olukotan") throw new Error("This ZIP isn't an Olukotan backup. Nothing was changed.");
  const name = text(DATA) !== undefined ? DATA : OLD_DATA, data = text(name);
  return { manifest, screenplay, projectData: migrateProjectData(data === undefined ? undefined : parse(name, data)), hasPlanning: data !== undefined };
}

/** What a backup holds, in a few words, so the writer can recognise it before restoring. */
export function backupContents({ screenplay, projectData: data }: Backup): string[] {
  const count = (n: number, one: string, many = `${one}s`) => n ? [`${n} ${n === 1 ? one : many}`] : [];
  return [
    ...count(approximatePageCount(screenplay), "script page"),
    ...(data.idea?.dump.trim() || data.idea?.synopsis.trim() ? ["Story Idea"] : []),
    ...count(data.profolio?.characters.length ?? 0, "character"),
    ...count(data.world?.locations.length ?? 0, "World location"),
    ...(data.structure ? ["Structure"] : []),
    ...count(data.storyWall?.cards.length ?? 0, "Story Wall card"),
    ...(data.pitch ? ["Pitch Pack"] : []),
    ...count(data.drafts?.length ?? 0, "saved draft"),
  ];
}
