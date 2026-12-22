// A static server as limited as GitHub Pages: it sends no COOP or COEP headers, so its pages are not isolated. It
// serves Solder's files from the submodule, deleting TypeScript's types on the way and writing nothing there.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";

const SOLDER = path.resolve(import.meta.dirname, "../../solder");
const BLANK_PAGE = "<!doctype html><title>Blank</title>";
const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".ts": "text/javascript",
  ".wasm": "application/wasm",
};

async function solderFile(pathname: string): Promise<string | Buffer> {
  const file = path.join(SOLDER, decodeURIComponent(pathname));
  if (!file.startsWith(SOLDER + path.sep)) throw new Error(`${pathname} is outside Solder`);
  const content = await readFile(file);
  return file.endsWith(".ts") ? stripTypeScriptTypes(content.toString("utf8")) : content;
}

/** Starts the server on a free port: "/" is a blank page, and the other paths are Solder's files. */
export async function startPlainServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    try {
      const body = pathname === "/" ? BLANK_PAGE : await solderFile(pathname);
      const type = pathname === "/" ? "text/html" : CONTENT_TYPES[path.extname(pathname)];
      response.writeHead(200, { "Content-Type": type ?? "application/octet-stream" }).end(body);
    } catch (error) {
      response.writeHead(404, { "Content-Type": "text/plain" }).end(String(error));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
