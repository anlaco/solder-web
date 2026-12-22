// What Solder Web is built on: the modules declared in solder-boundary.json load in a browser page that is not
// cross-origin isolated, as on GitHub Pages. That they also load in Node is checked by solder-boundary.test.ts.

import { readFileSync } from "node:fs";
import path from "node:path";
import { servedName } from "../../scripts/browser-modules.ts";
import { expect, test } from "./site.ts";

const BOUNDARY_FILE = path.resolve(import.meta.dirname, "../../solder-boundary.json");
const modules: Record<string, string[]> = JSON.parse(readFileSync(BOUNDARY_FILE, "utf8")).modules;

test("the declared modules load, with the exports used, in a page that is not isolated", async ({ page, address }) => {
  await page.goto(`${address}catalog.json`);
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  for (const [file, names] of Object.entries(modules)) {
    const exported = await page.evaluate(async (url) => Object.keys(await import(url)), `${address}solder/${servedName(file)}`);
    expect(exported, file).toEqual(expect.arrayContaining(names));
  }
});
