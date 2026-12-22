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
served without the COOP and COEP headers, as on GitHub Pages. The first ones check that the modules declared in
`solder-boundary.json` load there; opening, editing, saving and running an OVI come with the page.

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

**Unverified:** Safari; Firefox with the release; GitHub Pages itself; opening, editing, saving and debugging;
the speed against the desktop.
