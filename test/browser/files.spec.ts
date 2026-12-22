// A person's OVIs: made, saved, opened again, brought in and taken home, and never lost.

import { readFileSync } from "node:fs";
import { exampleText, expect, test } from "./site.ts";

const NEW = "Untitled 1";
const PLACE = { x: 300, y: 300 };

test("a new OVI is edited, saved and opened again after a reload", async ({ site, page }) => {
  await site.newOVI(NEW);
  await site.dropNumericControl(NEW, PLACE);
  await expect(site.title(`${NEW} Front Panel *`)).toBeVisible();
  await site.ovi(NEW, "front-panel").locator("body").press("Control+s");
  await site.saveAs("/Mine/First");
  await expect(site.title("First.ovi Front Panel")).toBeVisible();
  await expect(site.title("First.ovi Block Diagram")).toBeVisible();
  const saved = JSON.parse((await site.storedText("/Mine/First.ovi"))!);
  expect(saved["front-panel"]).toHaveLength(1);
  expect(Object.keys(saved.layout.windows).sort()).toEqual(["block-diagram", "front-panel"]);

  await page.reload();
  await expect(site.gettingStarted().locator('[data-path="/Mine/First.ovi"]')).toBeVisible();
  await site.gettingStarted().locator('[data-path="/Mine/First.ovi"]').click();
  await site.loaded("First.ovi");
  await expect(site.title("First.ovi Front Panel")).toBeVisible();
});

test("unsaved work is recovered after the page goes, and only Save writes the file", async ({ site, page }) => {
  await site.openExample("error-no-error", "ErrorNoError.ovi");
  const filePath = "/Examples/error-no-error/ErrorNoError.ovi";
  const before = await site.storedText(filePath);
  await site.dropNumericControl("ErrorNoError.ovi", { x: 700, y: 480 });
  await expect(site.title("ErrorNoError.ovi Front Panel *")).toBeVisible();
  await page.waitForTimeout(1000);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole("button", { name: "Recover" }).click();
  await site.loaded("ErrorNoError.ovi");
  await expect(site.title("ErrorNoError.ovi Front Panel *")).toBeVisible();
  expect(await site.storedText(filePath)).toBe(before);
  await site.ovi("ErrorNoError.ovi", "front-panel").locator("body").press("Control+s");
  await expect(site.title("ErrorNoError.ovi Front Panel")).toBeVisible();
  const objects = (text: string | null) => JSON.parse(text!)["front-panel"].length;
  expect(objects(await site.storedText(filePath))).toBe(objects(before) + 1);
});

test("closing with unsaved changes asks: Cancel keeps it, Don't Save drops it, Save saves it", async ({ site }) => {
  await site.newOVI(NEW);
  await site.dropNumericControl(NEW, PLACE);
  const close = () => site.window(`${NEW} Front Panel`).locator('[data-window-button="close"]').click();
  await close();
  await expect(site.dialog()).toContainText("Untitled 1 has unsaved changes.");
  await site.answer("Cancel");
  await expect(site.title(`${NEW} Front Panel *`)).toBeVisible();
  await close();
  await site.answer("Save");
  await site.saveAs("/Kept.ovi");
  // Closed only once it is saved; and with no OVI open, Getting Started comes back.
  await expect(site.title("Solder")).toBeVisible();
  await expect(site.window(NEW)).toHaveCount(0);
  expect(await site.storedText("/Kept.ovi")).not.toBeNull();

  await site.newOVI("Untitled 2");
  await site.dropNumericControl("Untitled 2", PLACE);
  await site.window("Untitled 2 Front Panel").locator('[data-window-button="close"]').click();
  await site.answer("Don't Save");
  await expect(site.title("Solder")).toBeVisible();
});

test("Save As moves the paths of its subOVIs with it, and never replaces a file unasked", async ({ site }) => {
  const name = "Temperature Monitor.ovi";
  await site.openExample("temperature-monitor", name);
  await site.menu(name, "front-panel", "File", "save-as");
  await site.saveAs("/Moved/Monitor.ovi");
  await site.loaded("Monitor.ovi");
  await expect(site.title("Monitor.ovi Front Panel")).toBeVisible();
  expect(await site.storedText("/Moved/Monitor.ovi")).toContain("../Examples/temperature-monitor/Read Sensor.ovi");
  await site.menu("Monitor.ovi", "front-panel", "File", "save-as");
  await site.saveAs("/Examples/temperature-monitor/Read Sensor.ovi");
  await expect(site.dialog()).toContainText("already exists");
  await site.answer("Cancel");
  await expect(site.title("Monitor.ovi Front Panel")).toBeVisible();
});

test("files come in and go out as they are, one by one and all in a ZIP", async ({ site, page }) => {
  const text = exampleText("temperature-monitor/Read Sensor.ovi");
  await site.upload("Read Sensor.ovi", text);
  expect(await site.storedText("/Read Sensor.ovi")).toBe(text);
  const download = async (button: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button, exact: true }).click()]);
    return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
  };
  const one = await download("Download");
  expect([one.name, one.bytes.toString("utf8")]).toEqual(["Read Sensor.ovi", text]);
  const all = await download("Download all (.zip)");
  expect(all.name).toBe("solder-web.zip");
  expect(all.bytes.includes(Buffer.from(text))).toBe(true);
});

test("a file is deleted only after asking, and never while it is open", async ({ site, page }) => {
  await site.upload("Read Sensor.ovi", exampleText("temperature-monitor/Read Sensor.ovi"));
  await page.getByRole("button", { name: "Delete" }).click();
  await site.answer("Cancel");
  await site.openFile("/Read Sensor.ovi");
  await page.click("#show-workspace");
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(site.dialog()).toContainText("is open. Close it first.");
  await site.answer("OK");
  await page.locator(".window-list").getByRole("button", { name: "Read Sensor.ovi Front Panel" }).click();
  await site.window("Read Sensor.ovi Front Panel").locator('[data-window-button="close"]').click();
  await page.click("#show-workspace");
  await page.getByRole("button", { name: "Delete" }).click();
  await site.answer("Delete");
  await expect(page.locator('[data-path="/Read Sensor.ovi"]')).toHaveCount(0);
  expect(await site.storedText("/Read Sensor.ovi")).toBeNull();
});

test("a second tab does not open the workspace the first one has", async ({ site, context }) => {
  const second = await context.newPage();
  await second.goto(site.url);
  await expect(second.locator("#notice")).toContainText("open in another tab");
});
