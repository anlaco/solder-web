// OVIs run in the browser as on the desktop. The values expected are those Solder measured in LabVIEW for its examples
// (solder/examples/README.md).

import { exampleText, expect, test } from "./site.ts";

const RUN = '[data-id$=".toolbar.run"]';

test("an example runs with its subOVI and gives LabVIEW's average", async ({ site }) => {
  await site.openExample("temperature-monitor", "Temperature Monitor.ovi");
  const panel = site.ovi("Temperature Monitor.ovi", "front-panel");
  await panel.locator(RUN).click();
  // While it runs, the Front Panel's title is the OVI's name alone.
  await expect(site.title("Temperature Monitor.ovi")).toBeVisible();
  await expect(panel.locator("body")).toContainText(/20[.,]9324/, { timeout: 20_000 });
  await expect(site.title("Temperature Monitor.ovi Front Panel")).toBeVisible();
});

test("every example of Solder opens", async ({ site }) => {
  const examples = { "error-no-error": "ErrorNoError.ovi", "instrument-protocol": "Instrument Protocol.ovi", "oven-controller": "Oven Controller.ovi", "temperature-monitor": "Temperature Monitor.ovi" };
  for (const [folder, name] of Object.entries(examples)) {
    await site.openExample(folder, name);
    await expect(site.title(`${name} Block Diagram`)).toBeVisible();
  }
  await expect(site.dialog()).toHaveCount(0);
});

test("a Run is aborted", async ({ site }) => {
  await site.openExample("temperature-monitor", "Temperature Monitor.ovi");
  const panel = site.ovi("Temperature Monitor.ovi", "front-panel");
  await panel.locator(RUN).click();
  await expect(site.title("Temperature Monitor.ovi")).toBeVisible();
  await panel.locator("body").press("Control+.");
  await expect(site.title("Temperature Monitor.ovi Front Panel")).toBeVisible({ timeout: 3000 });
  await expect(panel.locator("body")).not.toContainText(/20[.,]9324/);
});

test("the error dialog of a Run shows Solder's page and its answer reaches the Run", async ({ site }) => {
  const folder = "instrument-protocol";
  const wrongCommand = exampleText(`${folder}/Instrument Protocol.ovi`).replaceAll("MEAS:VOLT?", "FOO");
  for (const name of ["Simulated Instrument.ovi", "Parse Reply.ovi"]) await site.upload(name, exampleText(`${folder}/${name}`));
  await site.upload("Wrong Command.ovi", wrongCommand);
  await site.openFile("/Wrong Command.ovi");
  await site.ovi("Wrong Command.ovi", "front-panel").locator(RUN).click();
  const dialog = site.dialog().frameLocator("iframe");
  await expect(dialog.locator("body")).toContainText("Error 85");
  await dialog.locator("button[data-boton]").first().click();
  await expect(site.dialog()).toHaveCount(0);
  await expect(site.title("Wrong Command.ovi Front Panel")).toBeVisible();
});

test("an OVI that needs what a browser lacks says so before it runs", async ({ site }) => {
  const usesFiles = JSON.stringify({ solder: 14, "front-panel": [], "block-diagram": { nodes: [{ name: "write-to-text-file_1", type: "write-to-text-file" }, { name: "str-const_1", type: "str-const", config: { default: "text" } }], wires: [{ from: "str-const_1.result", to: "write-to-text-file_1.text" }], structures: [] } });
  await site.upload("Files.ovi", usesFiles);
  await site.openFile("/Files.ovi");
  await site.ovi("Files.ovi", "front-panel").locator(RUN).click();
  await expect(site.dialog()).toContainText("Files.ovi uses what this browser cannot give it.");
  await site.answer("Cancel");
  await expect(site.title("Files.ovi Front Panel")).toBeVisible();
});
