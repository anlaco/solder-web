// Builds the site into dist/: this repository's pages and code and, under dist/solder/, what solder-boundary.json
// declares of Solder, laid out as in the repository so that every relative path stays true. It reads the submodule and
// never writes there.

import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { browserModule, browserPage, servedName } from "./browser-modules.ts";
import { catalogOf } from "./catalog.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOLDER = path.join(ROOT, "solder");
const MODULE = /\.(ts|mjs|js)$/;
/** This repository's files served from the root of the site. */
const OWN_PAGES = ["index.html", "editor.html"];
const SERVICE_WORKER = "src/offline/service-worker.ts";

/**
 * The two sheets Solder's pages ask their host for: the theme and the panel style chosen. The web shows those of
 * Solder's releases; each is a sheet of its own that only names the chosen one.
 */
const CHOSEN_SHEETS = { "editor/src/themes/chosen.css": "solder.css", "editor/src/panel-styles/chosen.css": "solder.css" };

/** Writes a file of the repository in the same place of the site. */
async function writeBrowserFile(file: string, output: string): Promise<void> {
  const [source, target] = [path.join(ROOT, file), path.join(output, file)];
  await mkdir(path.dirname(target), { recursive: true });
  if (source.endsWith(".html")) return writeFile(target, browserPage(await readFile(source, "utf8")));
  if (!MODULE.test(source)) return cp(source, target);
  return writeFile(servedName(target), await browserModule(file.split(path.sep).join("/"), await readFile(source, "utf8")));
}

async function writeBrowserFolder(folder: string, output: string): Promise<void> {
  for (const entry of await readdir(path.join(ROOT, folder), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith(".md")) continue;
    await writeBrowserFile(path.relative(ROOT, path.join(entry.parentPath, entry.name)), output);
  }
}

/**
 * Writes the service worker at the root, since it answers only for what hangs from its own folder, with the hash of every
 * file of the site: any change makes it another file, which is how a browser knows of a new version.
 */
async function writeServiceWorker(output: string): Promise<void> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    files[path.relative(output, file).split(path.sep).join("/")] = createHash("sha256").update(await readFile(file)).digest("hex");
  }
  const sorted = Object.fromEntries(Object.entries(files).sort(([first], [second]) => (first < second ? -1 : 1)));
  const code = await browserModule(SERVICE_WORKER, await readFile(path.join(ROOT, SERVICE_WORKER), "utf8"));
  await writeFile(path.join(output, "service-worker.js"), `const SITE_FILES = ${JSON.stringify(sorted)};\n${code}`);
}

/** Builds the site in `output`. */
export async function build(output = path.join(ROOT, "dist")): Promise<string> {
  const boundary = JSON.parse(await readFile(path.join(ROOT, "solder-boundary.json"), "utf8"));
  const { version } = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
  await rm(output, { recursive: true, force: true });
  for (const folder of boundary.folders) await writeBrowserFolder(`solder/${folder}`, output);
  for (const file of [...Object.keys(boundary.modules), ...boundary.files]) await writeBrowserFile(`solder/${file}`, output);
  for (const [sheet, chosen] of Object.entries(CHOSEN_SHEETS)) await writeFile(path.join(output, "solder", sheet), `@import "${chosen}";\n`);
  await writeBrowserFolder("src", output);
  for (const page of OWN_PAGES) await writeBrowserFile(page, output);
  await writeBrowserFile("manifest.webmanifest", output);
  await writeBrowserFolder("icons", output);
  // With an extension, so that a browser shows it instead of downloading it.
  await cp(path.join(ROOT, "LICENSE"), path.join(output, "LICENSE.txt"));
  await writeFile(path.join(output, "catalog.json"), JSON.stringify(catalogOf(SOLDER, boundary.commit, version)));
  // Last of what is served: it lists all the rest.
  await writeServiceWorker(output);
  // GitHub Pages would otherwise run the site through Jekyll, which leaves files out.
  await writeFile(path.join(output, ".nojekyll"), "");
  return output;
}

if (import.meta.main) console.log(`Built ${await build()}`);
