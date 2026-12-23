// The page's start: it puts the parts together and opens the first window, as Solder does on the desktop.

import { isDirty } from "../../solder/editor/electron/ovi-registry.mjs";
import { createSolderWebHost, type SolderWebHost } from "../host/connect-page.ts";
import { createEditorHost } from "../host/editor-host.ts";
import { createProjectHost, type ProjectHost } from "../host/project-host.ts";
import { createPageEvents } from "../host/page-events.ts";
import { createBrowserRunService } from "../run/browser-engine.ts";
import { createDrafts } from "../session/drafts.ts";
import { loadCatalog } from "../site.ts";
import { openDatabase } from "../workspace/database.ts";
import { createWorkspace } from "../workspace/workspace.ts";
import { createAppInstall } from "./app-install.ts";
import { createDock } from "./dock.ts";
import { element } from "./elements.ts";
import { createFilesPanel } from "./files-panel.ts";
import { createGettingStarted } from "./getting-started.ts";
import { createLayout } from "./layout.ts";
import { createMenuBar } from "./menu-bar.ts";
import { createSide } from "./side.ts";
import { createTabBar } from "./tab-bar.ts";
import { createToolbar } from "./toolbar.ts";
import { createTouchBar } from "./touch-bar.ts";

/** Held by the one tab that has the workspace open: two would overwrite each other's files. */
const WORKSPACE_LOCK = "solder-web-workspace";

const part = (id: string) => document.getElementById(id)!;
const notice = part("notice");

/** Says something in place of the page: there is nothing to work with. */
const showNotice = (title: string, text: string) => {
  notice.hidden = false;
  notice.replaceChildren(element("h1", {}, title), element("p", {}, text));
};

/** Whether this tab is the one that has the workspace, which it keeps until it closes. */
const takeWorkspace = () =>
  new Promise<boolean>((resolve) => {
    void navigator.locks.request(WORKSPACE_LOCK, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      return lock ? new Promise(() => {}) : undefined;
    });
  });

/** What the frames of Solder's pages connect to (src/host/frame.ts), once everything is put together. */
const hostReady = Promise.withResolvers<SolderWebHost>();
Object.assign(window, { solderWeb: hostReady.promise });

async function start(): Promise<void> {
  if (!(await takeWorkspace())) return showNotice("Solder Web is open in another tab", "Your files can be open in one tab at a time. Go to that tab, or close it and reload this one.");
  const [catalog, database] = await Promise.all([loadCatalog(), openDatabase()]);
  const workspace = createWorkspace(database, catalog.library);
  const drafts = createDrafts(database, (error) => console.error("A draft could not be stored:", error));
  const events = createPageEvents();
  const dock = createDock(part("panes"), () => layout.isSideShown());
  const layout = createLayout({ dock, splitters: { explorer: part("files-splitter"), panes: part("panes-splitter") } });
  createTabBar(part("tabs"), dock);
  createTouchBar(part("touch-bar"), dock);
  const toolbar = createToolbar(part("toolbar"), dock);
  const gettingStarted = createGettingStarted(part("start"), dock, catalog.solder.version);
  const side = createSide({ dock, tabs: part("side-tabs"), explorers: part("explorers"), showSide: layout.showSide });
  const host = createEditorHost({
    workspace, drafts, runs: createBrowserRunService(), events, dock, gettingStarted,
    onFilesChanged: () => void files.refresh(),
    projects: { openPath: (path) => projects.openPath(path), oviSettled: (...settled) => projects.oviSettled(...settled) },
  });
  const projects: ProjectHost = createProjectHost({ workspace, drafts, host, side, isNarrow: layout.isNarrow });
  const hasUnsavedWork = () => host.list().some(isDirty) || projects.hasUnsavedWork();
  createMenuBar(part("menus"), { dock, explain: host.explain });
  const left = await drafts.list();
  const app = createAppInstall({
    notice: part("update"),
    hasOpenWork: () => host.list().length > 0 || projects.hasOpen(),
    hasUnsavedWork,
    onChanged: () => void files.refresh(),
  });
  const files = createFilesPanel(part("files"), { catalog, workspace, drafts, host, projects, left, app });
  workspace.onChanged(() => void files.refresh());
  // The frames look for it as soon as they load, and the first two are in the page already.
  hostReady.resolve(createSolderWebHost({ host, projects, events, toolbar, isNarrow: layout.isNarrow }));
  part("show-start").onclick = gettingStarted.show;
  part("show-files").onclick = layout.toggleSide;
  dock.onChanged(() => {
    const title = dock.activePage()?.frame.title;
    document.title = title ? `${title} - Solder Web` : "Solder Web";
  });
  addEventListener("beforeunload", (event) => {
    drafts.flush();
    if (hasUnsavedWork()) event.preventDefault();
  });
  addEventListener("pagehide", () => drafts.flush());
  await files.refresh();
  notice.hidden = true;
  dock.redraw();
  if (left.length) layout.showSide();
  app.start();
}

start().catch((error: Error) => showNotice("Solder Web could not start", `${error.message} It needs a recent Chrome, Edge or Firefox, with storage allowed for this site.`));
