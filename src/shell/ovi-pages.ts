// The two windows of an open OVI, Front Panel and Block Diagram, as pages of its tab. Each is a page of Solder in a frame.

import { savedWindows, windowRecord } from "../../solder/editor/electron/saved-windows.mjs";
import { newOVIBounds, otherWindowKind } from "../../solder/editor/electron/window-layout.mjs";
import { siteUrl } from "../site.ts";
import type { Dock, DockedPage } from "./dock.ts";
import { element } from "./elements.ts";

export const WINDOW_KINDS = ["front-panel", "block-diagram"] as const;
export type WindowKind = (typeof WINDOW_KINDS)[number];

/** The style of Solder's releases, whose sheet the build serves as the chosen one. */
const PANEL_STYLE = "solder";

/**
 * The screen a new OVI's windows are placed for in its file. Here they are tabs and have no place, but the desktop opens
 * the same file with windows, and this browser's size (a phone's, say) means nothing there.
 */
export const DESKTOP_SCREEN = { x: 0, y: 0, width: 1600, height: 900 };

/** The address of a page of Solder in a frame of its own (editor.html), with its `query`. */
export const solderPageUrl = (page: string, query: Record<string, string> = {}) => `${siteUrl("editor.html")}?${new URLSearchParams({ page, ...query })}`;

export interface OVIPagesOptions {
  id: string;
  /** The OVI's text, where its windows' places are saved. */
  text: string | null;
  /** How many OVIs are open already: on the desktop each new one is placed a step further. */
  openCount: number;
  titleOf(kind: WindowKind): string;
  label(): { text: string; running: boolean };
  onClose(): void;
}

function createPage(id: string, kind: WindowKind, title: string): DockedPage {
  const frame = element("iframe", { src: solderPageUrl("index.html", { ventana: kind, vi: id, panelStyle: PANEL_STYLE }), title });
  return { kind, frame, root: element("section", { className: "pane", "data-kind": kind, "aria-label": title }, frame), zoom: 1, model: null, run: null, canvas: null };
}

export function createOVIPages(dock: Dock, { id, text, openCount, titleOf, label, onClose }: OVIPagesOptions) {
  const saved = savedWindows(text);
  const fresh = newOVIBounds(DESKTOP_SCREEN, openCount);
  const origins = Object.fromEntries(WINDOW_KINDS.map((kind) => [kind, saved?.[kind]?.origin]));
  const pages = Object.fromEntries(WINDOW_KINDS.map((kind) => [kind, createPage(id, kind, titleOf(kind))])) as Record<WindowKind, DockedPage>;
  dock.open(id, { pages, label, onClose });
  dock.focusActive();
  return {
    focus: (kind: WindowKind) => dock.focus(id, kind),
    raise: (kind: WindowKind) => dock.show(id, kind),
    toggle: (kind: WindowKind) => dock.focus(id, otherWindowKind(kind) as WindowKind),
    hideDiagram: () => dock.hideDiagram(id),
    scrolled: (kind: WindowKind, origin: { x: number; y: number }) => void (origins[kind] = origin),
    /** What Save writes of the windows: the places the desktop gave them, and how far each is scrolled here. */
    toSave: () => Object.fromEntries(WINDOW_KINDS.map((kind) => [kind, windowRecord(saved?.[kind] ?? fresh[kind], origins[kind])])),
    updateTitles() {
      for (const kind of WINDOW_KINDS) {
        const title = titleOf(kind);
        pages[kind].root.setAttribute("aria-label", title);
        pages[kind].frame.title = title;
      }
      dock.redraw();
    },
    close: () => dock.close(id),
  };
}

export type OVIPages = ReturnType<typeof createOVIPages>;
