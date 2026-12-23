// A static server as limited as GitHub Pages: the site hangs from a folder, not from the root; there are no COOP or
// COEP headers, so no page is isolated; and a `.ts` goes out as video, as its MIME table says.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

/** Where the site hangs, as a project's page does on GitHub Pages. */
const SITE_PATH = "/solder-web/";
const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".ts": "video/mp2t",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".ttf": "font/ttf",
};

function fileOf(folder: string, pathname: string): string {
  const route = decodeURIComponent(pathname);
  if (!route.startsWith(SITE_PATH)) throw new Error(`${route} is outside the site`);
  const file = path.join(folder, route.slice(SITE_PATH.length) || "index.html");
  if (!file.startsWith(folder + path.sep)) throw new Error(`${route} is outside the site`);
  return file;
}

/** Serves `folder` on this computer only, on `port` (0: any free one). */
export async function startStaticServer(folder: string, port = 0): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer(async (request, response) => {
    try {
      const file = fileOf(folder, new URL(request.url ?? "/", "http://localhost").pathname);
      const body = await readFile(file);
      response.writeHead(200, { "Content-Type": CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-cache" }).end(body);
    } catch (error) {
      response.writeHead(404, { "Content-Type": "text/plain" }).end(String(error));
    }
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${SITE_PATH}`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeAllConnections();
    }),
  };
}
