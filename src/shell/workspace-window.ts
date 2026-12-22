// The Workspace window, the one thing here that the desktop does not have: there the files are the computer's. It lists
// the files kept in the browser, brings them in and out, and offers Solder's examples.

import type { EditorHost } from "../host/editor-host.ts";
import type { Draft, Drafts } from "../session/drafts.ts";
import { siteUrl, type Catalog, type Example } from "../site.ts";
import { downloadAll, downloadFile, readUpload, UPLOADED_EXTENSIONS } from "../workspace/transfer.ts";
import type { Workspace, WorkspaceFile } from "../workspace/workspace.ts";
import type { Desktop } from "./desktop.ts";
import { showMessage } from "./dialogs.ts";
import { element } from "./elements.ts";
import type { PageWindow } from "./page-window.ts";

const SOURCE_ADDRESS = "https://github.com/anlaco/solder-web";
const SOLDER_ADDRESS = "https://github.com/anlaco/solder";
const WINDOW_SIZE = { width: 640, height: 560 };

interface Parts {
  desktop: Desktop;
  catalog: Catalog;
  workspace: Workspace;
  drafts: Drafts;
  host: EditorHost;
  /** The drafts a session that ended left. */
  left: Draft[];
}

const titleOf = (example: Example) => example.main.split("/").pop()!.replace(/\.[^.]+$/, "");
const when = (milliseconds: number) => new Date(milliseconds).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const link = (label: string, href: string) => element("a", { href, target: "_blank", rel: "noopener" }, label);

/** A button that does `action` and says why when it fails, instead of leaving the click with no answer. */
const button = (label: string, action: () => unknown, properties = {}) =>
  element("button", { type: "button", onclick: () => void Promise.resolve().then(action).catch((error: Error) => showMessage({ message: "It could not be done.", detail: error.message })), ...properties }, label);

export function createWorkspaceWindow({ desktop, catalog, workspace, drafts, host, left }: Parts) {
  const content = element("div", { className: "workspace" });
  let unsaved = left;
  let window: PageWindow | null = null;

  const mayReplace = async (files: WorkspaceFile[]) =>
    (await showMessage({ title: "Upload", message: `${files.length} of these files are already in the workspace.`, detail: files.map((file) => file.path).join("\n"), buttons: ["Replace", "Cancel"], defaultId: 1 })).response === 0;

  async function upload(input: HTMLInputElement): Promise<void> {
    const { files, ignored } = await readUpload(input.files ?? []);
    input.value = "";
    const open = files.find(({ path }) => host.isOpen(path));
    if (open) throw new Error(`${open.path} is open. Close it first.`);
    const existing = (await workspace.list()).filter(({ path }) => files.some((file) => file.path === path));
    if (existing.length && !(await mayReplace(existing))) return;
    await workspace.writeAll(files);
    void navigator.storage?.persist?.();
    await refresh();
    if (ignored.length) await showMessage({ title: "Upload", message: `Files left out: ${ignored.length}.`, detail: `Only ${UPLOADED_EXTENSIONS.join(", ")} files are kept.` });
  }

  async function remove({ path }: WorkspaceFile): Promise<void> {
    if (host.isOpen(path)) throw new Error(`${path} is open. Close it first.`);
    const { response } = await showMessage({ title: "Delete", message: `Delete ${path}?`, detail: "It is deleted from this browser and cannot be recovered.", buttons: ["Delete", "Cancel"], defaultId: 1 });
    if (response !== 0) return;
    await workspace.delete(path);
    host.gettingStarted.forget(path);
    await refresh();
  }

  function uploader(label: string, folder: boolean): HTMLElement {
    const input = element("input", { type: "file", multiple: true, hidden: true, webkitdirectory: folder, "data-upload": folder ? "folder" : "files" });
    if (!folder) input.accept = UPLOADED_EXTENSIONS.join(",");
    input.onchange = () => void upload(input).catch((error: Error) => showMessage({ message: "The files could not be uploaded.", detail: error.message }));
    return element("span", {}, input, button(label, () => input.click()));
  }

  async function openExample(example: Example): Promise<void> {
    const path = await workspace.copyExample(example);
    await refresh();
    await host.openPath(path);
  }

  function draftRow(draft: Draft): HTMLElement {
    const settled = async (action: Promise<void>) => {
      await action;
      unsaved = unsaved.filter((other) => other !== draft);
      await refresh();
    };
    return element("li", {}, element("span", {}, `${draft.path ?? draft.name}, ${when(draft.modified)}`),
      button("Recover", () => settled(host.recover(draft))), button("Discard", () => settled(drafts.forget(draft.id))));
  }

  const recovery = () =>
    unsaved.length > 0 && element("section", { className: "recovery" }, element("h2", {}, "Unsaved work from last time"), element("ul", {}, ...unsaved.map(draftRow)));

  const fileRow = (file: WorkspaceFile) =>
    element("tr", { "data-path": file.path },
      element("td", {}, button(file.path, () => host.openPath(file.path), { className: "link" })),
      element("td", {}, when(file.modified)),
      element("td", {}, button("Download", () => downloadFile(file.path, file.text)), button("Delete", () => remove(file))));

  const filesSection = (files: WorkspaceFile[]) =>
    element("section", {}, element("h2", {}, "Your files"),
      element("p", {}, "They are kept in this browser, on this computer, and never sent anywhere. Clearing the browser's data deletes them: download a copy of what matters."),
      element("div", { className: "actions" }, uploader("Upload files", false), uploader("Upload a folder", true), button("Download all (.zip)", () => downloadAll(files), { disabled: !files.length })),
      files.length > 0 && element("table", {}, element("tbody", {}, ...files.map(fileRow))));

  const examplesSection = () =>
    element("section", {}, element("h2", {}, "Examples"), element("p", {}, "Each one is copied into your files, so you can change it."),
      element("div", { className: "actions" }, ...catalog.examples.map((example) => button(titleOf(example), () => openExample(example), { "data-example": example.folder }))));

  const limits = () =>
    element("section", {}, element("h2", {}, "Not in the web version yet"),
      element("p", {}, "Projects, making type definitions, editing polymorphic OVIs, global variables, files, instruments (VISA), DAQ, libraries (.dll, .so) and building applications. Solder on the desktop has them, and opens the same .ovi files."),
      element("p", {}, "The browser may keep Ctrl+N, Ctrl+T and Ctrl+W for itself: use the File and Window menus instead."));

  const about = () =>
    element("footer", {},
      element("p", {}, `Solder Web ${catalog.version}, with Solder ${catalog.solder.version}. Free software, `, link("AGPL-3.0", siteUrl("LICENSE.txt")), ": ", link("source of this page", SOURCE_ADDRESS), ", ", link("source of this Solder", `${SOLDER_ADDRESS}/tree/${catalog.solder.commit}`), "."),
      element("p", {}, "Solder is inspired by LabVIEW, a trademark of National Instruments. Solder is not affiliated with, sponsored or endorsed by National Instruments."));

  async function refresh(): Promise<void> {
    const files = await workspace.list();
    content.replaceChildren(...[recovery(), examplesSection(), filesSection(files), limits(), about()].filter((part) => part !== false));
  }

  const open = () => {
    const area = desktop.workArea();
    const [width, height] = [Math.min(WINDOW_SIZE.width, area.width), Math.min(WINDOW_SIZE.height, area.height)];
    return desktop.open({ title: "Workspace", content, bounds: { width, height, x: area.width - width, y: 0 }, listed: false, onClose: () => window?.setShown(false) });
  };
  return { refresh, show: () => desktop.focus((window ??= open())) };
}
