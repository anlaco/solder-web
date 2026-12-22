// What Solder Web is built on: the modules declared in solder-boundary.json load in a browser page that is not
// cross-origin isolated, as on GitHub Pages. That they also load in Node is checked by solder-boundary.test.ts.

import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { startPlainServer } from "./plain-server.ts";

const BOUNDARY_FILE = path.resolve(import.meta.dirname, "../../solder-boundary.json");
const modules: Record<string, string[]> = JSON.parse(readFileSync(BOUNDARY_FILE, "utf8")).modules;

let server: Awaited<ReturnType<typeof startPlainServer>>;
test.beforeAll(async () => {
  server = await startPlainServer();
});
test.afterAll(() => server.close());
test.beforeEach(({ page }) => page.goto(server.url));

test("the page is not isolated", async ({ page }) => {
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
});

for (const [file, names] of Object.entries(modules)) {
  test(`${file} loads in the browser with the exports used`, async ({ page }) => {
    const exported = await page.evaluate(async (url) => Object.keys(await import(url)), `/${file}`);
    expect(exported).toEqual(expect.arrayContaining(names));
  });
}
