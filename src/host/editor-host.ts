// The host of Solder's editor in a browser: what Electron's main process is to it on the desktop. It keeps the OVIs
// open, opens, saves and closes them, and lends every window what they share. The saving and closing questions are
// Solder's own; the files are the workspace's.

import { isProjectPath } from "../../solder/core/model/project.ts";
import { isGlobalText } from "../../solder/core/model/global-variable.ts";
import { serveHolderOnPort } from "../../solder/core/runtime/run-service-port.mjs";
import { changesWhatCallersSee, memoryFirstReader } from "../../solder/editor/electron/memory-first.mjs";
import { createRegistry, isDirty, oviName, recordChange, recordSave, windowTitle } from "../../solder/editor/electron/ovi-registry.mjs";
import { closeAllDialogText, closeAllOrder, closeDialogText } from "../../solder/editor/electron/close-flow.mjs";
import { createReservations } from "../../solder/editor/electron/run-reservations.mjs";
import { SAVE_ANSWERS, askAboutEach, saveQuestionBox, saveQuestionReply } from "../../solder/editor/electron/save-questions.mjs";
import { withWindows } from "../../solder/editor/electron/saved-windows.mjs";
import { companionStylesheetPath, isOVIFile, rebaseText, saveAsProposal, savePathFor } from "../../solder/editor/src/common/ovi-paths.mjs";
import { missingForRun, type RunService } from "../run/browser-engine.ts";
import type { Draft, Drafts, Unsaved } from "../session/drafts.ts";
import { keyOf, type OpenOVI, type ProjectPlace } from "../session/open-ovi.ts";
import { askPath, showMessage } from "../shell/dialogs.ts";
import type { Dock } from "../shell/dock.ts";
import type { GettingStarted } from "../shell/getting-started.ts";
import { createOVIPages, WINDOW_KINDS, type OVIPages, type WindowKind } from "../shell/ovi-pages.ts";
import { OVI_LIB_ROOT, isInLibrary, type Workspace } from "../workspace/workspace.ts";
import type { PageEvents } from "./page-events.ts";
import { createRunErrorDialogs, type ErrorQuestion } from "./run-error-dialogs.ts";
import { askSavePlace } from "./save-place.ts";
import { UNAVAILABLE, type UnavailableFeature } from "./unavailable.ts";

interface Parts {
  workspace: Workspace;
  drafts: Drafts;
  runs: RunService;
  events: PageEvents;
  dock: Dock;
  gettingStarted: GettingStarted;
  /** The workspace's files, or the OVIs open, changed. */
  onFilesChanged: () => void;
  /** The projects (project-host.ts), for what an OVI's file or its closing means to them. */
  projects: {
    openPath(path: string): Promise<void>;
    /** A new OVI of a project was saved at `path`, or closed with no file: null. */
    oviSettled(project: string, ovi: string, path: string | null): void;
  };
}

/** What an open OVI has besides its text: its two windows and its hold on the run service. */
interface OpenWindows {
  windows: OVIPages;
  holders: { close(): void }[];
  running: boolean;
  saving: boolean;
}

export const explain = (feature: UnavailableFeature) => {
  const [title, message] = UNAVAILABLE[feature];
  void showMessage({ title, message });
};

/** A value every window shares and hears about when it changes. */
function sharedValue<Value>(initial: Value, onChanged: (value: Value) => void) {
  let value = initial;
  return {
    get: () => value,
    set(next: Value) {
      value = next;
      onChanged(next);
    },
  };
}

export function createEditorHost({ workspace, drafts, runs, events, dock, gettingStarted, onFilesChanged, projects }: Parts) {
  const registry = createRegistry();
  const open = new Map<string, OpenWindows>();
  const reservations = createReservations();
  const errorDialogs = createRunErrorDialogs();
  /** The windows in the order they were last used, the latest first. */
  let activated: string[] = [];
  const readText: (key: string) => Promise<string | null> = memoryFirstReader(registry, workspace.read);
  const oviOf = (id: string): OpenOVI | undefined => registry.get(id);
  const list = (): OpenOVI[] => registry.list();
  const findOpen = (path: string) => list().find((ovi) => keyOf(ovi) === path);
  const titleOf = (ovi: OpenOVI, kind: WindowKind): string => windowTitle(ovi, kind, { running: open.get(ovi.id)?.running ?? false });

  // ——— Opening ———

  function openWindows(ovi: OpenOVI): void {
    const { id } = ovi;
    // The OVI is in the run service's memory while it is open; its windows are only viewers of its Run.
    const holder = runs.open(id, { onRunning: (running: boolean) => runningChanged(ovi, running) });
    activated = [...WINDOW_KINDS.map((kind) => windowKey(id, kind)), ...activated];
    const windows = createOVIPages(dock, {
      id,
      text: ovi.initialText,
      openCount: open.size,
      titleOf: (kind) => titleOf(ovi, kind),
      label: () => ({ text: `${oviName(ovi)}${isDirty(ovi) ? " *" : ""}`, running: open.get(id)?.running ?? false }),
      onClose: () => void close(id),
    });
    open.set(id, { windows, holders: [holder], running: false, saving: false });
    onFilesChanged();
  }

  const joinProject = (ovi: OpenOVI, { id, instance, folder }: ProjectPlace) => Object.assign(ovi, { project: id, instance, projectFolder: folder });

  const openNew = () => openWindows(registry.open().entry);

  /** A new OVI of a project; its id and its name, for the project's tree. */
  function openNewIn(project: ProjectPlace): { entryId: string; name: string } {
    const ovi: OpenOVI = joinProject(registry.open().entry, project);
    openWindows(ovi);
    return { entryId: ovi.id, name: oviName(ovi) };
  }

  /** Why the file at `path` is not opened as an OVI, or null when it is one. */
  function whyNotAnOVI(path: string, text: string): UnavailableFeature | null {
    if (path.endsWith(".octl")) return "typeDefinitions";
    if (path.endsWith(".sdp")) return "polymorphic";
    return isGlobalText(text) ? "globals" : null;
  }

  /** Opens a file of the workspace, in `project` when it is asked for from one. */
  async function openPath(path: string, project?: ProjectPlace): Promise<void> {
    if (isProjectPath(path)) return projects.openPath(path);
    const text = await workspace.read(path);
    // Asked for after reading: a second click while the first was reading finds it open.
    const alreadyOpen = findOpen(path);
    if (alreadyOpen) return open.get(alreadyOpen.id)?.windows.focus("front-panel");
    if (text === null) return void showMessage({ message: "The OVI cannot be opened.", detail: `${path} is not in the workspace.` });
    const reason = whyNotAnOVI(path, text);
    if (reason) return explain(reason);
    gettingStarted.remember(path);
    const ovi: OpenOVI = registry.open({ path, initialText: text }).entry;
    openWindows(project ? joinProject(ovi, project) : ovi);
  }

  /** Opens again the unsaved work a session left. */
  async function recover(draft: Draft): Promise<void> {
    const path = draft.path !== null && !findOpen(draft.path) ? draft.path : null;
    const ovi: OpenOVI = registry.open({ path, initialText: draft.text }).entry;
    // Unsaved from the start: against its file, which its windows would otherwise take for what they load, or for good.
    if (path) ovi.saved = (await workspace.read(path)) ?? "";
    else ovi.unsavedFromStart = true;
    ovi.current = draft.text;
    openWindows(ovi);
    drafts.write(ovi.id, () => unsavedOf(ovi));
    await drafts.discard(draft);
  }

  const choosablePaths = async () => (await workspace.list()).map((file) => file.path).filter((path) => !path.endsWith(".css"));

  /** Asks for a file of the workspace; for a node of the OVI `except`, neither that one nor a project. Null for Cancel. */
  async function choosePath(title: string, except?: string): Promise<string | null> {
    const own = except && oviOf(except)?.path;
    return askPath({ title, action: "Open", paths: (await choosablePaths()).filter((path) => !except || (path !== own && !isProjectPath(path))), allowNew: false });
  }

  async function askAndOpen(): Promise<void> {
    const path = await choosePath("Open");
    if (path) await openPath(path);
  }

  // ——— Changes and saving ———

  const unsavedOf = (ovi: OpenOVI): Unsaved | null => (isDirty(ovi) && ovi.current !== null ? { path: ovi.path, name: oviName(ovi), text: ovi.current } : null);
  const followDraft = (ovi: OpenOVI) => drafts.follow(ovi.id, () => unsavedOf(ovi));
  const refresh = (ovi: OpenOVI) => open.get(ovi.id)?.windows.updateTitles();

  function changed(id: string, text: string): void {
    const ovi = oviOf(id);
    if (!ovi) return;
    const previous = ovi.current;
    recordChange(ovi, text);
    followDraft(ovi);
    refresh(ovi);
    if (ovi.path && changesWhatCallersSee(previous, text)) events.tell("edited", { id, key: keyOf(ovi) }, { except: id });
  }

  /** Where the OVI is to be written, asking when it has no file, it is a Save As or its file is read only; null for Cancel. */
  async function savePath(ovi: OpenOVI, saveAs: boolean): Promise<string | null> {
    if (ovi.path && !saveAs && !isInLibrary(ovi.path)) return ovi.path;
    const name = oviName(ovi);
    const proposal: string = saveAsProposal(ovi.path && !isInLibrary(ovi.path) ? ovi.path : null, name);
    return askSavePlace(workspace, {
      title: `Save ${name} as`,
      proposal: !ovi.path && ovi.projectFolder ? `${ovi.projectFolder}/${proposal}` : proposal,
      paths: (await choosablePaths()).filter(isOVIFile),
      complete: savePathFor,
      current: ovi.path,
      isOpen: (path) => !!findOpen(path),
      refuse: refuseSave,
    });
  }

  async function refuseSave(detail: string): Promise<null> {
    await showMessage({ message: "The OVI could not be saved.", detail });
    return null;
  }

  /** Writes `text` as the OVI's file; its subOVIs' paths follow it to where it is written. Null when it was not saved. */
  async function write(ovi: OpenOVI, text: string, saveAs: boolean): Promise<string | null> {
    const path = await savePath(ovi, saveAs);
    if (path === null) return null;
    const placed = withWindows(text, open.get(ovi.id)!.windows.toSave());
    const written: string = rebaseText(placed, keyOf(ovi), path);
    try {
      await workspace.write(path, written);
    } catch (error) {
      return refuseSave(`The browser refused to store it: ${(error as Error).message}`);
    }
    // Asked for with the first file: a browser may otherwise clear the workspace when it runs short of space.
    void navigator.storage?.persist?.();
    const isNewInProject = ovi.project !== undefined && !ovi.path;
    const editedMeanwhile = ovi.current !== text ? ovi.current : null;
    recordSave(ovi, path, written);
    ovi.unsavedFromStart = false;
    gettingStarted.remember(path);
    if (editedMeanwhile !== null) ovi.current = editedMeanwhile;
    if (isNewInProject) projects.oviSettled(ovi.project!, ovi.id, path);
    followDraft(ovi);
    refresh(ovi);
    events.tell("saved", { id: ovi.id, key: path });
    onFilesChanged();
    return written;
  }

  /** Save and Save As; one that still asks where is not asked again. */
  async function save(id: string, text: string, saveAs: boolean) {
    const [ovi, windows] = [oviOf(id), open.get(id)];
    if (!ovi || !windows || windows.saving) return null;
    windows.saving = true;
    try {
      const written = await write(ovi, text, saveAs);
      return written === null ? null : { ruta: keyOf(ovi), nombre: oviName(ovi), texto: written };
    } finally {
      windows.saving = false;
    }
  }

  const saveAsItIs = async (ovi: OpenOVI) => (await save(ovi.id, ovi.current ?? "", false)) !== null;

  // ——— Closing ———

  /** Solder's question before unsaved changes are lost; whether the OVI may go. */
  async function mayClose(ovi: OpenOVI): Promise<boolean> {
    if (!isDirty(ovi)) return true;
    open.get(ovi.id)?.windows.raise("front-panel");
    const text = closeDialogText(oviName(ovi));
    const { answer } = saveQuestionReply(text, await showMessage(saveQuestionBox(text)));
    if (answer === SAVE_ANSWERS.save) return saveAsItIs(ovi);
    return answer === SAVE_ANSWERS.dontSave;
  }

  async function close(id: string, { force = false } = {}): Promise<void> {
    const ovi = oviOf(id);
    if (!ovi || (!force && !(await mayClose(ovi)))) return;
    const closing = open.get(id);
    if (!closing) return;
    open.delete(id);
    registry.close(id);
    // The last holder that lets go ends the OVI's Run.
    for (const holder of closing.holders) holder.close();
    errorDialogs.closeFor(id);
    events.drop(id);
    setReserved(id, null);
    closing.windows.close();
    activated = activated.filter((key) => idOf(key) !== id);
    if (ovi.project !== undefined && !ovi.path) projects.oviSettled(ovi.project, id, null);
    // Its callers go back to its file.
    if (ovi.path) events.tell("edited", { id, key: keyOf(ovi) });
    onFilesChanged();
    if (!open.size) gettingStarted.show();
    await drafts.forget(id);
  }

  /** Closes every OVI, asking about the unsaved ones; whether they were closed. */
  async function closeAll(): Promise<boolean> {
    const order: OpenOVI[] = closeAllOrder(list(), (ovi: OpenOVI) => Number(ovi.id));
    const ask = async (ovi: OpenOVI, affected: string[]) => {
      const text = closeAllDialogText(oviName(ovi), affected);
      return saveQuestionReply(text, await showMessage(saveQuestionBox(text)));
    };
    if (!(await askAboutEach(order, { isDirty, nameOf: oviName, ask, save: saveAsItIs }))) return false;
    for (const ovi of order) await close(ovi.id, { force: true });
    return true;
  }

  // ——— The OVIs of a project ———

  const ofProject = (project: string) => list().filter((ovi) => ovi.project === project);

  /** The project's OVIs as its Close Project asks about them and closes them. */
  const projectOVIs = (project: string) =>
    closeAllOrder(ofProject(project), (ovi: OpenOVI) => Number(ovi.id)).map((ovi: OpenOVI) => ({ name: oviName(ovi), isDirty: () => isDirty(ovi), save: () => saveAsItIs(ovi), close: () => close(ovi.id, { force: true }) }));

  /** The project was saved, or it closed (null): its OVIs say where they are. */
  function projectMoved(project: string, place: ProjectPlace | null): void {
    for (const ovi of ofProject(project)) {
      if (place) joinProject(ovi, place);
      else Object.assign(ovi, { project: undefined, instance: undefined, projectFolder: undefined });
      refresh(ovi);
      events.tell("in-project", place?.instance ?? null, { only: ovi.id });
    }
  }

  /** Saves a new OVI, asking where; its path, or null when it was not saved. */
  async function saveNew(id: string): Promise<string | null> {
    const ovi = oviOf(id);
    return ovi && (await saveAsItIs(ovi)) ? ovi.path : null;
  }

  /** Moves an OVI's file, with the paths of its subOVIs; one that is open follows it and keeps its changes. */
  async function renameFile(from: string, to: string): Promise<void> {
    const text = await workspace.read(from);
    if (text === null) throw new Error(`${from} is not in the workspace.`);
    const rebased = (old: string | null) => (old === null ? null : (rebaseText(old, from, to) as string));
    if (isInLibrary(from)) throw new Error(`${OVI_LIB_ROOT} is Solder's library, which is read only.`);
    await workspace.write(to, rebased(text)!);
    await workspace.delete(from);
    gettingStarted.forget(from);
    gettingStarted.remember(to);
    onFilesChanged();
    const ovi = findOpen(from);
    if (!ovi) return;
    Object.assign(ovi, { path: to, saved: rebased(ovi.saved), current: rebased(ovi.current) });
    followDraft(ovi);
    refresh(ovi);
    events.tell("saved", { id: ovi.id, key: to });
  }

  // ——— Runs ———

  function runningChanged(ovi: OpenOVI, running: boolean): void {
    const windows = open.get(ovi.id);
    if (!windows) return;
    windows.running = running;
    if (!running) errorDialogs.closeFor(ovi.id);
    refresh(ovi);
  }

  /** Whether a Run that asks for what the web version lacks goes on, once the person knows. */
  async function mayRun(ovi: OpenOVI, needs: Parameters<typeof missingForRun>[0]): Promise<boolean> {
    const missing = missingForRun(needs);
    if (!missing.length) return true;
    const detail = `The web version does not have ${missing.join(" or ")} yet. The OVI stops with an error when it reaches them.`;
    const { response } = await showMessage({ title: "Run", message: `${oviName(ovi)} uses what this browser cannot give it.`, detail, buttons: ["Run anyway", "Cancel"], defaultId: 1 });
    return response === 0;
  }

  /** A port of the OVI's Run for one of its windows. */
  function runPort(id: string): MessagePort {
    const { port1, port2 } = new MessageChannel();
    const ovi = oviOf(id)!;
    const holder = serveHolderOnPort(runs, id, {
      post: (message: unknown) => port1.postMessage(message),
      onMessage: (listener: (message: unknown) => void) =>
        (port1.onmessage = async ({ data }) => {
          if (data?.orden !== "run" || (await mayRun(ovi, data.compilado))) listener(data);
        }),
      onClose: () => {},
    });
    open.get(id)!.holders.push(holder);
    return port2;
  }

  function askAboutError(id: string, question: ErrorQuestion): Promise<string | null> {
    // The automatic dialog brings the Block Diagram forward, where the error is (Solder's DT-137).
    if (question.pregunta === "error-automatico") open.get(id)?.windows.focus("block-diagram");
    return errorDialogs.ask(id, question);
  }

  function setReserved(id: string, keys: string[] | null): void {
    reservations.set(id, keys);
    events.tell("reserved", reservations.keys());
  }

  // ——— Windows ———

  const windowKey = (id: string, kind: WindowKind) => `${id} ${kind}`;
  const idOf = (key: string) => key.split(" ")[0];
  const kindOf = (key: string) => key.split(" ")[1] as WindowKind;
  const hideDiagram = (id: string) => open.get(id)?.windows.hideDiagram();

  return {
    openNew, openPath, recover, choosePath, askAndOpen, changed, save, close, closeAll, runPort, askAboutError, setReserved, readText, errorDialogs, explain,
    list, hideDiagram, gettingStarted, openNewIn, projectOVIs, projectMoved, saveNew, renameFile,
    focusOVI: (id: string) => open.get(id)?.windows.focus("front-panel"),
    projectOf: (id: string) => oviOf(id)?.project,
    isOpen: (path: string) => !!findOpen(path),
    keyOf: (id: string) => keyOf(oviOf(id)!),
    async describe(id: string) {
      const ovi = oviOf(id)!;
      const windowStyle = (ovi.path && (await workspace.read(companionStylesheetPath(ovi.path)))) ?? "";
      return { id, kind: "ovi", text: ovi.initialText, key: keyOf(ovi), name: oviName(ovi), untitledNumber: ovi.untitledNumber, instance: ovi.instance ?? null, windowStyle, oviLibRoot: OVI_LIB_ROOT };
    },
    clipboard: sharedValue<string | null>(null, (text) => events.tell("clipboard", text)),
    warnings: sharedValue(false, (on) => events.tell("warnings", on)),
    reservedKeys: () => reservations.keys(),
    windowActivated(id: string, kind: WindowKind) {
      const key = windowKey(id, kind);
      activated = [key, ...activated.filter((other) => other !== key)];
      open.get(id)?.windows.raise(kind);
    },
    windowList: () => activated.map((key) => ({ key, title: titleOf(oviOf(idOf(key))!, kindOf(key)) })),
    activateWindow: (key: string) => open.get(idOf(key))?.windows.focus(kindOf(key)),
    toggleWindow: (id: string, kind: WindowKind) => open.get(id)?.windows.toggle(kind),
    dock,
    scrolled: (id: string, kind: WindowKind, origin: { x: number; y: number }) => open.get(id)?.windows.scrolled(kind, origin),
  };
}

export type EditorHost = ReturnType<typeof createEditorHost>;
