// The site's files as a static server can give them, and the workspace's own rules that need no browser.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { browserModule, browserPage } from "../scripts/browser-modules.ts";
import { reachableBounds, resizedBounds } from "../src/shell/page-window.ts";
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

test("a window dragged by an edge keeps the opposite one where it is, down to its smallest size", () => {
  const start = { x: 100, y: 100, width: 500, height: 400 };
  assert.deepEqual(resizedBounds(start, "w", 50, 0), { x: 150, y: 100, width: 450, height: 400 });
  assert.deepEqual(resizedBounds(start, "nw", 1000, 1000), { x: 280, y: 340, width: 320, height: 160 });
  assert.deepEqual(resizedBounds(start, "se", 10, 20), { x: 100, y: 100, width: 510, height: 420 });
});

test("a window can always be reached by its title bar", () => {
  const area = { width: 1000, height: 600 };
  assert.deepEqual(reachableBounds({ x: -900, y: -50, width: 500, height: 400 }, area), { x: -420, y: 0, width: 500, height: 400 });
  assert.deepEqual(reachableBounds({ x: 2000, y: 2000, width: 500, height: 400 }, area), { x: 920, y: 570, width: 500, height: 400 });
});
