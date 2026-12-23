// The files at the left of the page, the one thing here that the desktop does not have: there they are the computer's. It
// lists those kept in the browser, brings them in and out, and offers Solder's examples. On a phone it is home.

import type { EditorHost } from "../host/editor-host.ts";
import type { ProjectHost } from "../host/project-host.ts";
import type { Draft, Drafts } from "../session/drafts.ts";
import { siteUrl, type Catalog, type Example } from "../site.ts";
import { downloadAll, downloadFile, readUpload, UPLOADED_EXTENSIONS } from "../workspace/transfer.ts";
import type { Workspace, WorkspaceFile } from "../workspace/workspace.ts";
import type { AppInstall } from "./app-install.ts";
import { showMessage } from "./dialogs.ts";
import { element, icon, ICONS } from "./elements.ts";

const SOURCE_ADDRESS = "https://github.com/anlaco/solder-web";
const SOLDER_ADDRESS = "https://github.com/anlaco/solder";

interface Parts {
  catalog: Catalog;
  workspace: Workspace;
  drafts: Drafts;
  host: EditorHost;
  projects: ProjectHost;
  /** The drafts a session that ended left. */
  left: Draft[];
  app: AppInstall;
}

const titleOf = (example: Example) => example.main.split("/").pop()!.replace(/\.[^.]+$/, "");
const when = (milliseconds: number) => new Date(milliseconds).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const link = (label: string, href: string) => element("a", { href, target: "_blank", rel: "noopener" }, label);

/** A button that does `action` and says why when it fails, instead of leaving the click with no answer. */
const button = (label: string, action: () => unknown, properties = {}) =>
  element("button", { type: "button", onclick: () => void Promise.resolve().then(action).catch((error: Error) => showMessage({ message: "It could not be done.", detail: error.message })), ...properties }, label);

export function createFilesPanel(content: HTMLElement, { catalog, workspace, drafts, host, projects, left, app }: Parts) {
  const isOpen = (path: string) => host.isOpen(path) || projects.isOpen(path);
  let unsaved = left;
  /** The sections a person folded or unfolded, by their titles. */
  const folded = new Map<string, boolean>();

  const mayReplace = async (files: WorkspaceFile[]) =>
    (await showMessage({ title: "Upload", message: `${files.length} of these files are already in the workspace.`, detail: files.map((file) => file.path).join("\n"), buttons: ["Replace", "Cancel"], defaultId: 1 })).response === 0;

  async function upload(input: HTMLInputElement): Promise<void> {
    const { files, ignored } = await readUpload(input.files ?? []);
    input.value = "";
    const open = files.find(({ path }) => isOpen(path));
    if (open) throw new Error(`${open.path} is open. Close it first.`);
    const existing = (await workspace.list()).filter(({ path }) => files.some((file) => file.path === path));
    if (existing.length && !(await mayReplace(existing))) return;
    await workspace.writeAll(files);
    void navigator.storage?.persist?.();
    await refresh();
    if (ignored.length) await showMessage({ title: "Upload", message: `Files left out: ${ignored.length}.`, detail: `Only ${UPLOADED_EXTENSIONS.join(", ")} files are kept.` });
  }

  async function remove({ path }: WorkspaceFile): Promise<void> {
    if (isOpen(path)) throw new Error(`${path} is open. Close it first.`);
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
      button("Recover", () => settled((draft.kind === "project" ? projects : host).recover(draft))), button("Discard", () => settled(drafts.discard(draft))));
  }

  const recovery = () =>
    unsaved.length > 0 && element("section", { className: "recovery" }, element("h2", {}, "Unsaved work from last time"), element("ul", {}, ...unsaved.map(draftRow)));

  /** A part of the panel under its title, which folds it. */
  function section(title: string, startsOpen: boolean, ...children: (Node | false | null)[]): HTMLElement {
    const details = element("details", { open: folded.get(title) ?? startsOpen }, element("summary", {}, title), ...children);
    details.ontoggle = () => folded.set(title, details.open);
    return details;
  }

  const fileRow = (file: WorkspaceFile) => {
    const name = file.path.slice(file.path.lastIndexOf("/") + 1);
    const small = (label: string, sign: string, action: () => unknown) => {
      const made = button("", action, { className: "small", title: label, "aria-label": label });
      made.append(icon(sign));
      return made;
    };
    return element("li", { "data-path": file.path, title: `${file.path}\n${when(file.modified)}` },
      button(name, () => host.openPath(file.path), { className: "link" }),
      small("Download", ICONS.download, () => downloadFile(file.path, file.text)), small("Delete", ICONS.delete, () => remove(file)));
  };

  /** The files by the folder they are in, as the paths say it. */
  function fileList(files: WorkspaceFile[]): HTMLElement[] {
    const folders = Map.groupBy(files, ({ path }) => path.slice(0, path.lastIndexOf("/")));
    return [...folders].flatMap(([folder, inside]) => [element("h3", { hidden: !folder }, folder.slice(1)), element("ul", { className: "files" }, ...inside.map(fileRow))]);
  }

  const filesSection = (files: WorkspaceFile[]) =>
    section("Your files", true, ...fileList(files),
      element("div", { className: "actions" }, uploader("Upload files", false), uploader("Upload a folder", true), button("Download all (.zip)", () => downloadAll(files), { disabled: !files.length })),
      element("p", {}, "Kept in this browser and never sent anywhere. Clearing the browser's data deletes them: download a copy of what matters."));

  const examplesSection = () =>
    section("Examples", true, element("ul", { className: "files" }, ...catalog.examples.map((example) => element("li", {}, button(titleOf(example), () => openExample(example), { className: "link", "data-example": example.folder })))),
      element("p", {}, "Each one is copied into your files, so you can change it."));

  const limits = () =>
    section("Not in the web version yet", false,
      element("p", {}, "Making type definitions, editing polymorphic OVIs, global variables, files, instruments (VISA), DAQ, libraries (.dll, .so) and building applications. Solder on the desktop has them, and opens the same .ovi and .sdproj files."),
      element("p", {}, "The browser keeps Ctrl+N, Ctrl+T and Ctrl+W for itself: use the menus, the split button and the tabs instead."));

  /** How to have it as an app; its button is there only where the browser lets a page ask. */
  function installing(): HTMLElement | false {
    const install = app.install();
    if (app.isInstalled()) return false;
    return section("Install it as an app", false,
      install && element("div", { className: "actions" }, button("Install", install, { className: "primary" })),
      element("p", {}, "It opens in a window of its own, also with no connection, and follows the versions of this page by itself."),
      !install && element("p", {}, "In Chrome or Edge, look for Install in the address bar or the menu. On an iPhone or iPad, in Safari, choose Share and then Add to Home Screen."),
      element("p", {}, "On an iPhone or iPad the app may not have the files you made in Safari: download them first and upload them in the app."));
  }

  /** What a finger does, for whoever has one. */
  const gestures = () =>
    section("Using it by touch", false,
      element("p", {}, "Tap to choose, drag to move, tap twice to edit a value or a text, and hold for the menu of what is under your finger. While an OVI runs, one tap uses its controls. Drag the empty canvas to scroll and use two fingers to zoom."),
      element("p", {}, "To wire, tap one terminal and then the other. Add opens the palette: tap a block, then the place where it goes."));

  const about = () =>
    element("footer", {},
      element("p", {}, `Solder Web ${catalog.version}, with Solder ${catalog.solder.version}. Free software, `, link("AGPL-3.0", siteUrl("LICENSE.txt")), ": ", link("source of this page", SOURCE_ADDRESS), ", ", link("source of this Solder", `${SOLDER_ADDRESS}/tree/${catalog.solder.commit}`), "."),
      element("p", {}, "Solder is inspired by LabVIEW, a trademark of National Instruments. Solder is not affiliated with, sponsored or endorsed by National Instruments."));

  const start = () => element("div", { className: "actions" }, button("New OVI", host.openNew, { className: "primary" }), button("New project", projects.createBlank), button("Open...", host.askAndOpen));

  async function refresh(): Promise<void> {
    const files = await workspace.list();
    const scrolled = content.scrollTop;
    content.replaceChildren(...[start(), recovery(), filesSection(files), examplesSection(), installing(), gestures(), limits(), about()].filter((part) => part !== false));
    content.scrollTop = scrolled;
  }

  return { refresh };
}
