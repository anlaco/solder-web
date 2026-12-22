// Turns a source file into what a static server can give a browser. Nothing is rewritten by hand: TypeScript loses its
// types, and as GitHub Pages serves a `.ts` as video (its MIME table's MPEG transport stream), which no browser takes
// for a module, each one is written as `.ts.js` and whoever imports it names it so.

import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { init, parse } from "es-module-lexer";

const TYPESCRIPT = ".ts";
/** What a TypeScript file is called once it is JavaScript: its own name kept, so that it never collides with another. */
export const servedName = (file: string) => (file.endsWith(TYPESCRIPT) ? `${file}.js` : file);

/** What stands in a browser for the modules of Node that Solder's pure modules ask for, by their place in the site. */
export const NODE_MODULES: Record<string, string> = { "node:path": "src/host/node-path.ts" };

const isLocalTypeScript = (specifier: string | undefined) => !!specifier && /^\.{1,2}\//.test(specifier) && specifier.endsWith(TYPESCRIPT);

/** How the module at `place` in the site names `specifier` once served, or null when it stays as it is. */
function servedSpecifier(place: string, specifier: string | undefined): string | null {
  if (isLocalTypeScript(specifier)) return servedName(specifier!);
  if (!specifier || !Object.hasOwn(NODE_MODULES, specifier)) return null;
  return path.posix.relative(path.posix.dirname(place), servedName(NODE_MODULES[specifier]));
}

/** The JavaScript of the module (`.ts`, `.mjs` or `.js`) at `place` in the site, with what it imports named as it is served. */
export async function browserModule(place: string, source: string): Promise<string> {
  await init;
  const code = place.endsWith(TYPESCRIPT) ? stripTypeScriptTypes(source) : source;
  let result = "";
  let copied = 0;
  for (const imported of parse(code)[0]) {
    // A dynamic import's specifier may be computed; Solder writes none that names these files.
    const served = imported.type === "static" || imported.type === "reexport-star" ? servedSpecifier(place, imported.specifier) : null;
    if (served === null) continue;
    result += code.slice(copied, imported.start) + served;
    copied = imported.end;
  }
  return result + code.slice(copied);
}

/** A page's HTML with its TypeScript scripts named as they are served. */
export const browserPage = (html: string) => html.replace(/(<script\b[^>]*\bsrc="[^"]+\.ts)"/g, '$1.js"');
