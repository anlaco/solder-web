// Solder Web with fingers, on a phone's screen: everything here is done by touch, without a mouse or a keyboard.

import type { CDPSession, Page } from "@playwright/test";
import { expect, test as base, type Site, type WindowKind } from "./site.ts";

const MONITOR = "Temperature Monitor.ovi";
const NEW = "Untitled 1";

interface Point {
  x: number;
  y: number;
}

class Fingers {
  readonly page: Page;
  readonly protocol: CDPSession;
  constructor(page: Page, protocol: CDPSession) {
    this.page = page;
    this.protocol = protocol;
  }
  send = (type: "touchStart" | "touchMove" | "touchEnd", ...points: Point[]) => this.protocol.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((point, id) => ({ ...point, id })) });
  tap = async (at: Point) => {
    await this.send("touchStart", at);
    await this.send("touchEnd");
  };
  hold = async (at: Point) => {
    await this.send("touchStart", at);
    await this.page.waitForTimeout(700);
    await this.send("touchEnd");
  };
  /** Moves each finger from its first point to its last. */
  async drag(...fingers: [Point, Point][]): Promise<void> {
    await this.send("touchStart", ...fingers.map(([from]) => from));
    for (let step = 1; step <= 8; step += 1) await this.send("touchMove", ...fingers.map(([from, to]) => ({ x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8 })));
    await this.send("touchEnd");
  }
}

const test = base.extend<{ fingers: Fingers }>({
  fingers: async ({ page, context }, use) => use(new Fingers(page, await context.newCDPSession(page))),
});

/** The middle of what `selector` finds in a window, on the screen. */
async function middleOf(site: Site, name: string, kind: WindowKind, selector: string): Promise<Point> {
  const box = (await site.ovi(name, kind).locator(selector).first().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const command = (page: Page, name: string) => page.locator(`#touch-bar [data-command="${name}"]`);

async function newOVI(site: Site): Promise<void> {
  await site.page.getByRole("button", { name: "New OVI" }).tap();
  await site.loaded(NEW);
}

/** Adds a numeric control with the palette, at `at`. */
async function addNumeric(site: Site, fingers: Fingers, at: Point): Promise<void> {
  await command(site.page, "add").tap();
  for (const id of ["numeric", "numeric.numeric-control"]) {
    const icon = `[data-id="palette.controls.modern.${id}"]`;
    await expect(site.ovi(NEW, "front-panel").locator(icon)).toBeVisible();
    await fingers.tap(await middleOf(site, NEW, "front-panel", icon));
  }
  await fingers.tap(at);
}

test("the files are home, and an example opened from them fits the screen and runs", async ({ site, page }) => {
  await expect(page.locator("#files")).toBeVisible();
  await page.locator('[data-example="temperature-monitor"]').tap();
  await site.loaded(MONITOR);
  await expect(page.locator("#files")).toBeHidden();
  const width = page.viewportSize()!.width;
  await expect.poll(async () => Math.max(...(await Promise.all((await site.ovi(MONITOR, "front-panel").locator(".objeto-panel").all()).map(async (object) => { const box = (await object.boundingBox())!; return box.x + box.width; }))))).toBeLessThanOrEqual(width);
  await command(page, "run").tap();
  await expect(command(page, "stop")).toBeVisible();
  await expect(site.ovi(MONITOR, "front-panel").locator("body")).toContainText(/20[.,]9324/, { timeout: 20_000 });
  await expect(command(page, "run")).toBeVisible();
  await page.locator("#show-files").tap();
  await expect(page.locator("#files")).toBeVisible();
  await page.locator(".tab-name").tap();
  await expect(site.title(`${MONITOR} Front Panel`)).toBeVisible();
});

test("a control is added, moved, undone and deleted", async ({ site, page, fingers }) => {
  await newOVI(site);
  await addNumeric(site, fingers, { x: 200, y: 400 });
  const control = site.ovi(NEW, "front-panel").locator(".objeto-panel:not(.fantasma)");
  await expect(control).toHaveCount(1);
  await expect(site.tab(NEW)).toContainText("*");
  await fingers.tap({ x: 60, y: 600 });
  const before = (await control.boundingBox())!;
  // By its label's side of the edge: the box in its middle is for typing, as with the mouse.
  const grip = { x: before.x + before.width - 2, y: before.y + before.height - 2 };
  await fingers.drag([grip, { x: grip.x + 40, y: grip.y + 90 }]);
  await expect.poll(async () => Math.round((await control.boundingBox())!.y - before.y)).toBe(90);
  await command(page, "undo").tap();
  await expect.poll(async () => Math.round((await control.boundingBox())!.y - before.y)).toBe(0);
  await fingers.tap(grip);
  await command(page, "delete").tap();
  await expect(control).toHaveCount(0);
});

test("a value is typed with the phone's keyboard", async ({ site, page, fingers }) => {
  await newOVI(site);
  await addNumeric(site, fingers, { x: 200, y: 400 });
  await fingers.tap({ x: 60, y: 600 });
  const panel = site.ovi(NEW, "front-panel");
  const value = await middleOf(site, NEW, "front-panel", "[data-casilla]");
  await fingers.tap(value);
  await fingers.tap(value);
  await expect(panel.locator("textarea")).toBeFocused();
  // As a phone gives it: text, with no key that names it.
  await fingers.protocol.send("Input.insertText", { text: "4" });
  await fingers.protocol.send("Input.insertText", { text: "2" });
  await fingers.tap({ x: 60, y: 600 });
  await expect(panel.locator("[data-casilla]")).toContainText("42");
  await expect(panel.locator("textarea")).not.toBeFocused();
  await expect(page.locator("#touch-bar")).toBeVisible();
});

test("a finger scrolls the empty canvas both ways, and two zoom on what they hold", async ({ site, page, fingers }) => {
  await page.locator('[data-example="temperature-monitor"]').tap();
  await site.loaded(MONITOR);
  await page.locator('#touch-bar [data-kind="block-diagram"]').tap();
  const terminal = () => middleOf(site, MONITOR, "block-diagram", ".nodo:not(.estructura)");
  await page.waitForTimeout(500);
  const before = await terminal();
  await fingers.drag([{ x: 200, y: 600 }, { x: 140, y: 560 }]);
  const after = await terminal();
  expect(Math.abs(after.x - before.x + 60)).toBeLessThan(6);
  expect(Math.abs(after.y - before.y + 40)).toBeLessThan(6);
  await expect(site.tab(MONITOR)).not.toContainText("*");
  const zoom = () => site.ovi(MONITOR, "block-diagram").locator("body").evaluate(() => Number(getComputedStyle(window.frameElement!).getPropertyValue("--zoom")));
  const first = await zoom();
  await fingers.drag([{ x: 180, y: 600 }, { x: 130, y: 600 }], [{ x: 230, y: 600 }, { x: 280, y: 600 }]);
  expect(await zoom()).toBeGreaterThan(first * 1.8);
});

test("holding a finger is a right click, on what is under it", async ({ site, page, fingers }) => {
  await page.locator('[data-example="temperature-monitor"]').tap();
  await site.loaded(MONITOR);
  await page.waitForTimeout(500);
  await fingers.hold(await middleOf(site, MONITOR, "front-panel", '[data-casilla]'));
  await expect(site.ovi(MONITOR, "front-panel").locator(".menu-contextual")).toBeVisible();
  await expect(site.ovi(MONITOR, "front-panel").locator(".menu-contextual")).toContainText("Visible Items");
});

test("two terminals are wired by tapping one and then the other", async ({ site, page, fingers }) => {
  await newOVI(site);
  await addNumeric(site, fingers, { x: 100, y: 200 });
  await page.locator('#touch-bar [data-kind="block-diagram"]').tap();
  const diagram = site.ovi(NEW, "block-diagram");
  await command(page, "add").tap();
  for (const id of ["programming.numeric", "programming.numeric.increment"]) {
    const icon = `[data-id="palette.functions.${id}"]`;
    await expect(diagram.locator(icon).first()).toBeVisible();
    await fingers.tap(await middleOf(site, NEW, "block-diagram", icon));
  }
  await fingers.tap({ x: 300, y: 500 });
  await fingers.tap({ x: 60, y: 650 });
  await fingers.tap(await middleOf(site, NEW, "block-diagram", '.terminal[data-dir="out"][data-nodo="n1"]'));
  await fingers.tap(await middleOf(site, NEW, "block-diagram", '.terminal[data-dir="in"][data-nodo="n2"]'));
  await expect(diagram.locator(".tramo-zona").first()).toBeAttached();
});

test("the whole menu is behind one button, and splits the screen in two", async ({ site, page }) => {
  await newOVI(site);
  await page.locator("#whole-menu").tap();
  await page.locator(".menu-popup .opens", { hasText: "Window" }).tap();
  await page.locator('.menu-popup [data-row$=".tile-left-and-right"]').tap();
  const [panel, diagram] = [(await site.title(`${NEW} Front Panel`).boundingBox())!, (await site.title(`${NEW} Block Diagram`).boundingBox())!];
  expect(panel.y + panel.height).toBeLessThanOrEqual(diagram.y);
  expect(diagram.width).toBe(page.viewportSize()!.width);
});

test("a project is made, and its OVI opened with two taps", async ({ site, page, fingers }) => {
  await page.getByRole("button", { name: "New project" }).tap();
  const middle = async (label: string) => {
    const box = (await site.projectRow(label).locator(".pe-label").boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  await expect(site.projectRow("My Computer")).toBeVisible();
  await fingers.hold(await middle("My Computer"));
  for (const row of ["my-computer.new", "my-computer.new.vi"]) {
    const box = (await site.explorer().locator(`.item-menu[data-id$=".${row}"]`).boundingBox())!;
    await fingers.tap({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }
  await site.loaded(NEW);
  await expect(page.locator("#side")).toBeHidden();
  await page.locator("#show-files").tap();
  await expect(site.projectRow(NEW)).toBeVisible();
  const row = await middle(NEW);
  await fingers.tap(row);
  await expect(page.locator("#side")).toBeVisible();
  await fingers.tap(row);
  await expect(site.title(`${NEW} Front Panel on Untitled Project 1/My Computer`)).toBeVisible();
  await page.locator("#show-files").tap();
  await page.locator("#whole-menu").tap();
  await expect(page.locator(".menu-popup .opens", { hasText: "Project" })).toBeVisible();
});
