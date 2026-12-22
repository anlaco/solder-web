// The isolation from Solder (CLAUDE.md, "Isolation"): the submodule is the declared release, untouched, and what this
// repository uses from it is declared in solder-boundary.json and still there.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

interface Boundary {
  version: string;
  commit: string;
  /** Modules imported from Solder, with the exports used. */
  modules: Record<string, string[]>;
  /** Files served or read as they are. */
  files: string[];
  /** Folders of which every file is served, each made into what a browser takes (scripts/browser-modules.ts). */
  folders: string[];
  /** Files whose content is a contract this repository answers, by SHA-256: a change must be read before it is accepted. */
  contracts: Record<string, string>;
}

const ROOT = path.resolve(import.meta.dirname, "..");
const SOLDER = path.join(ROOT, "solder");
const boundary: Boundary = JSON.parse(readFileSync(path.join(ROOT, "solder-boundary.json"), "utf8"));

/** Where this repository's own code lives. */
const CODE_FOLDERS = ["src", "scripts"];
/** Made by the build beside Solder's sheets, which import them by these names: they are not Solder's files. */
const SHEETS_OF_THE_BUILD = ["editor/src/themes/chosen.css", "editor/src/panel-styles/chosen.css"];
/** A path of a Solder file as code would name it. */
const SOLDER_FILE = /\b(?:core|editor|docs\/schema|native|cli)\/[\w./-]+\.(?:mjs|cjs|ts|json|html|css)\b/g;

const inSolder = (file: string) => path.join(SOLDER, file);
const gitInSolder = (...args: string[]) => execFileSync("git", ["-C", SOLDER, ...args], { encoding: "utf8" }).trim();

/** Every file of this repository's own code. */
function ownCodeFiles(): string[] {
  return CODE_FOLDERS.map((folder) => path.join(ROOT, folder))
    .filter(existsSync)
    .flatMap((folder) => readdirSync(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

test("the submodule is the declared release", () => {
  assert.equal(gitInSolder("rev-parse", "HEAD"), boundary.commit);
  const manifest = JSON.parse(readFileSync(inSolder("package.json"), "utf8"));
  assert.equal(`v${manifest.version}`, boundary.version);
});

test("nothing in the submodule has been changed", () => {
  assert.equal(gitInSolder("status", "--porcelain", "--ignored"), "");
});

test("every module used from Solder still has the exports used", async () => {
  for (const [file, names] of Object.entries(boundary.modules)) {
    const module = await import(pathToFileURL(inSolder(file)).href);
    for (const name of names) assert.ok(name in module, `${file} no longer exports ${name}`);
  }
});

test("every file used from Solder is still there", () => {
  for (const file of [...boundary.files, ...boundary.folders]) assert.ok(existsSync(inSolder(file)), `${file} is gone`);
  for (const sheet of SHEETS_OF_THE_BUILD) assert.ok(!existsSync(inSolder(sheet)), `${sheet} is Solder's now: the build must not write it`);
});

test("the contracts this repository answers have not changed unread", () => {
  for (const [file, expected] of Object.entries(boundary.contracts)) {
    const actual = createHash("sha256").update(readFileSync(inSolder(file))).digest("hex");
    assert.equal(actual, expected, `${file} changed: read its difference and adapt this side before writing its new hash`);
  }
});

test("our code names no file of Solder that is not declared", () => {
  const declared = new Set([...Object.keys(boundary.modules), ...boundary.files, ...Object.keys(boundary.contracts), ...SHEETS_OF_THE_BUILD]);
  for (const file of ownCodeFiles()) {
    const undeclared = (readFileSync(file, "utf8").match(SOLDER_FILE) ?? []).filter((name) => !declared.has(name));
    assert.deepEqual(undeclared, [], `${path.relative(ROOT, file)} uses files missing from solder-boundary.json`);
  }
});
