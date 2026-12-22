// The windows behave as on the desktop, and the OVIs open share what they share there.

import { expect, test } from "./site.ts";

const MONITOR = "Temperature Monitor.ovi";
const SENSOR = "Read Sensor.ovi";
const active = (title: string) => `.window.active:has-text("${title}")`;

test("Ctrl+E goes from a window to the other, closing the diagram hides it, and Tile shows both", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await expect(page.locator(active(`${MONITOR} Front Panel`))).toBeVisible();
  await site.ovi(MONITOR, "front-panel").locator("body").press("Control+e");
  await expect(page.locator(active(`${MONITOR} Block Diagram`))).toBeVisible();
  await site.window(`${MONITOR} Block Diagram`).locator('[data-window-button="close"]').click();
  await expect(site.title(`${MONITOR} Block Diagram`)).toHaveCount(0);
  await site.menu(MONITOR, "front-panel", "Window", "tile-left-and-right");
  const boxes = await Promise.all(["Front Panel", "Block Diagram"].map((kind) => site.window(`${MONITOR} ${kind}`).boundingBox()));
  expect(boxes[0]!.x + boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x);
});

test("a window is moved by its title bar, resized by its edges and saved where it is", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  const panel = site.window(`${MONITOR} Front Panel`);
  const before = (await panel.boundingBox())!;
  const drag = async (from: { x: number; y: number }, by: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 5 });
    await page.mouse.up();
  };
  await drag({ x: before.x + 300, y: before.y + 12 }, { x: -120, y: -60 });
  expect(await panel.boundingBox()).toMatchObject({ x: before.x - 120, y: before.y - 60, width: before.width, height: before.height });
  await drag({ x: before.x - 120 + before.width - 1, y: before.y + 200 }, { x: -200, y: 0 });
  const after = (await panel.boundingBox())!;
  expect(after.width).toBe(before.width - 200);
  await site.ovi(MONITOR, "front-panel").locator("body").press("Control+s");
  await expect.poll(async () => JSON.parse((await site.storedText(`/Examples/temperature-monitor/${MONITOR}`))!).layout?.windows?.["front-panel"]).toMatchObject({ x: after.x, y: after.y, width: after.width, height: after.height });
});

test("a window left outside when the browser's gets smaller comes back into the page", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await page.setViewportSize({ width: 560, height: 500 });
  await expect.poll(async () => (await site.window(`${MONITOR} Front Panel`).boundingBox())!.x).toBeLessThan(500);
});

test("a caller sees its subOVI's unsaved changes, and copies reach the other OVIs", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await site.openFile(`/Examples/temperature-monitor/${SENSOR}`);
  await site.dropNumericControl(SENSOR, { x: 700, y: 480 });
  await expect(site.title(`${SENSOR} Front Panel *`)).toBeVisible();
  // What the caller's windows read is what the host gives them.
  const seen = await page.evaluate(async (key) => {
    const frame = [...document.querySelectorAll("iframe")].find((candidate) => candidate.title.startsWith("Temperature Monitor.ovi Front"))!;
    const { texts } = await (frame.contentWindow as any).solder.textosDeOVI(key);
    return JSON.parse(texts[key])["front-panel"].length;
  }, `/Examples/temperature-monitor/${SENSOR}`);
  expect(seen).toBe(JSON.parse((await site.storedText(`/Examples/temperature-monitor/${SENSOR}`))!)["front-panel"].length + 1);

  const sensor = site.ovi(SENSOR, "front-panel").locator("body");
  await sensor.press("Control+a");
  await sensor.press("Control+c");
  await site.menu(SENSOR, "front-panel", "File", "new-vi");
  await site.loaded("Untitled 1");
  await site.ovi("Untitled 1", "front-panel").locator("body").press("Control+v");
  await expect(site.title("Untitled 1 Front Panel *")).toBeVisible();
});

test("a subOVI is chosen among the workspace's files and placed on the diagram", async ({ site }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await site.menu(MONITOR, "front-panel", "File", "new-vi");
  await site.loaded("Untitled 1");
  await site.ovi("Untitled 1", "front-panel").locator("body").press("Control+e");
  const diagram = site.ovi("Untitled 1", "block-diagram");
  await diagram.locator("body").click({ button: "right", position: { x: 300, y: 300 } });
  await diagram.locator('[data-id="palette.functions.select-a-vi"]').click();
  await site.dialog().getByRole("button", { name: SENSOR }).click();
  await site.answer("Open");
  await diagram.locator("body").click({ position: { x: 300, y: 300 } });
  await expect(site.title("Untitled 1 Block Diagram *")).toBeVisible();
  await diagram.locator("body").press("Control+s");
  await site.saveAs("/Examples/Caller.ovi");
  await expect(site.title("Caller.ovi Block Diagram")).toBeVisible();
  expect(await site.storedText("/Examples/Caller.ovi")).toContain('"temperature-monitor/Read Sensor.ovi"');
});

test("what the web version does not have says why", async ({ site }) => {
  await site.gettingStarted().locator('[data-action="create-project"]').click();
  await expect(site.dialog()).toContainText("Projects are not in the web version yet");
  await site.answer("OK");
});
