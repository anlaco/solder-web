// What each page of Solder finds in `window.solder`: this side of the contract of Solder's editor/electron/preload.cjs,
// whose comments say what every function is for. The operations are the editor host's; here each page gets its own.

import { readHierarchyTexts } from "../../solder/editor/src/common/ovi-paths.mjs";
import { showMessage } from "../shell/dialogs.ts";
import type { CanvasView, PageCommand, PageModel } from "../shell/dock.ts";
import type { WindowKind } from "../shell/ovi-pages.ts";
import { OVI_LIB_ROOT } from "../workspace/workspace.ts";
import type { ToolbarBridge } from "../shell/toolbar.ts";
import type { EditorHost } from "./editor-host.ts";
import type { Zoom } from "./canvas-view.ts";
import type { PageEvents } from "./page-events.ts";
import type { ErrorDialogBridge, ErrorQuestion } from "./run-error-dialogs.ts";
import { createProjectBridge, explorerBridge, projectCommands } from "./project-bridges.ts";
import type { ProjectHost } from "./project-host.ts";
import { noAnswer } from "./unavailable.ts";

type Callback = (...values: never[]) => void;

export interface ConnectedPage {
  bridge: object;
  /** A viewer's port to the Run of the page's OVI; a dialog's page has none. */
  runPort?: () => MessagePort;
  /** The canvas of an OVI's window: how it is drawn, and what the shell may ask of it. */
  canvas?: { zoom: Zoom; attach(view: CanvasView): void };
  /** A page that is a list, for fingers: the Project Explorer. */
  isTree?: boolean;
}

interface HostParts {
  host: EditorHost;
  projects: ProjectHost;
  events: PageEvents;
  toolbar: ToolbarBridge;
  isNarrow(): boolean;
}

export interface SolderWebHost {
  connectPage(query: URLSearchParams, page: Window): ConnectedPage;
}

export function createSolderWebHost({ host, projects, events, toolbar, isNarrow }: HostParts): SolderWebHost {
  return {
    connectPage(query, page) {
      const dialog = query.get("dialog");
      if (dialog) return { bridge: { runErrorDialog: host.errorDialogs.bridgeOf(dialog) satisfies ErrorDialogBridge | undefined } };
      if (query.get("page") === "dock-toolbar.html") return { bridge: { layout: toolbar } };
      if (query.get("page") === "create-project.html") return { bridge: createProjectBridge(host, projects) };
      const project = query.get("project");
      if (project) {
        page.addEventListener("focus", () => projects.activated(project));
        return { bridge: { ...unavailableFunctions(host), ...explorerBridge(host, projects, project) }, isTree: true };
      }
      if (!query.has("vi")) return { bridge: gettingStartedBridge(host, projects) };
      const [id, kind] = [query.get("vi")!, query.get("ventana") as WindowKind];
      page.addEventListener("focus", () => host.windowActivated(id, kind));
      const zoom = { get: () => host.dock.zoomOf(id, kind), set: (wanted: number) => host.dock.setZoom(id, kind, wanted) };
      let view: CanvasView | null = null;
      const canvas = { zoom, attach: (attached: CanvasView) => void (view = attached) };
      // What is drawn on a phone starts in view: its first size is a desktop's.
      const pagePainted = () => {
        host.dock.updatePage(id, kind, { canvas: view });
        if (isNarrow()) void view?.fit();
      };
      return { bridge: { ...oviPageBridge(host, projects, events, id, kind), pagePainted }, runPort: () => host.runPort(id), canvas };
    },
  };
}

/** The bridge of the Getting Started window. */
function gettingStartedBridge(host: EditorHost, projects: ProjectHost) {
  const { gettingStarted } = host;
  return {
    ...unavailableFunctions(host),
    project: projectCommands(projects),
    inicio: { iniciar: async () => gettingStarted.state(), abrirReciente: (path: string) => host.openPath(path), alCambiar: gettingStarted.listen },
    nuevoOVI: () => host.openNew(),
    abrir: () => host.askAndOpen(),
    salir: () => void projects.exit(),
  };
}

/** The bridge of a window of the OVI `id`. */
function oviPageBridge(host: EditorHost, projects: ProjectHost, events: PageEvents, id: string, kind: WindowKind) {
  const on = (event: Parameters<PageEvents["on"]>[1]) => (callback: Callback) => events.on(id, event, callback);
  const confirmed = async ({ message, detail }: { message: string; detail?: string }) => (await showMessage({ message, detail, buttons: ["OK", "Cancel"] })).response === 0;
  return {
    ...fileFunctions(host, id),
    ...windowFunctions(host, id, kind),
    ...unavailableFunctions(host),
    project: projectCommands(projects),
    projectCommand: (command: string) => projects.runForOVI(id, command),
    onInProject: on("in-project"),
    salir: () => void projects.exit(),
    confirm: confirmed,
    confirmRun: confirmed,
    errorDialogRun: (question: ErrorQuestion) => host.askAboutError(id, question),
    alGuardar: on("saved"),
    onOVIEdited: on("edited"),
    onReserved: on("reserved"),
    reservedKeys: async () => host.reservedKeys(),
    runState: (keys: string[] | null) => host.setReserved(id, keys),
    portapapeles: { guardar: host.clipboard.set, leer: async () => host.clipboard.get(), alCambiar: on("clipboard") },
    listaDeErrores: { mostrarAvisos: async () => host.warnings.get(), fijarMostrarAvisos: host.warnings.set, alCambiar: on("warnings") },
  };
}

/** Opening, saving and reading OVIs. */
function fileFunctions(host: EditorHost, id: string) {
  const readTexts = (key: string, text: string) => readHierarchyTexts(key, text, host.readText, OVI_LIB_ROOT);
  return {
    iniciar: () => host.describe(id),
    guardar: (text: string, saveAs: boolean) => host.save(id, text, saveAs),
    cambio: (text: string) => host.changed(id, text),
    abrir: () => host.askAndOpen(),
    abrirRuta: (path: string) => host.openPath(path),
    nuevoOVI: () => host.openNew(),
    elegirOVI: () => host.choosePath("Select an OVI", id),
    textosDeSubOVIs: (text: string) => readTexts(host.keyOf(id), text),
    async textosDeOVI(key: string) {
      const text = await host.readText(key);
      if (text === null) return { texts: {}, missing: [key] };
      const { texts, missing } = await readTexts(key, text);
      return { texts: { [key]: text, ...texts }, missing };
    },
    error: (detail: string) => void showMessage({ message: "The OVI cannot be opened.", detail }),
    avisar: (message: string, detail: string) => void showMessage({ message, detail }),
  };
}

/** The windows: closing them, going from one to another, and what they say about themselves. */
function windowFunctions(host: EditorHost, id: string, kind: WindowKind) {
  const nothing = () => {};
  return {
    scrolled: (origin: { x: number; y: number }) => host.scrolled(id, kind, origin),
    // Only the desktop needs them: it keeps in memory an OVI closed with its decision deferred.
    reportCallees: nothing,
    // A window style is read when its OVI opens; the workspace has no other program that changes it meanwhile.
    alCambiarEstiloVentana: nothing,
    cerrar: () => void host.close(id, { force: true }),
    cerrarVentana: () => void (kind === "block-diagram" ? host.hideDiagram(id) : host.close(id)),
    cerrarTodos: () => void host.closeAll(),
    alternarVentana: () => host.toggleWindow(id, kind),
    teselar: () => host.dock.toggleSplit(),
    inicio: { mostrar: () => host.gettingStarted.show() },
    layout: {
      get: async () => "docked",
      isPageDocked: async () => true,
      // There is no other view to switch to.
      onChanged: nothing,
      onRun: (run: (command: PageCommand) => void) => host.dock.updatePage(id, kind, { run }),
      sendModel: (model: PageModel) => host.dock.updatePage(id, kind, { model }),
    },
  };
}

/** What the web version does not have (unavailable.ts). */
function unavailableFunctions(host: EditorHost) {
  const { explain } = host;
  const explainAndStop = (feature: Parameters<typeof explain>[0]) => () => (explain(feature), noAnswer());
  const explainAndCancel = (feature: Parameters<typeof explain>[0]) => async () => (explain(feature), null);
  return {
    nuevo: () => explain("newDialog"),
    options: { open: () => explain("options") },
    makeTypeDefinition: explainAndStop("typeDefinitions"),
    newGlobalForNode: explainAndStop("globals"),
    customizeControl: () => explain("typeDefinitions"),
    chooseControl: explainAndCancel("typeDefinitions"),
    typeDefinitionName: async () => null,
    elegirBiblioteca: explainAndCancel("libraries"),
    elegirRuta: explainAndCancel("diskFiles"),
    chooseRunFile: explainAndCancel("diskFiles"),
    fileDialogRun: explainAndCancel("diskFiles"),
  };
}
