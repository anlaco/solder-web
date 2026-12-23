// Projects: made, filled, saved, opened again and closed, with the files they name kept as the desktop reads them.

import { exampleText, expect, test, type Site } from "./site.ts";

const EXAMPLE = "/Examples/temperature-monitor";
const BLANK = "Untitled Project 1";

async function newProject(site: Site): Promise<void> {
  await site.page.getByRole("button", { name: "New project" }).click();
  await expect(site.projectRow("My Computer")).toBeVisible();
}

async function saveProject(site: Site, path: string): Promise<void> {
  await site.menu("File", "save-project");
  await site.saveAs(path);
}

/** A project saved at `/Work/Monitor.sdproj` with the example's main OVI in it. */
async function monitorProject(site: Site): Promise<void> {
  await site.openExample("temperature-monitor", "Temperature Monitor.ovi");
  await site.closeTab("Temperature Monitor.ovi");
  await newProject(site);
  await site.projectMenu("My Computer", "my-computer.add", "my-computer.add.file");
  await site.dialog().getByLabel(`${EXAMPLE}/Temperature Monitor.ovi`).check();
  await site.answer("Add File");
  await expect(site.projectRow("Temperature Monitor.ovi")).toBeVisible();
  await saveProject(site, "/Work/Monitor");
  await expect(site.explorerTitle("Monitor.sdproj - Project Explorer")).toBeVisible();
}

test("Create Project... shows Solder's dialog and makes a blank project", async ({ site, page }) => {
  await site.gettingStarted().locator('[data-action="create-project"]').click();
  const dialog = page.frameLocator("dialog[open] iframe");
  await dialog.locator('[data-id$=".finish"]').click();
  await expect(site.explorerTitle(`${BLANK} * - Project Explorer`)).toBeVisible();
  await expect(site.dialog()).toHaveCount(0);
  await expect(site.toolbar().locator('[data-id$=".project.save-project"]')).toBeVisible();
});

test("a new OVI of a project is saved with it, and both are there after a reload", async ({ site, page }) => {
  await newProject(site);
  await site.projectMenu("My Computer", "my-computer.new", "my-computer.new.vi");
  await site.loaded("Untitled 1");
  await expect(site.title(`Untitled 1 Front Panel on ${BLANK}/My Computer`)).toBeVisible();
  await expect(site.projectRow("Untitled 1")).toBeVisible();
  // From the OVI's own menu, which acts on its project.
  await site.menu("File", "save-project");
  await expect(site.dialog()).toContainText("refers to new, unsaved files");
  await site.answer("Yes");
  await site.saveAs("/Work/OVIs/First");
  await site.saveAs("/Work/Mine");
  await expect(site.explorerTitle("Mine.sdproj - Project Explorer")).toBeVisible();
  await expect(site.title("First.ovi Front Panel on Mine.sdproj/My Computer")).toBeVisible();
  const saved = JSON.parse((await site.storedText("/Work/Mine.sdproj"))!);
  expect(JSON.stringify(saved)).toContain('"path":"OVIs/First.ovi"');
  expect(saved.window).toEqual(expect.objectContaining({ width: 374 }));

  await page.reload();
  await page.locator('[data-path="/Work/Mine.sdproj"] .link').click();
  await expect(site.explorerTitle("Mine.sdproj - Project Explorer")).toBeVisible();
  await site.projectRow("First.ovi").dblclick();
  await site.loaded("First.ovi");
  await expect(site.title("First.ovi Front Panel on Mine.sdproj/My Computer")).toBeVisible();
});

test("files are added several at once, never twice, and what they call is in Dependencies", async ({ site }) => {
  await monitorProject(site);
  expect(await site.storedText("/Work/Monitor.sdproj")).toContain("../Examples/temperature-monitor/Temperature Monitor.ovi");
  await site.projectRow("Dependencies").locator(".pe-expander").click();
  await expect(site.projectRow("Read Sensor.ovi")).toBeVisible();
  await site.projectMenu("My Computer", "my-computer.add", "my-computer.add.file");
  for (const name of ["Temperature Monitor.ovi", "Read Sensor.ovi"]) await site.dialog().getByLabel(`${EXAMPLE}/${name}`).check();
  await site.answer("Add File");
  await expect(site.dialog()).toContainText("could not be added to the project");
  await site.answer("OK");
  await expect(site.explorerTitle("Monitor.sdproj * - Project Explorer")).toBeVisible();
  await expect(site.projectRow("Read Sensor.ovi")).toHaveCount(1);
});

test("closing a project asks about its changes, and its OVIs go with it", async ({ site, page }) => {
  await monitorProject(site);
  await site.projectRow("Temperature Monitor.ovi").dblclick();
  await site.loaded("Temperature Monitor.ovi");
  await site.menu("Window", "show-project");
  await site.projectMenu("My Computer", "my-computer.new", "my-computer.new.virtual-folder");
  await site.explorer().locator(".pe-edit").press("Enter");
  const close = page.locator("#side-tabs .tab-close");
  await close.click();
  await expect(site.dialog()).toContainText("Monitor.sdproj has unsaved changes.");
  await site.answer("Cancel");
  await expect(site.tab("Temperature Monitor.ovi")).toBeVisible();
  await close.click();
  await site.answer("Don't Save");
  await expect(page.locator("#side-tabs")).toBeHidden();
  await expect(page.locator("#files")).toBeVisible();
  await expect(page.locator("#tabs .tab")).toHaveCount(0);
  expect(await site.storedText("/Work/Monitor.sdproj")).not.toContain("New Folder");
});

test("an auto-populating folder follows the workspace", async ({ site, page }) => {
  await monitorProject(site);
  await site.projectMenu("My Computer", "my-computer.add", "my-computer.add.folder-auto-populating");
  await site.dialog().getByRole("button", { name: EXAMPLE, exact: true }).click();
  await site.answer("Select");
  await site.projectRow("temperature-monitor").locator(".pe-expander").click();
  await expect(site.projectRow("Read Sensor.ovi").first()).toBeVisible();
  await page.locator('#side-tabs [data-project=""] .tab-name').click();
  await page.locator(`[data-path="${EXAMPLE}/Read Sensor.ovi"]`).getByRole("button", { name: "Delete" }).click();
  await site.answer("Delete");
  await page.locator('#side-tabs .tab-name', { hasText: "Monitor" }).click();
  // Left only as a dependency that is missing.
  await expect(site.explorer().locator('[data-kind="auto-populated-file"]', { hasText: "Read Sensor.ovi" })).toHaveCount(0);
  await expect(site.explorer().locator('[data-kind="auto-populated-file"]', { hasText: "Temperature Monitor.ovi" })).toHaveCount(1);
});

test("Rename... moves the OVI's file, and the one that is open follows it", async ({ site }) => {
  await monitorProject(site);
  await site.projectRow("Temperature Monitor.ovi").dblclick();
  await site.loaded("Temperature Monitor.ovi");
  await site.projectMenu("Temperature Monitor.ovi", "ovi-item.rename");
  await site.saveAs("/Work/Renamed");
  await expect(site.projectRow("Renamed.ovi")).toBeVisible();
  await expect(site.title("Renamed.ovi Front Panel on Monitor.sdproj/My Computer")).toBeVisible();
  expect(await site.storedText(`${EXAMPLE}/Temperature Monitor.ovi`)).toBeNull();
  expect(await site.storedText("/Work/Renamed.ovi")).toContain("../Examples/temperature-monitor/Read Sensor.ovi");
});

test("a project's unsaved work is recovered after the page goes", async ({ site, page }) => {
  await monitorProject(site);
  const before = await site.storedText("/Work/Monitor.sdproj");
  await site.projectMenu("My Computer", "my-computer.new", "my-computer.new.virtual-folder");
  await site.explorer().locator(".pe-edit").press("Enter");
  await expect(site.explorerTitle("Monitor.sdproj * - Project Explorer")).toBeVisible();
  await page.waitForTimeout(1000);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole("button", { name: "Recover" }).click();
  await expect(site.explorerTitle("Monitor.sdproj * - Project Explorer")).toBeVisible();
  await expect(site.projectRow("New Folder")).toBeVisible();
  expect(await site.storedText("/Work/Monitor.sdproj")).toBe(before);
});

test("new work does not write over what an earlier session left", async ({ site, page }) => {
  await site.newOVI("Untitled 1");
  await site.dropNumericControl("Untitled 1", { x: 300, y: 300 });
  await page.waitForTimeout(1000);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await site.newOVI("Untitled 1");
  await site.dropNumericControl("Untitled 1", { x: 300, y: 300 });
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.getByRole("button", { name: "Recover" })).toHaveCount(2);
});

test("what cannot be a project says so, and building one says it is the desktop's", async ({ site, page }) => {
  await site.upload("Bad.sdproj", exampleText("temperature-monitor/Read Sensor.ovi"));
  await page.locator('[data-path="/Bad.sdproj"] .link').click();
  await expect(site.dialog()).toContainText("The project cannot be opened.");
  await site.answer("OK");
  await newProject(site);
  await site.projectMenu("Build Specifications", "build-specifications.new", "build-specifications.new.application-exe");
  await expect(site.dialog()).toContainText("does not build applications");
  await site.answer("OK");
});
