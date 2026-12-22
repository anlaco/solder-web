// The page's start: it puts the parts together and opens the first window, as Solder does on the desktop.

import { isDirty } from "../../solder/editor/electron/ovi-registry.mjs";
import { createSolderWebHost } from "../host/connect-page.ts";
import { createEditorHost } from "../host/editor-host.ts";
import { createPageEvents } from "../host/page-events.ts";
import { createBrowserRunService } from "../run/browser-engine.ts";
import { createDrafts } from "../session/drafts.ts";
import { loadCatalog } from "../site.ts";
import { openDatabase } from "../workspace/database.ts";
import { createWorkspace } from "../workspace/workspace.ts";
import { createDesktop } from "./desktop.ts";
import { element } from "./elements.ts";
import { createGettingStarted } from "./getting-started.ts";
import { createWorkspaceWindow } from "./workspace-window.ts";

/** Held by the one tab that has the workspace open: two would overwrite each other's files. */
const WORKSPACE_LOCK = "solder-web-workspace";

const [area, bar, notice] = ["desktop", "bar", "notice"].map((id) => document.getElementById(id)!);

/** Says something in place of the desktop: there is nothing to work with. */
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

async function start(): Promise<void> {
  if (!(await takeWorkspace())) return showNotice("Solder Web is open in another tab", "Your files can be open in one tab at a time. Go to that tab, or close it and reload this one.");
  const [catalog, database] = await Promise.all([loadCatalog(), openDatabase()]);
  const workspace = createWorkspace(database, catalog.library);
  const drafts = createDrafts(database, (error) => console.error("A draft could not be stored:", error));
  const events = createPageEvents();
  const windowList = element("div", { className: "window-list" });
  const desktop = createDesktop(area, windowList);
  const gettingStarted = createGettingStarted(desktop, catalog.solder.version);
  const host = createEditorHost({ workspace, drafts, runs: createBrowserRunService(), events, desktop, gettingStarted, onFilesChanged: () => void files.refresh() });
  const left = await drafts.list();
  const files = createWorkspaceWindow({ desktop, catalog, workspace, drafts, host, left });
  Object.assign(window, { solderWeb: createSolderWebHost(host, events) });
  bar.replaceChildren(element("button", { type: "button", id: "show-start", onclick: gettingStarted.show }, "Solder"), element("button", { type: "button", id: "show-workspace", onclick: files.show }, "Workspace and examples"), windowList);
  addEventListener("beforeunload", (event) => {
    drafts.flush(host.list());
    if (host.list().some(isDirty)) event.preventDefault();
  });
  addEventListener("pagehide", () => drafts.flush(host.list()));
  await files.refresh();
  notice.hidden = true;
  gettingStarted.show();
  if (left.length) files.show();
}

start().catch((error: Error) => showNotice("Solder Web could not start", `${error.message} It needs a recent Chrome, Edge or Firefox, with storage allowed for this site.`));
