// The site as an app: it can be installed, opens with no connection, and keeps to the version of the web.

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { startStaticServer } from "../../scripts/static-server.ts";
import { expect, Site, test as base } from "./site.ts";

const BUILT = path.resolve(import.meta.dirname, "../../dist");
const MONITOR = "Temperature Monitor.ovi";

interface OwnSite {
  site: Site;
  /** Publishes another version of the site, which differs in its title. */
  publish(title: string, options?: { broken?: boolean }): Promise<void>;
  /** Stops the server, as when there is no connection. */
  disconnect(): Promise<void>;
}

/** A copy of the site with a server of its own, which a test may change and stop. */
const test = base.extend<{ own: OwnSite }>({
  serviceWorkers: "allow",
  own: async ({ page }, use) => {
    const folder = mkdtempSync(path.join(tmpdir(), "solder-web-site-"));
    cpSync(BUILT, folder, { recursive: true });
    const server = await startStaticServer(folder);
    let isOn = true;
    const disconnect = async () => {
      if (isOn) await server.close();
      isOn = false;
    };
    const publish: OwnSite["publish"] = async (title, { broken = false } = {}) => {
      const [index, worker] = ["index.html", "service-worker.js"].map((file) => path.join(folder, file));
      const html = readFileSync(index!, "utf8").replace(/content="Solder,[^"]*"/, `content="Solder, ${title}"`);
      writeFileSync(index!, html);
      const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(html))).toString("hex");
      writeFileSync(worker!, readFileSync(worker!, "utf8").replace(/"index\.html":"\w+"/, `"index.html":"${broken ? "0".repeat(64) : hash}"`));
    };
    await use({ site: new Site(page, server.url), publish, disconnect });
    await disconnect();
    rmSync(folder, { recursive: true });
  },
});

const isKept = (page: Page) => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state === "activated" || new Promise((resolve) => setTimeout(() => resolve(false), 100)));
const description = (page: Page) => page.locator('meta[name="description"]').getAttribute("content");
/** The person comes back to the app, which has been open all along. */
const comeBack = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));

test("with no connection it opens, and an example is opened, run and saved", async ({ own: { site, disconnect }, page }) => {
  await site.start();
  await expect.poll(() => isKept(page), { timeout: 30_000 }).toBe(true);
  await disconnect();
  await page.reload();
  await site.openExample("temperature-monitor", MONITOR);
  await site.toolbar().locator('[data-id$=".toolbar.run"]').click();
  await expect(site.ovi(MONITOR, "front-panel").locator("body")).toContainText(/20[.,]9324/, { timeout: 20_000 });
  expect(await site.storedText(`/Examples/temperature-monitor/${MONITOR}`)).not.toBeNull();
});

/** The site open with its version one kept and in use. */
async function openKept(site: Site, page: Page): Promise<void> {
  await site.start();
  await expect.poll(() => isKept(page), { timeout: 30_000 }).toBe(true);
  await page.reload();
  await site.gettingStarted().locator(".menu").first().waitFor();
}
const isVersionTwo = (page: Page) => expect.poll(() => description(page).catch(() => null), { timeout: 20_000 }).toContain("version two");

for (const [moment, act] of Object.entries({ "when it is opened": (page: Page) => page.reload(), "when the person comes back to it": comeBack })) {
  test(`with no OVI open the app takes the web's new version by itself ${moment}`, async ({ own: { site, publish }, page }) => {
    await openKept(site, page);
    await publish("version two");
    await act(page);
    await isVersionTwo(page);
    await expect(page.locator("#update")).toBeHidden();
    // Of the version before nothing is left.
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(1);
  });
}

test("with an OVI open the new version waits, and never takes unsaved work with it", async ({ own: { site, publish }, page }) => {
  await openKept(site, page);
  await site.newOVI("Untitled 1");
  await site.dropNumericControl("Untitled 1", { x: 300, y: 300 });
  await expect(site.tab("Untitled 1")).toContainText("*");
  await publish("version two");
  await comeBack(page);
  await expect(page.locator("#update")).toBeVisible({ timeout: 20_000 });
  expect(await description(page)).not.toContain("version two");
  await page.locator("#update").getByRole("button", { name: "Update" }).click();
  await expect(site.dialog()).toContainText("unsaved changes");
  await site.answer("OK");
  await expect(site.tab("Untitled 1")).toContainText("*");
  await site.menu("File", "save");
  await site.saveAs("/Kept.ovi");
  await expect(site.tab("Kept.ovi")).not.toContainText("*");
  await page.locator("#update").getByRole("button", { name: "Update" }).click();
  await isVersionTwo(page);
  expect(await site.storedText("/Kept.ovi")).not.toBeNull();
});

test("with only a project open the new version waits too, and never takes its unsaved work", async ({ own: { site, publish }, page }) => {
  await openKept(site, page);
  await page.getByRole("button", { name: "New project" }).click();
  await site.projectMenu("My Computer", "my-computer.new", "my-computer.new.virtual-folder");
  await site.explorer().locator(".pe-edit").fill("Kept");
  await site.explorer().locator(".pe-edit").press("Enter");
  await expect(site.projectRow("Kept")).toBeVisible();
  await publish("version two");
  await comeBack(page);
  await expect(page.locator("#update")).toBeVisible({ timeout: 20_000 });
  await page.locator("#update").getByRole("button", { name: "Update" }).click();
  await expect(site.dialog()).toContainText("unsaved changes");
  await site.answer("OK");
  await expect(site.projectRow("Kept")).toBeVisible();
  expect(await description(page)).not.toContain("version two");
});

test("a version with a file of another one is not installed", async ({ own: { site, publish }, page }) => {
  await site.start();
  await expect.poll(() => isKept(page), { timeout: 30_000 }).toBe(true);
  await page.reload();
  await publish("half published", { broken: true });
  // What the browser says when its install fails differs; that the version is thrown away does not.
  const state = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const found = new Promise<ServiceWorker>((resolve) => registration.addEventListener("updatefound", () => resolve(registration.installing!)));
    await registration.update().catch(() => {});
    const installing = await found;
    while (installing.state === "installing") await new Promise((resolve) => setTimeout(resolve, 50));
    return installing.state;
  });
  expect(state).toBe("redundant");
  await expect(page.locator("#update")).toBeHidden();
});

test("Chrome finds nothing that keeps it from being installed", async ({ own: { site }, page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium says it.");
  await site.start();
  await expect.poll(() => isKept(page), { timeout: 30_000 }).toBe(true);
  const protocol = await page.context().newCDPSession(page);
  const { errors } = await protocol.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  const { installabilityErrors } = await protocol.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== "in-incognito")).toEqual([]);
  const icons = await page.evaluate(async () => {
    const address = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
    const manifest: { icons: { type: string; src: string; sizes: string }[] } = await (await fetch(address)).json();
    return Promise.all(manifest.icons.filter(({ type }) => type === "image/png").map(async ({ src, sizes }) => {
      const image = await createImageBitmap(await (await fetch(new URL(src, address))).blob());
      return `${image.width}x${image.height}` === sizes;
    }));
  });
  expect(icons).toEqual([true, true, true]);
});
