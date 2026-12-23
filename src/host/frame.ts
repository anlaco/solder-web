// Runs first in every frame that shows a page of Solder: it gives the page its host (`window.solder`, what Electron's
// preload gives it on the desktop) and only then brings the page in.

import { siteText, solderUrl } from "../site.ts";
import { createCanvasView } from "./canvas-view.ts";
import type { SolderWebHost } from "./connect-page.ts";
import { createTouchKeyboard } from "./touch-keyboard.ts";
import { followTreeTouches } from "./touch-tree.ts";
import { followTouches } from "./touch.ts";

/** What Solder's pages fetch from the root of their site, where the desktop's host serves it. */
const ROOT_FILES: Record<string, string> = {
  "/inventario.json": "docs/schema/inventario-labview.json",
  "/blocks.json": "docs/schema/blocks.json",
  "/properties.json": "docs/schema/properties.json",
};

/**
 * WORKAROUND: Solder's pages ask for those files by absolute addresses, which are not this site's when it hangs from a
 * folder. It goes when they are asked for relative to the page (an issue for Solder, not posted yet).
 */
function serveRootFiles(): void {
  const browserFetch = window.fetch.bind(window);
  window.fetch = (input, options) => {
    const file = typeof input === "string" ? ROOT_FILES[input] : undefined;
    return browserFetch(file ? solderUrl(file) : input, options);
  };
}

const loaded = (link: HTMLLinkElement) =>
  new Promise<void>((resolve, reject) => {
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`${link.href} could not be loaded.`));
  });

/** Brings in Solder's page: its styles first and, once they are there, its scripts, as a browser does with a file. */
async function showSolderPage(page: string): Promise<void> {
  const html = await siteText(solderUrl(`editor/${page}`));
  if (html === null) throw new Error(`Solder has no page ${page}.`);
  const source = new DOMParser().parseFromString(html, "text/html");
  document.head.append(Object.assign(document.createElement("base"), { href: solderUrl("editor/") }));
  document.body.className = source.body.className;
  const links = [...source.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((link) => document.importNode(link));
  const styled = Promise.all(links.map(loaded));
  document.head.append(...links);
  await styled;
  for (const script of source.querySelectorAll("script")) {
    document.body.append(Object.assign(document.createElement("script"), { type: script.type, src: script.getAttribute("src") }));
  }
}

const query = new URLSearchParams(location.search);
const host = await (parent as unknown as { solderWeb: Promise<SolderWebHost> }).solderWeb;
const { bridge, runPort, canvas, isTree } = host.connectPage(query, window);
serveRootFiles();
Object.assign(window, {
  solder: {
    ...bridge,
    // The page takes the port only from a message of its own window.
    ...(runPort && { run: { attach: () => window.postMessage({ solderRunPort: true }, location.origin, [runPort()]) } }),
  },
});
if (canvas) {
  const view = createCanvasView(canvas.zoom);
  canvas.attach(view);
  followTouches({ canvas: view, zoom: canvas.zoom, onTouched: createTouchKeyboard() });
}
if (isTree) followTreeTouches();
await showSolderPage(query.get("page")!);
