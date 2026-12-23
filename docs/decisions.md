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
- (Changed by decision 4 for the menu bar.) Rows of Solder's menus and palettes that the web does not have look
  available and say why when they are used. To grey them, the inventory Solder serves would have to be changed here,
  which the isolation forbids.

- Publishing is a button, not a push: the workflow `site.yml` tries every push in both browsers, and publishes `main` on
  GitHub Pages only when it is run by hand.

**Needs of Solder, not posted yet:** its pages ask for `/inventario.json`, `/blocks.json` and `/properties.json` by
absolute addresses, which fails when the site hangs from a folder (worked around in `src/host/frame.ts`); a host cannot
say which functions it lacks; `ovi-registry.mjs` says it is pure and imports `node:path`.

**Published** on 2026-12-22 at <https://anlaco.com/solder-web/>, tried there in Chromium and Firefox: an example opened, run and saved.

**Unverified:** Safari; how large a workspace a
browser takes; debugging (breakpoints, single stepping); the speed against the desktop.

## 4. The docked view, and phones (2026-12-23)

Asked for by the developer: floating windows inside a page were hard to look at and to handle. The page is now Solder's
**docked view**, and the floating windows are gone. This replaces "It looks like the desktop" of decision 3.

- **Wide:** one menu bar, Solder's own toolbar page (`editor/dock-toolbar.html`), the files at the left where the desktop
  has the Project Explorer, and a tab for each OVI with its Front Panel, its Block Diagram or both. The pages are told
  they are docked and answer as on the desktop; the splitters follow Solder's `dock-sizes.mjs`. As there, the docked view
  brings Solder's experimental Context Regions.
- **A phone:** the files are home; an OVI takes the whole screen, one window at a time or one over the other; the menus
  are behind one button; and a bar at the foot has Panel, Diagram, Run, Add, Undo, Delete and Fit. Solder's toolbar is
  not shown, so **the connector pane needs a wider screen**. An OVI opens zoomed out to fit.
- **Touch:** Solder's pages know only the mouse and keys, so fingers are made into them in each frame: tap, double tap,
  hold for a right click, drag, one finger to scroll the empty canvas, two to zoom, and the phone's keyboard while
  something is typed. Selecting with a rectangle has no gesture.
- **On an object of the Front Panel** (2026-12-24, asked for by the developer after trying it on a real phone, where editing
  was awkward): one tap chooses it, a drag moves it by any of its parts, two taps edit its value, and holding opens its
  menu. With the mouse, as in LabVIEW, one press in a value types in it and only its edge of 4 px moves it. A Boolean
  changes with two taps too. While the OVI runs, one tap operates, as with the mouse. The arrows of a numeric do not step
  it while editing: two taps type.
- **Menus are drawn here**, from what the pages send, so what the web lacks is greyed with its reason. Palettes and
  right-click menus are still Solder's, and say it when they are used.
- **Files:** the windows' places in an `.ovi` are kept as the desktop left them; a new OVI gets those of a 1600 by 900
  screen, not of the browser's window.

**Needs of Solder, not posted yet**, besides those of decision 3: `dock-layout.mjs` says it is pure but imports
`node:fs` through the preferences file, so its rules for tabs are written again in `src/shell/tabs.ts`; the canvas takes
no touch or pen, and scrolls across only by its scrollbar (a touch screen on the desktop has the same trouble).

**Unverified:** a real phone (the tests use Chromium with a phone's screen and touch events); Safari and the keyboard of
iOS; keyboards that suggest words; a pen.

## 5. An app that is installed from the browser (2026-12-23)

Asked for by the developer: a PWA, the same site with a manifest and a service worker, and no store.

- **The whole site is kept**, some 8 MB, from the first visit. The build writes the hash of every file into
  `service-worker.js`, and a version is installed whole or not at all: GitHub Pages may serve files of two versions while
  it publishes.
- **The app is kept at the version of the web.** It looks for a new one when it opens, when the person comes back to it,
  when the connection returns and every hour. With no OVI open it changes by itself; with one open it says so and waits
  for a button, or for the next time, and never takes unsaved changes. With no connection it stays at the version it has.
- **Files stay where they were**, in the browser's storage. Opening an `.ovi` of the disk with the app is not offered:
  it would open a copy, and Save would not write the file that was opened.
- **Icons:** Solder's, and three drawn from its `icon.svg` for the shapes phones ask for, whose hash is a contract.
- **Not done:** threads. A service worker can add the COOP and COEP headers GitHub Pages lacks; to be tried apart.

**Unverified:** installing it on a real phone; Safari, where the app is thought to keep files apart from the browser's.

## 6. Projects (2026-12-23)

Asked for by the developer: projects can be made, not only OVIs. This takes them out of what decision 3 left for later.

- **The Project Explorer is Solder's own page**, at the left as in the docked view of the desktop, with a tab beside
  Files for each open project. Its registry, its paths, its Dependencies and its questions are Solder's modules;
  `src/host/project-host.ts` only opens, saves and closes. The `.sdproj` is the desktop's, with nothing added.
- **What is there:** Create, Open, Save and Close Project; new OVIs, virtual folders, files, snapshots and
  auto-populating folders; Dependencies; Rename; the Files tab; and the project's rows in an OVI's menus.
- **What is not:** new type definitions and building applications, which say why. A project keeps the build
  specifications it came with.
- **Folders** exist while a file is in them, for the workspace keeps only files: an auto-populating folder that loses its
  last file becomes a virtual one, as on the desktop when its folder is deleted. Documents Solder does not open (a `.txt`,
  say) are not uploaded, and stay in the project as items with no file.
- **Drafts:** a project's unsaved work is kept as an OVI's is. A new OVI of it that had no file comes back as a draft of
  its own, outside the project.
- **A phone** has them too: hold for a row's menu, tap twice to open. Create Project's dialog has one size and does not fit,
  so there a blank project is made at once.
- Exit asks about the OVIs and closes them before it asks about the projects; the desktop asks about all of them first.
- Our code is now checked with `noImplicitAny`, as Solder's is: without it, TypeScript finds errors in Solder that are not.
- **The update of the app** (decision 5) waits for an open project as it does for an open OVI, and never takes its
  unsaved changes.

Found on the way and mended: drafts were kept by numbers that start again in each session, so that new work could write
over what an earlier session left.

**Needs of Solder, not posted yet:** `project-disk-requests.mjs` reads the disk itself, so what the tree shows of the files
is put together again in `src/host/project-files.ts`; in an explorer as narrow as the docked one, a submenu opens over the
row that opens it, and a click meant for that row runs the submenu's first one.

**Unverified:** a project of the web opened in Solder's desktop editor; a real phone.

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
