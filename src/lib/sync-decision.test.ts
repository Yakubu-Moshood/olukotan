import { describe, expect, it } from "vitest";
import { decideSync, fingerprintOf, type Fingerprint } from "./sync-decision";
import { migrateProjectData, type ProjectData } from "../types";

const at = (script: string, data = script): Fingerprint => ({ script, data });
const A = at("a"), B = at("b"), C = at("c");

describe("which way a project goes", () => {
  it.each([
    ["same everywhere", { local: A, remote: A, memory: { base: A } }, "none"],
    ["same, but no record of it", { local: A, remote: A }, "remember"],
    ["both changed to the same thing", { local: B, remote: B, memory: { base: A } }, "remember"],
    ["only here changed", { local: B, remote: A, memory: { base: A } }, "upload"],
    ["only Drive changed", { local: A, remote: B, memory: { base: A } }, "download"],
    ["both changed", { local: B, remote: C, memory: { base: A } }, "keep-both"],
    ["different, with no record", { local: A, remote: B }, "keep-both"],
    ["script changed here, planning in Drive", { local: at("b", "a"), remote: at("a", "b"), memory: { base: A } }, "keep-both"],
    ["only in Drive", { remote: A }, "download"],
    ["only here, never synced", { local: A, remoteState: "missing" as const }, "upload"],
    ["gone from Drive", { local: A, remoteState: "missing" as const, memory: { base: A } }, "ask-again"],
    ["gone from Drive, and meant to stay here", { local: A, remoteState: "missing" as const, memory: { localOnly: true } }, "none"],
    ["nowhere", { remoteState: "missing" as const }, "none"],
    ["half a save from another device", { local: A, remote: at("a", "b"), remoteState: "incomplete" as const, memory: { base: A } }, "wait"],
    ["half a save, nothing here", { remote: at("a", "b"), remoteState: "incomplete" as const }, "wait"],
    ["a save with its script still missing", { local: A, remoteState: "incomplete" as const, memory: { base: A } }, "wait"],
    ["half of our own save", { local: B, remote: at("a", "b"), remoteState: "incomplete" as const, memory: { base: A, attempts: [B] } }, "upload"],
    ["our own save finished, unnoticed; more written since", { local: C, remote: B, memory: { base: A, attempts: [B] } }, "upload"],
    ["our save cut off, then another device saved", { local: B, remote: C, memory: { base: A, attempts: [B] } }, "keep-both"],
  ])("%s", (_name, given, action) => { expect(decideSync({ remoteState: "complete", ...given })).toBe(action); });
});

describe("fingerprints", () => {
  it("ignore the order of keys and empty ones, and notice any real change", async () => {
    const data = { ...migrateProjectData(), customWords: ["wahala"], draftOnTitlePage: true } as ProjectData;
    const shuffled = Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(data))).reverse()) as unknown as ProjectData;
    expect(await fingerprintOf("Ọjà", data)).toEqual(await fingerprintOf("Ọjà", shuffled));
    expect((await fingerprintOf("Ọjà", { ...data, customWords: ["wahala", "oga"] })).data).not.toBe((await fingerprintOf("Ọjà", data)).data);
    expect((await fingerprintOf("Oja", data)).script).not.toBe((await fingerprintOf("Ọjà", data)).script);
  });
});
