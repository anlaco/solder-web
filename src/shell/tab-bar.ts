// The bar of tabs: the switch between Front Panel and Block Diagram, the split, and a tab for each open OVI.

import type { Dock } from "./dock.ts";
import { element, icon, ICONS } from "./elements.ts";
import type { WindowKind } from "./ovi-pages.ts";

const KINDS: { kind: WindowKind; label: string; sign: string }[] = [
  { kind: "front-panel", label: "Panel", sign: ICONS.panel },
  { kind: "block-diagram", label: "Diagram", sign: ICONS.diagram },
];

/** The two buttons that say, and choose, which window of the OVI is in view. */
export function kindSwitch(dock: Dock): HTMLElement[] {
  const shown = dock.shownKind();
  return KINDS.map(({ kind, label, sign }) =>
    element("button", { type: "button", "data-kind": kind, title: `${label} (Ctrl+E)`, "aria-pressed": !dock.isHome() && (dock.isSplit() || shown === kind), disabled: shown === null, onclick: () => (shown === kind ? (dock.setHome(false), dock.focusActive()) : dock.toggleShown()) },
      icon(sign), element("span", {}, label)));
}

export function createTabBar(root: HTMLElement, dock: Dock): void {
  const tab = ({ id, text, running, active, close }: ReturnType<Dock["tabs"]>[number]) =>
    element("div", { className: "tab", "data-tab": id, "data-active": active, "data-running": running, onauxclick: (event: MouseEvent) => event.button === 1 && close() },
      element("button", { type: "button", className: "tab-name", title: text, "aria-current": active, onclick: () => dock.focus(id) }, text),
      element("button", { type: "button", className: "tab-close", title: "Close", "aria-label": `Close ${text}`, onclick: close }, icon(ICONS.close)));
  let drawn = "";
  dock.onChanged(() => {
    const state = JSON.stringify([dock.tabs(), dock.shownKind(), dock.isSplit(), dock.isHome()]);
    if (state === drawn) return;
    drawn = state;
    const split = element("button", { type: "button", id: "split", title: "Front Panel and Block Diagram side by side", "aria-label": "Split", "aria-pressed": dock.isSplit(), disabled: dock.shownKind() === null, onclick: dock.toggleSplit }, icon(ICONS.split));
    const scrolled = root.querySelector(".tab-list")?.scrollLeft ?? 0;
    const list = element("div", { className: "tab-list" }, ...dock.tabs().map(tab));
    root.replaceChildren(element("div", { className: "kind-switch", role: "group", "aria-label": "Window" }, ...kindSwitch(dock), split), list);
    list.scrollLeft = scrolled;
    list.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
