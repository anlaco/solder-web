// The two windows of an open OVI, Front Panel and Block Diagram, placed as Solder places them on the desktop: where the
// OVI was saved with them, or where a new OVI's go. Each shows a page of Solder in a frame.

import { restoredBounds, savedWindows, windowRecord } from "../../solder/editor/electron/saved-windows.mjs";
import { newOVIBounds, otherWindowKind, tiledBounds } from "../../solder/editor/electron/window-layout.mjs";
import { siteUrl } from "../site.ts";
import type { Desktop } from "./desktop.ts";
import { element } from "./elements.ts";
import type { Bounds, PageWindow } from "./page-window.ts";

export const WINDOW_KINDS = ["front-panel", "block-diagram"] as const;
export type WindowKind = (typeof WINDOW_KINDS)[number];

/** The style of Solder's releases, whose sheet the build serves as the chosen one. */
const PANEL_STYLE = "solder";

/** The address of a page of Solder in a frame of its own (editor.html), with its `query`. */
export const solderPageUrl = (page: string, query: Record<string, string> = {}) => `${siteUrl("editor.html")}?${new URLSearchParams({ page, ...query })}`;

/** `bounds` made to fit in `area`: a file may come from a bigger screen. */
export const fittedBounds = (bounds: Bounds, area: Bounds): Bounds => {
  const [width, height] = [Math.min(bounds.width, area.width), Math.min(bounds.height, area.height)];
  return { width, height, x: Math.min(Math.max(bounds.x, 0), area.width - width), y: Math.min(Math.max(bounds.y, 0), area.height - height) };
};

export interface OVIWindowsOptions {
  id: string;
  /** The OVI's text, where its windows' places are saved. */
  text: string | null;
  /** How many OVIs are open already: each new one is placed a step further. */
  openCount: number;
  titleOf(kind: WindowKind): string;
  onClose(kind: WindowKind): void;
}

export function createOVIWindows(desktop: Desktop, { id, text, openCount, titleOf, onClose }: OVIWindowsOptions) {
  const area = desktop.workArea();
  const [saved, fresh] = [savedWindows(text), newOVIBounds(area, openCount)];
  const origins: Record<string, { x: number; y: number } | undefined> = {};
  const windows = {} as Record<WindowKind, PageWindow>;
  for (const kind of WINDOW_KINDS) {
    origins[kind] = saved?.[kind]?.origin;
    const content = element("iframe", { src: solderPageUrl("index.html", { ventana: kind, vi: id, panelStyle: PANEL_STYLE }), title: titleOf(kind) });
    windows[kind] = desktop.open({ title: titleOf(kind), content, bounds: fittedBounds(restoredBounds(saved?.[kind], [area], fresh[kind]), area), onClose: () => onClose(kind) });
  }
  // The Front Panel last, so that it is in front.
  desktop.raise(windows["block-diagram"]);
  desktop.focus(windows["front-panel"]);
  return {
    focus: (kind: WindowKind) => desktop.focus(windows[kind]),
    raise: (kind: WindowKind) => desktop.raise(windows[kind]),
    toggle: (kind: WindowKind) => desktop.focus(windows[otherWindowKind(kind) as WindowKind]),
    hide: (kind: WindowKind) => windows[kind].setShown(false),
    tile() {
      const bounds = tiledBounds(desktop.workArea());
      for (const kind of WINDOW_KINDS) {
        windows[kind].setBounds(bounds[kind]);
        desktop.raise(windows[kind]);
      }
    },
    scrolled: (kind: WindowKind, origin: { x: number; y: number }) => void (origins[kind] = origin),
    /** What Save writes of the windows: where each is and how far it is scrolled. */
    toSave: () => Object.fromEntries(WINDOW_KINDS.map((kind) => [kind, windowRecord(windows[kind].bounds(), origins[kind])])),
    updateTitles() {
      for (const kind of WINDOW_KINDS) windows[kind].setTitle(titleOf(kind));
      desktop.redraw();
    },
    close: () => WINDOW_KINDS.forEach((kind) => desktop.close(windows[kind])),
  };
}

export type OVIWindows = ReturnType<typeof createOVIWindows>;
