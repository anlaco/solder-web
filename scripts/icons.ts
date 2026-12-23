// Draws, from Solder's icon, the sizes and shapes that phones ask for and Solder does not have. Run by hand when that
// icon changes (its hash is in solder-boundary.json): node scripts/icons.ts

import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(import.meta.dirname, "..");
/** The ground of Solder's icon, carried to the edges where the system cuts the shape itself. */
const GROUND = "#1d2733";
/** `share`: how much of the image the drawing takes. A maskable icon may lose all but a circle of 80 %. */
const ICONS = [
  { file: "icon-192.png", size: 192, share: 1, ground: "transparent" },
  { file: "maskable-512.png", size: 512, share: 0.8, ground: GROUND },
  { file: "apple-touch-180.png", size: 180, share: 0.94, ground: GROUND },
];

const drawing = (await readFile(path.join(ROOT, "solder/build/icon.svg"))).toString("base64");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
for (const { file, size, share, ground } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:${ground}"><img style="width:${share * 100}%" src="data:image/svg+xml;base64,${drawing}">`);
  await page.locator("img").evaluate((image: HTMLImageElement) => image.decode());
  await page.screenshot({ path: path.join(ROOT, "icons", file), omitBackground: true });
}
await browser.close();
