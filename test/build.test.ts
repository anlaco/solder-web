// The site's files as a static server can give them, and the workspace's own rules that need no browser.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { browserModule, browserPage } from "../scripts/browser-modules.ts";
import { keysBetween } from "../src/host/touch-keyboard.ts";
import { noTabs, showTab, withoutTab } from "../src/shell/tabs.ts";
import { dirname, join, parse } from "../src/host/node-path.ts";
import { filesIn, foldersOf, listFolder } from "../src/workspace/folders.ts";
import { crc32, zipOf } from "../src/workspace/zip.ts";

test("a module loses its types and names the TypeScript it imports as it is served", async () => {
  const source = 'import type { A } from "./a.ts";\nimport { b } from "../b.ts";\nimport c from "./c.mjs";\nexport { d } from "./d.ts";\nconst text: string = "./e.ts";\n';
  const served = await browserModule("solder/core/model/x.ts", source);
  assert.match(served, /from "\.\.\/b\.ts\.js"/);
  assert.match(served, /from "\.\/c\.mjs"/);
  assert.match(served, /export \{ d \} from "\.\/d\.ts\.js"/);
  assert.match(served, /= "\.\/e\.ts"/);
  assert.doesNotMatch(served, /import type|: string/);
});

test("a module that asks for Node's path gets the browser's, wherever it is", async () => {
  assert.equal(await browserModule("solder/editor/electron/x.mjs", 'import { basename } from "node:path";'), 'import { basename } from "../../../src/host/node-path.ts.js";');
});

test("a page names its TypeScript scripts as they are served", () => {
  assert.equal(browserPage('<script type="module" src="src/a.ts"></script><script src="b.mjs"></script>'), '<script type="module" src="src/a.ts.js"></script><script src="b.mjs"></script>');
});

test("the ZIP is one that other programs read, with folders and accents", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const folder = mkdtempSync(path.join(tmpdir(), "solder-web-zip-"));
  try {
    const file = path.join(folder, "all.zip");
    writeFileSync(file, zipOf([{ name: "Mine/Medición.ovi", text: "{ñ}", modified: Date.UTC(2026, 11, 22) }, { name: "b.ovi", text: "", modified: Date.now() }]));
    const listed = execFileSync("python3", ["-c", "import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print([(n, z.read(n).decode()) for n in z.namelist()])", file], { encoding: "utf8" });
    assert.equal(listed.trim(), "[('Mine/Medición.ovi', '{ñ}'), ('b.ovi', '')]");
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("a tab that closes gives its place to the next one, and each keeps the window it shows", () => {
  let tabs = ["a", "b", "c"].reduce((open, id) => showTab(open, id), noTabs());
  tabs = showTab(tabs, "b", "block-diagram");
  assert.equal(withoutTab(tabs, "b").active, "c");
  assert.equal(withoutTab(tabs, "a").active, "b");
  tabs = withoutTab(showTab(tabs, "c"), "c");
  assert.deepEqual(tabs, { open: [{ id: "a", shown: "front-panel" }, { id: "b", shown: "block-diagram" }], active: "b" });
  assert.equal(withoutTab(withoutTab(tabs, "a"), "b").active, null);
});

test("what a phone's keyboard does to a text becomes the keys that do it", () => {
  assert.deepEqual(keysBetween("ab", "abc"), ["c"]);
  assert.deepEqual(keysBetween("abc", "ab"), ["Backspace"]);
  // A suggestion replaces the word being written.
  assert.deepEqual(keysBetween("my tenp", "my temp "), ["Backspace", "Backspace", "m", "p", " "]);
  assert.deepEqual(keysBetween("a", "a\n"), ["Enter"]);
});

test("the browser's stand-in for Node's path answers as Node does", () => {
  for (const file of ["/a/b.ovi", "/b.ovi", "/a/.hidden", "/a.b/c", "/a/b.c.ovi"]) {
    assert.equal(dirname(file), path.posix.dirname(file));
    const { root: _root, ...parts } = path.posix.parse(file);
    assert.deepEqual(parse(file), parts);
  }
  assert.equal(join("/", "Untitled Project 1"), "/Untitled Project 1");
  assert.equal(join("/a/", "b"), path.posix.join("/a/", "b"));
});

test("the workspace's folders are those its files are in, listed as Solder lists a disk's", () => {
  const paths = ["/P/b.ovi", "/P/Sub/Deep/c.ovi", "/P/.git/x.ovi", "/P/A.ovi", "/Other.ovi", "/PQ/d.ovi"];
  assert.deepEqual(foldersOf(["/P/Sub/Deep/c.ovi", "/Other.ovi"]), ["/P", "/P/Sub", "/P/Sub/Deep"]);
  assert.deepEqual(filesIn(paths, "/P"), ["b.ovi", "A.ovi"]);
  assert.deepEqual(listFolder(paths, "/P", (file) => file.slice(1)), [
    { name: "Sub", path: "P/Sub", folder: true, entries: [{ name: "Deep", path: "P/Sub/Deep", folder: true, entries: [{ name: "c.ovi", path: "P/Sub/Deep/c.ovi" }] }] },
    { name: "A.ovi", path: "P/A.ovi" },
    { name: "b.ovi", path: "P/b.ovi" },
  ]);
});
