# Decisions

## 1. A repository of its own, isolated from Solder (2026-12-22)

Accepted by the developer. Solder stays a desktop project that does not work with the web in mind; this one adapts it,
and shows on the way how well built Solder is. Solder is a read-only submodule fixed at a release, starting with
`v0.17.1-beta`; needs go to it as GitHub issues; `solder-boundary.json` declares everything used and `npm test` guards
it. Rejected: the web version inside Solder's repository (it would make every change of Solder think of the web), and a
copy of Solder's code (two Solders that drift apart).

## 2. Playwright for the browser tests (2026-12-22)

Accepted by the developer. `@playwright/test` is a development dependency only: nothing of it reaches the page. It
drives Chromium and Firefox, the two browsers a new release of Solder is tried in. The tests are in `test/browser/`
and run with `npm run test:browser`, apart from `npm test`, which stays fast and needs nothing installed. They are
served as GitHub Pages would: from a folder, without the COOP and COEP headers, and with its content types.

## 3. The first version, 0.1.0-beta (2026-12-22)

Accepted by the developer: the scope, that OVIs are kept in the browser, and that it must look like the desktop.

- **Scope:** open the examples, make, edit, save and run OVIs, subOVIs included. Projects, making type definitions,
  polymorphic OVIs, globals, files, VISA and libraries come later and say so when they are asked for.
- **Versions:** Solder Web has its own; the page shows it with Solder's. It starts on Solder `v0.18.0-beta`.
- **It looks like the desktop:** Solder's own Getting Started window and the two windows of each OVI, floating in the
  page where Solder places them, with Solder's titles, questions and theme. The one window of ours is **Workspace**: the
  files, the examples and what a browser cannot do.
- **Files:** a workspace in IndexedDB, with absolute paths, so that an OVI finds its subOVIs as on a disk; files and
  folders are uploaded, and downloaded one by one or in a ZIP. Real folders of the disk (Chrome and Edge only) are for
  later. Unsaved work is kept as a draft and offered at the next start; only Save writes the file. One tab at a time has
  the workspace.
- **Solder's rules are used, not written again:** the pure modules of its `editor/electron/` (the registry of open OVIs,
  the save questions, the windows' places) are imported. One asks Node for a path's last name, so the build points
  `node:path` at `src/host/node-path.ts`.
- **Build:** each file on its own, types deleted. No bundler: Solder starts its workers by their address. A `.ts` is
  served as `.ts.js`, since GitHub Pages sends `.ts` as video.

Decided while building it, not asked about:

- Closing a subOVI with unsaved changes while a caller is open asks Save, Don't Save or Cancel; the desktop's Defer
  Decision is not here.
- Rows of Solder's menus and palettes that the web does not have look available and say why when they are used. To grey
  them, the inventory Solder serves would have to be changed here, which the isolation forbids.

- Publishing is a button, not a push: the workflow `site.yml` tries every push in both browsers, and publishes `main` on
  GitHub Pages only when it is run by hand.

**Needs of Solder, not posted yet:** its pages ask for `/inventario.json`, `/blocks.json` and `/properties.json` by
absolute addresses, which fails when the site hangs from a folder (worked around in `src/host/frame.ts`); a host cannot
say which functions it lacks; `ovi-registry.mjs` says it is pure and imports `node:path`.

**Published** on 2026-12-22 at <https://anlaco.com/solder-web/>, tried there in Chromium and Firefox: an example opened, run and saved.

**Unverified:** Safari; a touch screen; how large a workspace a
browser takes; debugging (breakpoints, single stepping); the speed against the desktop.

## The trial behind it (2026-12-22)

A throwaway page of about 40 lines, not kept, ran Solder's own editor in a plain browser, with a stand-in for
`window.solder` (what `editor/electron/preload.cjs` gives the pages). Solder's `Temperature Monitor.ovi` was opened,
compiled and run with its subOVI: 100 samples, ended with no error.

| Solder | Browser | Isolated page, threads | Not isolated, one thread |
|---|---|---|---|
| `v0.17.1-beta` | Chrome 159 | works | works |
| `main` at `0544de4` | Firefox 162 | works | works |

How it was put together:

- A page holds the run service (`createRunService`), with an engine registered as `v8` (`registerEngine`) whose
  connection is a `Worker` on `editor/src/window/run-worker.mjs`. The Front Panel and the Block Diagram are two
  same-origin iframes of `editor/index.html`; each asks for its port (`run.attach`), served by `serveHolderOnPort`.
- With threads, the `run` message carries `poolPorts` from `createBrowserPool`. Without isolation it carries none:
  sending ports there fails, since a `SharedArrayBuffer` cannot be passed.
- TypeScript files need their types deleted before they are served, and the pages fetch `/inventario.json`,
  `/blocks.json` and `/properties.json` from the root.

What the trial left unverified is now in decision 3.
