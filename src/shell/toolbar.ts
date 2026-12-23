// The one toolbar row: Solder's own page for it (dock-toolbar.html), which draws the toolbar of the window in view and
// gives back its clicks.

import type { Dock, PageCommand, PageModel, ToolbarPlace } from "./dock.ts";
import { element } from "./elements.ts";
import { solderPageUrl } from "./ovi-pages.ts";

/** What the toolbar's page finds in `window.solder.layout`. */
export function createToolbar(root: HTMLElement, dock: Dock) {
  const frame = element("iframe", { src: solderPageUrl("dock-toolbar.html"), title: "Toolbar", tabIndex: -1 });
  root.append(frame);
  let draw: ((toolbar: PageModel["toolbar"]) => void) | null = null;
  let drawn = "";
  const send = () => {
    const page = dock.activePage();
    if (!draw || (page && !page.model)) return;
    const toolbar = page?.model?.toolbar ?? null;
    if (JSON.stringify(toolbar) === drawn) return;
    drawn = JSON.stringify(toolbar);
    draw(toolbar);
  };
  /** The row is as wide as the browser and the page is not: a menu that opens under a button needs its place in the page. */
  const placeInPage = (at: ToolbarPlace): ToolbarPlace => {
    const page = dock.activePage();
    if (!page) return at;
    const clientX = (at.clientX + frame.getBoundingClientRect().left - page.frame.getBoundingClientRect().left) / page.zoom;
    return { ...at, clientX: Math.max(0, clientX) };
  };
  dock.onChanged(send);
  return {
    onToolbar: (callback: NonNullable<typeof draw>) => void (draw = callback),
    requestToolbar: send,
    toolbarClick: (id: string, from: PageCommand["from"], at: ToolbarPlace) => dock.run({ id, from, at: placeInPage(at) }),
  };
}

export type ToolbarBridge = ReturnType<typeof createToolbar>;
