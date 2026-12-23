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

  /** The window with that title, in view or not. */
  title = (text: string) => this.page.locator(`.pane[aria-label="${text}"]`);
  /** The page of Solder in the window of `kind` of the OVI called `name`. */
  ovi = (name: string, kind: WindowKind): FrameLocator => this.page.frameLocator(`.pane[data-kind="${kind}"][aria-label^="${name}"] iframe`);
  /** Solder's own toolbar, for the window in view. */
  toolbar = () => this.page.frameLocator("#toolbar iframe");
  tab = (name: string) => this.page.locator(".tab", { hasText: name });
  closeTab = (name: string) => this.tab(name).locator(".tab-close").click();
  gettingStarted = () => this.page.frameLocator("#start iframe");
  dialog = () => this.page.locator("dialog[open]");
  /** The Project Explorer in view. */
  explorer = () => this.page.frameLocator("#explorers .pane.shown iframe");
  explorerTitle = (text: string) => this.page.locator(`#explorers .pane[aria-label="${text}"]`);
  projectRow = (label: string) => this.explorer().locator(".pe-row", { has: this.page.getByText(label, { exact: true }) });
  /** A row of the right-click menu of a row of the project's tree, by the ends of the ids it goes through. */
  async projectMenu(label: string, ...rows: string[]): Promise<void> {
    await this.projectRow(label).click({ button: "right" });
    // With the mouse itself, as for the palette. A submenu opens when the mouse is over its row, and covers it.
    for (const [index, row] of rows.entries()) {
      const box = (await this.explorer().locator(`.item-menu[data-id$=".${row}"]`).boundingBox())!;
      const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;
      await (index < rows.length - 1 ? this.page.mouse.move(...middle) : this.page.mouse.click(...middle));
    }
  }
  answer = (button: string) => this.dialog().getByRole("button", { name: button, exact: true }).click();

  async start(): Promise<void> {
    await this.page.goto(this.url);
    await expect(this.page.getByRole("button", { name: "New OVI" })).toBeVisible();
    await expect(this.gettingStarted().locator(".menu").first()).toBeAttached();
  }
  async openExample(folder: string, name: string): Promise<void> {
    await this.page.click(`[data-example="${folder}"]`);
    await this.loaded(name);
  }
  async upload(name: string, text: string): Promise<void> {
    await this.page.locator('[data-upload="files"]').setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
    await expect(this.page.locator(`[data-path="/${name}"]`)).toBeVisible();
  }
  async openFile(filePath: string): Promise<void> {
    await this.page.locator(`[data-path="${filePath}"] .link`).click();
    await this.loaded(filePath.split("/").pop()!);
  }
  /** Waits until both windows of the OVI have drawn themselves. */
  async loaded(name: string): Promise<void> {
    for (const kind of ["front-panel", "block-diagram"] as const) await expect(this.ovi(name, kind).locator("body.docked .capa-desplazada")).toBeAttached();
    await expect(this.tab(name)).toHaveAttribute("data-active", "true");
  }
  async newOVI(name: string): Promise<void> {
    await this.gettingStarted().locator(".menu", { hasText: "File" }).click();
    await this.gettingStarted().locator('.item-menu[data-id$=".new-vi"]').click();
    await this.loaded(name);
  }
  /** A row of the menu bar, which is that of the window in view, by the last part of its id. */
  async menu(menu: string, row: string): Promise<void> {
    await this.page.locator("[data-menu]", { hasText: menu }).click();
    await this.page.locator(`.menu-popup [data-row$=".${row}"]`).click();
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
