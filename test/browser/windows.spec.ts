// The windows behave as on the desktop, and the OVIs open share what they share there.

import { exampleText, expect, test } from "./site.ts";

const MONITOR = "Temperature Monitor.ovi";
const SENSOR = "Read Sensor.ovi";

test("Ctrl+E goes from a window to the other, the split shows both, and closing the diagram hides it", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  const [panel, diagram] = [site.title(`${MONITOR} Front Panel`), site.title(`${MONITOR} Block Diagram`)];
  await expect(panel).toBeVisible();
  await expect(diagram).toBeHidden();
  await site.ovi(MONITOR, "front-panel").locator("body").press("Control+e");
  await expect(diagram).toBeVisible();
  await expect(panel).toBeHidden();
  await site.menu("Window", "tile-left-and-right");
  await expect(panel).toBeVisible();
  const boxes = await Promise.all([panel, diagram].map((window) => window.boundingBox()));
  expect(boxes[0]!.x + boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x);
  await site.menu("File", "close");
  await expect(diagram).toBeHidden();
  await expect(panel).toBeVisible();
  await page.click('#tabs [data-kind="block-diagram"]');
  await expect(diagram).toBeVisible();
});

test("the menus and the toolbar are those of the window in view, and its page gets the keyboard back", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await expect(site.toolbar().locator('[data-id="window.front-panel.toolbar.run"]')).toBeVisible();
  await page.click('#tabs [data-kind="block-diagram"]');
  await expect(site.toolbar().locator('[data-id="window.block-diagram.toolbar.run"]')).toBeVisible();
  await expect(page.locator('[data-menu="window.block-diagram.menu.edit"]')).toBeVisible();
  // The menu acts on the diagram, and the key that follows reaches it with no click between them.
  await site.menu("Edit", "select-all");
  await page.keyboard.press("Delete");
  await expect(site.tab(MONITOR)).toContainText("*");
  await site.menu("Edit", "undo");
  await expect(site.tab(MONITOR)).not.toContainText("*");
});

test("a menu is used with the keyboard, and Esc gives the keyboard back to the page", async ({ site, page }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await page.click('[data-menu$=".menu.file"]');
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('.menu-popup [data-row$=".edit.select-all"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".menu-popup")).toHaveCount(0);
  await page.keyboard.press("Control+e");
  await expect(site.title(`${MONITOR} Block Diagram`)).toBeVisible();
});

test("the splitters share out the page, and it is remembered", async ({ site, page }) => {
  const files = page.locator("#files");
  const before = (await files.boundingBox())!;
  const splitter = (await page.locator("#files-splitter").boundingBox())!;
  await page.mouse.move(splitter.x + 2, 400);
  await page.mouse.down();
  await page.mouse.move(splitter.x + 82, 400, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await files.boundingBox())!.width).toBe(before.width + 80);
  await page.reload();
  await expect.poll(async () => (await files.boundingBox())!.width).toBe(before.width + 80);
  await page.click("#show-files");
  await expect(files).toBeHidden();
});

test("a save keeps the places the desktop gave the windows", async ({ site }) => {
  const places = { "front-panel": { x: 11, y: 22, width: 700, height: 500 }, "block-diagram": { x: 33, y: 44, width: 800, height: 600 } };
  const placed = { ...JSON.parse(exampleText("temperature-monitor/Read Sensor.ovi")), layout: { windows: places } };
  await site.upload("Placed.ovi", JSON.stringify(placed));
  await site.openFile("/Placed.ovi");
  await site.dropNumericControl("Placed.ovi", { x: 700, y: 480 });
  await site.ovi("Placed.ovi", "front-panel").locator("body").press("Control+s");
  await expect(site.tab("Placed.ovi")).not.toContainText("*");
  expect(JSON.parse((await site.storedText("/Placed.ovi"))!).layout.windows).toEqual(places);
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
  await site.menu("File", "new-vi");
  await site.loaded("Untitled 1");
  await site.ovi("Untitled 1", "front-panel").locator("body").press("Control+v");
  await expect(site.title("Untitled 1 Front Panel *")).toBeVisible();
});

test("a subOVI is chosen among the workspace's files and placed on the diagram", async ({ site }) => {
  await site.openExample("temperature-monitor", MONITOR);
  await site.menu("File", "new-vi");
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

test("what the web version does not have says why", async ({ site, page }) => {
  await site.gettingStarted().locator('[data-action="create-project"]').click();
  await expect(site.dialog()).toContainText("Projects are not in the web version yet");
  await site.answer("OK");
  // In the menus it is greyed as well, and says why when it is chosen all the same.
  await site.newOVI("Untitled 1");
  await page.click('[data-menu$=".menu.tools"]');
  const options = page.locator('.menu-popup [data-row$=".options"]');
  await expect(options).toHaveAttribute("aria-disabled", "true");
  await options.click({ force: true });
  await expect(site.dialog()).toContainText("The web version has no options yet");
});
