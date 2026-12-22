// The site as a person finds it: built (npm run test:browser builds it first), served as GitHub Pages would, and with
// what the tests do in it.

import { readFileSync } from "node:fs";
import path from "node:path";
import { test as base, expect, type FrameLocator, type Page } from "@playwright/test";
import { startStaticServer } from "../../scripts/static-server.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
export type WindowKind = "front-panel" | "block-diagram";

export const exampleText = (file: string) => readFileSync(path.join(ROOT, "solder/examples", file), "utf8");

export class Site {
  readonly page: Page;
  readonly url: string;

  constructor(page: Page, url: string) {
    this.page = page;
    this.url = url;
  }

  /** The windows shown whose title starts with `title`. */
  window = (title: string) => this.page.locator(".window.shown", { has: this.page.locator(".window-title", { hasText: title }) });
  title = (text: string) => this.page.locator(".window.shown .window-title").getByText(text, { exact: true });
  /** The page of Solder in the window of `kind` of the OVI called `name`. */
  ovi = (name: string, kind: WindowKind): FrameLocator => this.window(name).frameLocator(`iframe[src*="ventana=${kind}"]`);
  gettingStarted = () => this.window("Solder").frameLocator("iframe");
  dialog = () => this.page.locator("dialog[open]");
  answer = (button: string) => this.dialog().getByRole("button", { name: button, exact: true }).click();

  async start(): Promise<void> {
    await this.page.goto(this.url);
    await expect(this.gettingStarted().locator(".menu").first()).toBeVisible();
  }
  async openExample(folder: string, name: string): Promise<void> {
    await this.page.click("#show-workspace");
    await this.page.click(`[data-example="${folder}"]`);
    await this.loaded(name);
  }
  async upload(name: string, text: string): Promise<void> {
    if (!(await this.window("Workspace").isVisible())) await this.page.click("#show-workspace");
    await this.page.locator('[data-upload="files"]').setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
    await expect(this.page.locator(`[data-path="/${name}"]`)).toBeVisible();
  }
  async openFile(filePath: string): Promise<void> {
    await this.page.click("#show-workspace");
    await this.page.locator(`[data-path="${filePath}"] .link`).click();
    await this.loaded(filePath.split("/").pop()!);
  }
  /** Waits until both windows of the OVI have drawn themselves. */
  async loaded(name: string): Promise<void> {
    for (const kind of ["front-panel", "block-diagram"] as const) await expect(this.ovi(name, kind).locator('[data-id$=".toolbar.run"]')).toBeVisible();
  }
  async newOVI(name: string): Promise<void> {
    await this.gettingStarted().locator(".menu", { hasText: "File" }).click();
    await this.gettingStarted().locator('.item-menu[data-id$=".new-vi"]').click();
    await this.loaded(name);
  }
  /** A row of the menu bar of a window, by the last part of its id. */
  async menu(name: string, kind: WindowKind, menu: string, row: string): Promise<void> {
    const window = this.ovi(name, kind);
    await window.locator(".menu", { hasText: menu }).click();
    await window.locator(`.item-menu[data-id$=".${row}"]`).click();
  }
  /** Drops the numeric control of the Controls palette on the panel. */
  async dropNumericControl(name: string, position: { x: number; y: number }): Promise<void> {
    const panel = this.ovi(name, "front-panel");
    await panel.locator("body").click({ button: "right", position });
    await panel.locator('[data-id="palette.controls.modern.numeric"]').click();
    // With the mouse itself: the palette draws its icons again under the pointer, which Playwright's own click takes, in
    // Firefox, for something in the way.
    const icon = (await panel.locator('[data-id="palette.controls.modern.numeric.numeric-control"]').boundingBox())!;
    await this.page.mouse.click(icon.x + icon.width / 2, icon.y + icon.height / 2);
    await panel.locator("body").click({ position });
    await panel.locator("body").press("Escape");
  }
  async saveAs(filePath: string): Promise<void> {
    await this.dialog().getByLabel("Path").fill(filePath);
    await this.answer("Save");
  }
  /** What the browser keeps of a file of the workspace. */
  storedText = (filePath: string): Promise<string | null> =>
    this.page.evaluate(
      (key) =>
        new Promise((resolve, reject) => {
          const opening = indexedDB.open("solder-web");
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const request = opening.result.transaction("files").objectStore("files").get(key);
            request.onsuccess = () => {
              opening.result.close();
              resolve(request.result?.text ?? null);
            };
          };
        }),
      filePath,
    );
}

/** `site`: the page already started; any error of the page or file that is missing fails the test. */
export const test = base.extend<{ site: Site }, { address: string }>({
  address: [
    async ({}, use) => {
      const server = await startStaticServer(path.join(ROOT, "dist"));
      await use(server.url);
      await server.close();
    },
    { scope: "worker" },
  ],
  site: async ({ page, address }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("response", (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
    const site = new Site(page, address);
    await site.start();
    await use(site);
    expect(problems).toEqual([]);
  },
});
export { expect };
