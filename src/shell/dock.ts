// The docked view, as Solder's docked window on the desktop: a tab for each open OVI and, under the tabs, its Front
// Panel, its Block Diagram or both. The Project Explorer at the left (side.ts) shares the menus and the toolbar with them.

import { otherWindowKind } from "../../solder/editor/electron/window-layout.mjs";
import { WINDOW_KINDS, type WindowKind } from "./ovi-pages.ts";
import { activeTab, noTabs, showTab, withoutTab } from "./tabs.ts";

/** A row of a menu, as Solder's pages send it (native-menu-model.mjs). */
export interface MenuRow {
  id: string;
  label: string;
  shortcut: string | null;
  enabled: boolean;
  checked: boolean;
  /** Solder has not built it yet. */
  hole: boolean;
  separatorBefore: boolean;
  rows: MenuRow[] | null;
}

/** What a docked page sends for the one menu bar and the one toolbar. */
export interface PageModel {
  menus: { id: string; label: string; hole: boolean; rows: MenuRow[] }[];
  toolbar: { kind: WindowKind; windowClasses: string; html: string } | null;
}

/** Where in a toolbar button a click fell, as docked-page.mjs takes it. */
export interface ToolbarPlace {
  x: number;
  y: number;
  clientX: number;
}

/** A command for a docked page: a row of its menus or a button of its toolbar. */
export interface PageCommand {
  id: string;
  from: "menu" | "toolbar" | "toolbar-context";
  at?: ToolbarPlace;
}

/** What a page of Solder lets the shell do with its canvas (src/host/canvas-view.ts). */
export interface CanvasView {
  /** Shows the whole width of what is drawn, if it can be read at that size. */
  fit(): Promise<void>;
  openPalette(): Promise<void>;
}

export interface DockedPage {
  kind: WindowKind | "project";
  root: HTMLElement;
  frame: HTMLIFrameElement;
  zoom: number;
  model: PageModel | null;
  run: ((command: PageCommand) => void) | null;
  canvas: CanvasView | null;
}

interface DockedOVI {
  pages: Record<WindowKind, DockedPage>;
  label: () => { text: string; running: boolean };
  onClose: () => void;
}

const ZOOM = { least: 0.4, most: 2 };

/** `isSideShown`: whether the left of the page, where a Project Explorer is, can be seen. */
export function createDock(area: HTMLElement, isSideShown: () => boolean) {
  let tabs = noTabs();
  let isSplit = false;
  /** Home covers the OVIs: it is what there is with none open, and it can be called back. */
  let isHome = true;
  let explorer: DockedPage | null = null;
  /** The explorer was used after the OVIs: the menus are its own. */
  let isExplorerActive = false;
  const ovis = new Map<string, DockedOVI>();
  const listeners = new Set<() => void>();

  const pageOf = (id: string, kind: WindowKind) => ovis.get(id)?.pages[kind];
  const shownKind = () => activeTab(tabs)?.shown ?? null;
  /** The window of an OVI in view. */
  const oviPage = () => (isHome || tabs.active === null ? null : (pageOf(tabs.active, shownKind()!) ?? null));
  const shownExplorer = () => (explorer && isSideShown() ? explorer : null);
  /** The page whose menus and toolbar are the page's: the one used last, of those in view. */
  const activePage = () => (isExplorerActive && shownExplorer()) || oviPage() || shownExplorer();

  function redraw(): void {
    if (tabs.active === null) isHome = true;
    const active = activePage();
    area.classList.toggle("split", isSplit);
    for (const [id, { pages }] of ovis) {
      for (const kind of WINDOW_KINDS) {
        pages[kind].root.classList.toggle("shown", !isHome && id === tabs.active && (isSplit || kind === shownKind()));
        pages[kind].root.classList.toggle("active", pages[kind] === active);
      }
    }
    for (const listener of listeners) listener();
  }
  const focusPage = (page: DockedPage | null) => {
    const frame = page?.frame;
    frame?.focus();
    frame?.contentWindow?.focus();
  };
  const focusActive = () => focusPage(activePage());
  /** Shows a window of an OVI, on its tab. */
  const show = (id: string, kind?: WindowKind) => {
    if (!isExplorerActive && !isHome && tabs.active === id && (!kind || shownKind() === kind)) return;
    isExplorerActive = false;
    isHome = false;
    tabs = showTab(tabs, id, kind);
    redraw();
  };

  return {
    onChanged: (listener: () => void) => void listeners.add(listener),
    redraw,
    open(id: string, ovi: DockedOVI) {
      ovis.set(id, ovi);
      for (const kind of WINDOW_KINDS) area.append(ovi.pages[kind].root);
      show(id);
    },
    close(id: string) {
      for (const page of Object.values(ovis.get(id)?.pages ?? {})) page.root.remove();
      ovis.delete(id);
      tabs = withoutTab(tabs, id);
      redraw();
    },
    show,
    focus(id: string, kind?: WindowKind) {
      show(id, kind);
      focusActive();
    },
    focusActive,
    /** Goes back to the OVI in view, or to the last one. */
    focusOVI() {
      if (tabs.active !== null) show(tabs.active);
      focusActive();
    },
    /** The Project Explorer in view at the left, or null for the files. */
    setExplorer(page: DockedPage | null) {
      explorer = page;
      if (!page) isExplorerActive = false;
      redraw();
    },
    activateExplorer() {
      if (isExplorerActive) return;
      isExplorerActive = true;
      redraw();
    },
    focusExplorer() {
      isExplorerActive = true;
      redraw();
      focusPage(explorer);
    },
    toggleShown() {
      if (tabs.active === null) return;
      show(tabs.active, otherWindowKind(shownKind()) as WindowKind);
      focusActive();
    },
    toggleSplit() {
      isSplit = !isSplit;
      redraw();
    },
    /** Closing a Block Diagram only hides it: its Front Panel is left alone in the tab. */
    hideDiagram(id: string) {
      isSplit = false;
      show(id, "front-panel");
      redraw();
      focusActive();
    },
    setHome(shown: boolean) {
      isHome = shown;
      redraw();
    },
    isHome: () => isHome,
    isSplit: () => isSplit,
    activePage,
    oviPage,
    shownKind,
    tabs: () => tabs.open.map(({ id }) => ({ id, ...ovis.get(id)!.label(), active: id === tabs.active && !isHome, close: ovis.get(id)!.onClose })),
    /** A page connected, or sent its menus and toolbar. */
    updatePage(id: string, kind: WindowKind, values: Partial<Pick<DockedPage, "model" | "run" | "canvas">>) {
      const page = pageOf(id, kind);
      if (!page) return;
      Object.assign(page, values);
      if (page === activePage()) redraw();
    },
    /** Gives a command to a page, the active one if it is not said, which gets the keyboard back. */
    run(command: PageCommand, page = activePage()) {
      focusPage(page);
      page?.run?.(command);
    },
    zoomOf: (id: string, kind: WindowKind) => pageOf(id, kind)?.zoom ?? 1,
    /** Draws a page bigger or smaller, and gives the zoom it was left at. */
    setZoom(id: string, kind: WindowKind, wanted: number): number {
      const page = pageOf(id, kind);
      if (!page) return 1;
      page.zoom = Math.min(ZOOM.most, Math.max(ZOOM.least, wanted));
      page.frame.style.setProperty("--zoom", String(page.zoom));
      return page.zoom;
    },
  };
}

export type Dock = ReturnType<typeof createDock>;
