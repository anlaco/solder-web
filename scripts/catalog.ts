// The list of what the site carries of Solder besides its code: its examples and its library of OVIs. A static server
// cannot be asked what a folder holds, so the build writes it down.

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { isOVIFile, resolveRelative, storedCalleePaths } from "../solder/editor/src/common/ovi-paths.mjs";
import type { Catalog, Example } from "../src/site.ts";

const filesIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();

/** The OVI of an example a person opens: the one that no other of its folder calls. */
function mainOVI(folder: string, files: string[]): string {
  const called = new Set(files.flatMap((file) => storedCalleePaths(`/${file}`, JSON.parse(readFileSync(path.join(folder, file), "utf8"))).map((stored: string) => resolveRelative(`/${file}`, stored))));
  const callers = files.filter((file) => !called.has(`/${file}`));
  if (callers.length !== 1) throw new Error(`${folder}: ${callers.length} OVIs are called by no other, so none is the example's`);
  return callers[0];
}

function exampleIn(folder: string, name: string): Example {
  const files = filesIn(folder).filter((file) => isOVIFile(file));
  return { folder: name, files, main: mainOVI(folder, files) };
}

/** The catalog of the Solder at `solder`, whose commit is `commit`. */
export function catalogOf(solder: string, commit: string, webVersion: string): Catalog {
  const examples = path.join(solder, "examples");
  return {
    version: webVersion,
    solder: { version: JSON.parse(readFileSync(path.join(solder, "package.json"), "utf8")).version, commit },
    examples: readdirSync(examples, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => exampleIn(path.join(examples, entry.name), entry.name)),
    library: filesIn(path.join(solder, "ovi.lib")).filter((file) => !file.endsWith(".md")),
  };
}
