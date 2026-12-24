import { describe, expect, it } from "vitest";
import { backupArchive, backupContents, readBackup } from "./backup";
import { zip } from "./exporters";
import { differs, keepAsDraft } from "./recovery";
import { emptyIdea } from "./story-idea";
import { migrateProjectData, type ProjectData, type ProjectManifest } from "../types";

const manifest = { schemaVersion: 1, application: "Olukotan", projectId: "p", title: "ÀBÍKẸ́", projectType: "feature-film", author: "Yaks", updatedAt: "2026-12-24T10:00:00Z" } as ProjectManifest;
const screenplay = "Title: ÀBÍKẸ́\n\nINT. ỌJÀ - DAY\n\nPrice: ₦5,000.\n";
const picture = `data:image/png;base64,${"iVBORw0KGgo".repeat(500)}`;
const data = (): ProjectData => ({ ...migrateProjectData(), idea: { ...emptyIdea(), updatedAt: "2026-12-24T10:00:00Z", dump: "A child who keeps coming back." }, shots: [{ id: "s", image: picture }] as unknown as ProjectData["shots"] });

describe("backup and restore", () => {
  it("brings back the script, the planning and the pictures exactly", async () => {
    const back = await readBackup(backupArchive(manifest, screenplay, data()));
    expect(back.screenplay).toBe(screenplay);
    expect(back.projectData).toEqual(data());
    expect(back.manifest).toEqual(manifest);
    expect(back.hasPlanning).toBe(true);
    expect(backupContents(back)).toContain("Story Idea");
  });
  it("uses the same file names as a project folder, so an unzipped backup opens on the PC with its planning", () => {
    expect(new TextDecoder().decode(backupArchive(manifest, screenplay, data()))).toContain("screenplay-data.json");
  });
  it("reads backups made by older versions, and folders zipped by hand", async () => {
    const files = { "screenplay.fountain": screenplay, "olukotan-project.json": JSON.stringify(manifest), "project-data.json": JSON.stringify(data()) };
    expect((await readBackup(zip(files))).projectData.idea?.dump).toBe("A child who keeps coming back.");
    const inFolder = Object.fromEntries(Object.entries(files).map(([name, text]) => [`Abike/${name}`, text]));
    expect((await readBackup(zip(inFolder))).screenplay).toBe(screenplay);
  });
  it("says so when there is no planning, and refuses anything damaged or not a backup", async () => {
    const bare = { "screenplay.fountain": screenplay, "olukotan-project.json": JSON.stringify(manifest) };
    expect((await readBackup(zip(bare))).hasPlanning).toBe(false);
    await expect(readBackup(zip({ ...bare, "screenplay-data.json": '{"idea":' }))).rejects.toThrow(/damaged/u);
    await expect(readBackup(zip({ "holiday.txt": "hi" }))).rejects.toThrow(/isn't an Olukotan backup/u);
    const whole = backupArchive(manifest, screenplay, data());
    await expect(readBackup(whole.slice(0, whole.length / 2))).rejects.toThrow(/incomplete/u);
  });
});

describe("unsaved work", () => {
  it("is offered when only the planning changed, and not when nothing did", () => {
    expect(differs({ content: screenplay, modifiedAt: 1, projectData: data() }, screenplay, migrateProjectData())).toBe(true);
    expect(differs({ content: screenplay, modifiedAt: 1, projectData: data() }, screenplay, data())).toBe(false);
    expect(differs({ content: screenplay, modifiedAt: 1 }, screenplay, data())).toBe(false);
  });
  it("is kept as a draft when the writer doesn't restore it", () => {
    const kept = keepAsDraft({ content: "INT. LOST - DAY\n\nNew words.", modifiedAt: Date.parse("2026-12-24T09:00:00Z"), projectData: data() }, migrateProjectData());
    expect(kept.drafts?.[0].name).toBe("Unsaved work, 24 December 2026");
    expect(kept.drafts?.[0].screenplay).toContain("New words.");
    expect(kept.drafts?.[0].data).toContain("keeps coming back");
  });
});

describe("project data from a newer version", () => {
  it("is carried along, not deleted", () => {
    expect(migrateProjectData({ translations: { a: "b" } } as unknown as ProjectData)).toMatchObject({ translations: { a: "b" } });
  });
});
