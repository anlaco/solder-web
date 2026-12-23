// Keeps the whole site in the browser, so that it opens with no connection. Every file comes from one build: a page never
// gets some files of one version and some of another. The build writes this file at the root of the site, with SITE_FILES
// before it: the hash of each file, by its path. It is no module, and imports nothing.

declare const SITE_FILES: Record<string, string>;

/** What this file uses of a service worker's scope, whose types cannot live beside a page's. */
interface WorkerScope {
  registration: { scope: string };
  skipWaiting(): Promise<void>;
  addEventListener(type: "install" | "activate", listener: (event: { waitUntil(work: Promise<unknown>): void }) => void): void;
  addEventListener(type: "fetch", listener: (event: { request: Request; respondWith(answer: Promise<Response>): void }) => void): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}
const worker = globalThis as unknown as WorkerScope;

/** Other sites of the same address have caches too: only those with this name are ours. */
const CACHE_PREFIX = "solder-web-files-";
const DOWNLOADS_AT_ONCE = 12;

const hexOf = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const hashOf = async (bytes: BufferSource) => hexOf(await crypto.subtle.digest("SHA-256", bytes));
const cacheName = async () => CACHE_PREFIX + (await hashOf(new TextEncoder().encode(JSON.stringify(SITE_FILES))));
const addressOf = (file: string) => new URL(file.split("/").map(encodeURIComponent).join("/"), worker.registration.scope).href;

/** The file of the site a request asks for, or null when it is none of those kept. */
function fileOf(request: Request): string | null {
  const { origin, pathname } = new URL(request.url);
  const scope = new URL(worker.registration.scope);
  if (request.method !== "GET" || origin !== scope.origin || !pathname.startsWith(scope.pathname)) return null;
  const file = decodeURIComponent(pathname.slice(scope.pathname.length)) || "index.html";
  return Object.hasOwn(SITE_FILES, file) ? file : null;
}

/** Downloads a file past the browser's own cache; while a new version is being published it may still be the old one. */
async function download(cache: Cache, file: string): Promise<void> {
  const response = await fetch(addressOf(file), { cache: "reload" });
  if (!response.ok) throw new Error(`${file} could not be downloaded: ${response.status}.`);
  if ((await hashOf(await response.clone().arrayBuffer())) !== SITE_FILES[file]) throw new Error(`${file} is of another version.`);
  await cache.put(addressOf(file), response);
}

/** All or nothing: with one file missing the version is not installed, and the browser tries again later. */
async function install(): Promise<void> {
  const cache = await caches.open(await cacheName());
  const waiting = Object.keys(SITE_FILES);
  const downloadNext = async () => {
    for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
      if (!(await cache.match(addressOf(file)))) await download(cache, file);
    }
  };
  await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, downloadNext));
}

async function deleteOldVersions(): Promise<void> {
  const current = await cacheName();
  const old = (await caches.keys()).filter((name) => name.startsWith(CACHE_PREFIX) && name !== current);
  await Promise.all(old.map((name) => caches.delete(name)));
}

/** A browser short of space may have dropped the cache: the network is asked then. */
async function answer(request: Request, file: string): Promise<Response> {
  const cache = await caches.open(await cacheName());
  return (await cache.match(addressOf(file))) ?? fetch(request);
}

worker.addEventListener("install", (event) => event.waitUntil(install()));
worker.addEventListener("activate", (event) => event.waitUntil(deleteOldVersions()));
worker.addEventListener("fetch", (event) => {
  const file = fileOf(event.request);
  if (file !== null) event.respondWith(answer(event.request, file));
});
// The new version waits until no page uses the old one, or until the page says that it may come (src/shell/app-install.ts).
worker.addEventListener("message", ({ data }) => data === "use-this-version" && void worker.skipWaiting());
