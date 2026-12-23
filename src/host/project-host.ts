// The projects open, as Electron's main process keeps them for Solder: each one's file, its unsaved changes and its
// Project Explorer, which is Solder's own page. The rules and the questions are Solder's; the files are the workspace's.

import { withoutNewOvi, unsavedOviIds, withNewOviSaved } from "../../solder/core/model/project-new-ovis.ts";
import { MY_COMPUTER, blankProject, isProjectPath, readProject } from "../../solder/core/model/project.ts";
import { closeProjectDialogText, openProjectDialog, projectSavePathFor, saveProjectDialog } from "../../solder/editor/electron/project-dialogs.mjs";
import { projectItemPath, rebaseProjectBody, storedProjectPath } from "../../solder/editor/electron/project-paths.mjs";
import { createProjectRegistry, isModified, projectBody, projectFileText, projectName, recordChange, recordSave } from "../../solder/editor/electron/project-registry.mjs";
import { windowListRows } from "../../solder/editor/electron/project-window-list.mjs";
import { CREATE_PROJECT_DIALOG_SIZE, PROJECT_WINDOW_SIZE, cascadedPosition, projectWindowTitle } from "../../solder/editor/electron/project-window.mjs";
import { askAboutEach, saveQuestionBox, saveQuestionReply } from "../../solder/editor/electron/save-questions.mjs";
import { NEW_FILES_BUTTONS, newUnsavedFilesText } from "../../solder/editor/electron/unsaved-files.mjs";
import { directoryOf } from "../../solder/editor/src/common/ovi-paths.mjs";
import type { Draft, Drafts, Unsaved } from "../session/drafts.ts";
import type { ProjectPlace } from "../session/open-ovi.ts";
import { askPath, showMessage, showPageDialog } from "../shell/dialogs.ts";
import { DESKTOP_SCREEN, solderPageUrl } from "../shell/ovi-pages.ts";
import type { ExplorerPane, Side } from "../shell/side.ts";
import type { Workspace } from "../workspace/workspace.ts";
import type { EditorHost } from "./editor-host.ts";
import { createProjectFiles, readProjectFiles } from "./project-files.ts";
import { askSavePlace } from "./save-place.ts";

/** An open project, as Solder's registry keeps it (project-registry.mjs). */
interface OpenProject {
  id: string;
  path: string | null;
  untitledNumber: number | null;
  /** As it was last saved; null when it never was. */
  saved: string | null;
  current: string;
  /** Where the desktop had its window, as its file says. */
  place: object | null;
  activation: number;
}

/** What the page of an explorer asked to hear. */
export interface ExplorerListeners {
  renamed(name: string): void;
  rebased(text: string): void;
  newOviSaved(saved: { entryId: string; storedPath: string }): void;
  newOviClosed(entryId: string): void;
  diskChanged(): void;
}

interface OpenExplorer {
  pane: ExplorerPane;
  listeners: Partial<ExplorerListeners>;
  /** A question about it is on the screen: it is not asked twice. */
  saving: boolean;
  closing: boolean;
}

interface Parts {
  workspace: Workspace;
  drafts: Drafts;
  host: EditorHost;
  side: Side;
  isNarrow(): boolean;
}

const BLANK = projectBody(blankProject());
const PROJECT_KEY = "project:";

export function createProjectHost({ workspace, drafts, host, side, isNarrow }: Parts) {
  const registry = createProjectRegistry();
  const explorers = new Map<string, OpenExplorer>();
  let createDialog: ReturnType<typeof showPageDialog> | null = null;
  const projectOf = (id: string): OpenProject | undefined => registry.get(id);
  const list = (): OpenProject[] => registry.list();
  const tell = <Event extends keyof ExplorerListeners>(id: string, event: Event, ...values: Parameters<ExplorerListeners[Event]>) =>
    (explorers.get(id)?.listeners[event] as ((...values: unknown[]) => void) | undefined)?.(...values);
  const isOpen = (path: string) => !!registry.findByPath(path);
  const files = createProjectFiles(workspace, (path) => host.isOpen(path));

  const placeOf = (project: OpenProject): ProjectPlace => ({ id: project.id, instance: `${projectName(project)}/${MY_COMPUTER}`, folder: project.path && directoryOf(project.path) });
  const titleOf = (project: OpenProject): string => projectWindowTitle({ name: projectName(project), modified: isModified(project) });
  const labelOf = (project: OpenProject) => `${projectName(project)}${isModified(project) ? " *" : ""}`;
  const refresh = (project: OpenProject) => explorers.get(project.id)?.pane.setTitle(titleOf(project), labelOf(project));

  /** Solder says that a blank project has changes from the start; there is nothing in it to lose. */
  const hasWork = (project: OpenProject): boolean => isModified(project) && (project.path !== null || project.current !== BLANK);
  const unsavedOf = (project: OpenProject): Unsaved | null => (hasWork(project) ? { path: project.path, name: projectName(project), text: project.current, kind: "project" } : null);
  const draftId = (id: string) => `${PROJECT_KEY}${id}`;
  const followDraft = (project: OpenProject) => drafts.follow(draftId(project.id), () => unsavedOf(project));

  // ——— Opening ———

  function openExplorer(project: OpenProject): void {
    const { id } = project;
    const pane = side.open(id, { title: titleOf(project), label: labelOf(project), onClose: () => void close(id) });
    explorers.set(id, { pane, listeners: {}, saving: false, closing: false });
  }

  const createBlank = () => openExplorer(registry.open({ text: BLANK }).entry);

  /** File ▸ Create Project...: Solder's dialog, which has one size; where it does not fit, what it would make. */
  function create(): void {
    if (isNarrow()) return createBlank();
    if (createDialog) return;
    createDialog = showPageDialog(solderPageUrl("create-project.html"), closeCreateDialog);
    createDialog.resize(CREATE_PROJECT_DIALOG_SIZE.width, CREATE_PROJECT_DIALOG_SIZE.height);
  }

  function closeCreateDialog(): void {
    createDialog?.close();
    createDialog = null;
  }

  async function openPath(path: string): Promise<void> {
    const text = await workspace.read(path);
    const existing: OpenProject | undefined = registry.findByPath(path);
    if (existing) return explorers.get(existing.id)?.pane.focus();
    try {
      if (text === null) throw new Error(`${path} is not in the workspace.`);
      const project = readProject(text);
      openExplorer(registry.open({ path, text: projectBody(project), place: project.window ?? null }).entry);
    } catch (error) {
      await showMessage({ title: "Open Project", message: "The project cannot be opened.", detail: (error as Error).message });
    }
  }

  const projectPaths = async () => (await workspace.list()).map(({ path }) => path).filter(isProjectPath);

  async function askAndOpen(): Promise<void> {
    const path = await askPath({ title: openProjectDialog("/").title, action: "Open", paths: await projectPaths(), allowNew: false });
    if (path) await openPath(path);
  }

  /** Opens again the unsaved work a session left. Its new OVIs are drafts of their own, and no longer items of it. */
  async function recover(draft: Draft): Promise<void> {
    if (draft.path && isOpen(draft.path)) throw new Error(`${draft.path} is open. Close it first.`);
    const left = readProject(draft.text);
    const file = draft.path && (await workspace.read(draft.path));
    const saved = file ? readProject(file) : null;
    const project: OpenProject = registry.open({ path: draft.path, text: saved ? projectBody(saved) : "", place: saved?.window ?? null }).entry;
    project.current = projectBody(unsavedOviIds(left).reduce(withoutNewOvi, left));
    openExplorer(project);
    drafts.write(draftId(project.id), () => unsavedOf(project));
    await drafts.discard(draft);
  }

  // ——— Changes and saving ———

  function changed(id: string, text: string): void {
    const project = projectOf(id);
    // The OVIs that close with their project still change its tree while it goes.
    if (!project) return;
    recordChange(project, text);
    followDraft(project);
    refresh(project);
  }

  /** The project's new OVIs are saved first, each asking where; whether they all were. */
  async function saveNewOVIs(project: OpenProject): Promise<boolean> {
    const ids = unsavedOviIds(readProject(project.current));
    if (!ids.length) return true;
    const { response } = await showMessage({ ...newUnsavedFilesText(projectName(project)), buttons: NEW_FILES_BUTTONS });
    if (response !== 0) return false;
    for (const id of ids) {
      const path = await host.saveNew(id);
      if (!path) return false;
      recordChange(project, projectBody(withNewOviSaved(readProject(project.current), id, storedProjectPath(project.path, path))));
    }
    return true;
  }

  async function refuseSave(detail: string): Promise<null> {
    await showMessage({ title: "Save Project", message: "The project could not be saved.", detail });
    return null;
  }

  async function savePath(project: OpenProject): Promise<string | null> {
    if (project.path) return project.path;
    const { title, defaultPath } = saveProjectDialog({ untitledNumber: project.untitledNumber, folder: "/" });
    return askSavePlace(workspace, { title, proposal: defaultPath, paths: await projectPaths(), complete: projectSavePathFor, current: null, isOpen, refuse: refuseSave });
  }

  async function write(project: OpenProject): Promise<boolean> {
    if (!(await saveNewOVIs(project))) return false;
    const path = await savePath(project);
    if (path === null) return false;
    // The paths it stores are from its file's folder.
    const body: string = rebaseProjectBody(project.current, project.path, path);
    const place = project.place ?? { ...cascadedPosition(DESKTOP_SCREEN, 0), ...PROJECT_WINDOW_SIZE };
    const isRebased = body !== project.current;
    try {
      await workspace.write(path, projectFileText(body, place));
    } catch (error) {
      await refuseSave(`The browser refused to store it: ${(error as Error).message}`);
      return false;
    }
    void navigator.storage?.persist?.();
    recordChange(project, body);
    recordSave(project, path);
    followDraft(project);
    refresh(project);
    host.projectMoved(project.id, placeOf(project));
    tell(project.id, "renamed", projectName(project));
    if (isRebased) tell(project.id, "rebased", body);
    // Its page read the files when they were written, before the project knew where it is.
    else tell(project.id, "diskChanged");
    return true;
  }

  /** Save Project; whether it was saved. */
  async function save(id: string): Promise<boolean> {
    const [project, explorer] = [projectOf(id), explorers.get(id)];
    if (!project || !explorer || explorer.saving) return false;
    explorer.saving = true;
    try {
      return await write(project);
    } finally {
      explorer.saving = false;
    }
  }

  // ——— Closing ———

  /** The project leaves the page, whatever it has unsaved. */
  async function drop(id: string): Promise<void> {
    host.projectMoved(id, null);
    registry.close(id);
    explorers.get(id)?.pane.close();
    explorers.delete(id);
    await drafts.forget(draftId(id));
  }

  /** Close Project: its OVIs close with it, after the question for each one with changes; whether it closed. */
  async function close(id: string): Promise<boolean> {
    const [project, explorer] = [projectOf(id), explorers.get(id)];
    if (!project || !explorer || explorer.closing) return false;
    explorer.closing = true;
    const ovis: { name: string; isDirty(): boolean; save(): Promise<boolean>; close(): Promise<void> }[] = host.projectOVIs(id);
    const items = [...ovis, { name: projectName(project), isDirty: () => isModified(project), save: () => save(id) }];
    const ask = async (item: { name: string }, affected: string[]) => {
      const text = closeProjectDialogText(item.name, affected);
      return saveQuestionReply(text, await showMessage(saveQuestionBox(text)));
    };
    try {
      if (!(await askAboutEach(items, { isDirty: (item: typeof items[number]) => item.isDirty(), nameOf: (item: typeof items[number]) => item.name, ask, save: (item: typeof items[number]) => item.save() }))) return false;
    } finally {
      explorer.closing = false;
    }
    for (const ovi of ovis) await ovi.close();
    await drop(id);
    return true;
  }

  /** File ▸ Exit: every OVI and then every project, as far as the person lets them go. */
  async function exit(): Promise<void> {
    if (!(await host.closeAll())) return;
    for (const { id } of list()) if (!(await close(id))) return;
  }

  // ——— The tree ———

  /** Opens an item of the tree in the project; a new OVI with no file only comes forward. */
  function openItem(id: string, { storedPath, unsavedOvi }: { storedPath?: string; unsavedOvi?: string }): void {
    const project = projectOf(id)!;
    if (unsavedOvi !== undefined) return host.focusOVI(unsavedOvi);
    void host.openPath(projectItemPath(project.path, storedPath!), placeOf(project));
  }

  /** Rename... of an OVI: its file moves at once; the path the item stores now, or null. */
  async function renameOvi(id: string, storedPath: string): Promise<string | null> {
    const project = projectOf(id)!;
    const from: string = projectItemPath(project.path, storedPath);
    const to = await files.askNewName(from);
    if (!to) return null;
    try {
      await host.renameFile(from, to);
      return storedProjectPath(project.path, to);
    } catch (error) {
      await showMessage({ title: "Rename", message: "The OVI cannot be renamed.", detail: (error as Error).message });
      return null;
    }
  }

  workspace.onChanged(() => list().forEach(({ id }) => tell(id, "diskChanged")));

  return {
    files, create, createBlank, closeCreateDialog, openPath, askAndOpen, recover, changed, save, close, exit, openItem, renameOvi, isOpen,
    pathOf: (id: string) => projectOf(id)?.path ?? null,
    /** What its page starts with: no text for a blank project. */
    describe: (id: string) => {
      const project = projectOf(id)!;
      return { name: projectName(project) as string, text: project.path === null && project.current === BLANK ? null : project.current };
    },
    listen: (id: string, listeners: Partial<ExplorerListeners>) => void Object.assign(explorers.get(id)?.listeners ?? {}, listeners),
    paneOf: (id: string) => explorers.get(id)?.pane,
    activated(id: string) {
      registry.activate(id);
      explorers.get(id)?.pane.activated();
    },
    async failed(id: string, detail: string) {
      await showMessage({ title: "Project Explorer", message: "The project could not be opened.", detail });
      await drop(id);
    },
    newOvi: (id: string) => host.openNewIn(placeOf(projectOf(id)!)),
    readFiles: async (id: string) => {
      const project = projectOf(id);
      return project ? readProjectFiles(workspace, project) : null;
    },
    oviSettled(id: string, ovi: string, path: string | null) {
      const project = projectOf(id);
      if (project && path) tell(id, "newOviSaved", { entryId: ovi, storedPath: storedProjectPath(project.path, path) });
      else tell(id, "newOviClosed", ovi);
    },
    windowList: () => windowListRows({ oviWindows: host.windowList(), explorers: list().map((project) => ({ key: `${PROJECT_KEY}${project.id}`, title: titleOf(project), activation: project.activation })) }),
    activateWindow: (key: string) => (key.startsWith(PROJECT_KEY) ? explorers.get(key.slice(PROJECT_KEY.length))?.pane.focus() : host.activateWindow(key)),
    /** A row of an OVI's menus about its project. */
    runForOVI(ovi: string, command: string) {
      const id = host.projectOf(ovi);
      if (id === undefined) return;
      if (command === "show") explorers.get(id)?.pane.focus();
      if (command === "save") void save(id);
      if (command === "close") void close(id);
    },
    hasOpen: () => list().length > 0,
    hasUnsavedWork: () => list().some(hasWork),
  };
}

export type ProjectHost = ReturnType<typeof createProjectHost>;
