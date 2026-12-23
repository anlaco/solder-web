// The one menu bar: the menus of the window in view, as its page sends them, drawn with the page's own elements. On a
// narrow screen they are one menu, whose titles open in place.

import { rowLabel } from "../../solder/editor/src/common/native-menu-model.mjs";
import { UNAVAILABLE, unavailableRow, type UnavailableFeature } from "../host/unavailable.ts";
import type { Dock, MenuRow, PageModel } from "./dock.ts";
import { element, icon, ICONS } from "./elements.ts";

type MenuTitle = PageModel["menus"][number];

/** The browser keeps these for itself and no page hears them: a menu that showed them would lie. */
const SHORTCUTS_OF_THE_BROWSER = new Set(["Ctrl+N", "Ctrl+T", "Ctrl+W", "Ctrl+Shift+W"]);
const EDGE_GAP = 4;

interface MenuBarOptions {
  dock: Dock;
  explain: (feature: UnavailableFeature) => void;
}

export function createMenuBar(root: HTMLElement, { dock, explain }: MenuBarOptions): void {
  let menus: MenuTitle[] = [];
  let drawn = "";
  let opened: { popup: HTMLElement; from: HTMLElement } | null = null;

  function close(): void {
    opened?.popup.parentElement?.remove();
    opened?.from.setAttribute("aria-expanded", "false");
    opened = null;
  }

  /** Greyed with its reason when a browser lacks it; it says it when pressed too, for a finger sees no tip. */
  function rowElement(row: MenuRow): HTMLElement {
    if (row.rows?.length) return group(rowLabel(row), row.rows);
    const missing = unavailableRow(row.id);
    const choose = () => {
      close();
      if (missing) return explain(missing);
      dock.run({ id: row.id, from: "menu" });
    };
    const shortcut = row.shortcut && !SHORTCUTS_OF_THE_BROWSER.has(row.shortcut) ? row.shortcut : null;
    return element("button", { type: "button", role: row.checked ? "menuitemcheckbox" : "menuitem", className: row.hole || missing ? "row lacking" : "row", "aria-checked": row.checked, "aria-disabled": !!missing, title: missing ? UNAVAILABLE[missing][1] : "", disabled: !missing && !row.enabled, "data-row": row.id, onclick: choose },
      element("span", {}, rowLabel(row)), shortcut && element("kbd", {}, shortcut));
  }

  const rowElements = (rows: MenuRow[]) => rows.flatMap((row, index) => (row.separatorBefore && index ? [element("hr"), rowElement(row)] : [rowElement(row)]));

  function group(label: string, rows: MenuRow[]): HTMLElement {
    const content = element("div", { className: "group", hidden: true }, ...rowElements(rows));
    const title = element("button", { type: "button", role: "menuitem", className: "row opens", "aria-expanded": false, onclick: () => {
      content.hidden = !content.hidden;
      title.setAttribute("aria-expanded", String(!content.hidden));
    } }, label);
    return element("div", {}, title, content);
  }

  function open(from: HTMLElement, rows: () => HTMLElement[]): void {
    close();
    const popup = element("div", { className: "menu-popup", role: "menu", onkeydown: followKeys }, ...rows());
    // Over the frames, which would keep the click that closes the menu to themselves.
    document.body.append(element("div", { className: "menu-layer", onpointerdown: (event: Event) => event.target === event.currentTarget && close() }, popup));
    const { left, bottom } = from.getBoundingClientRect();
    Object.assign(popup.style, { left: `${Math.max(EDGE_GAP, Math.min(left, innerWidth - popup.offsetWidth - EDGE_GAP))}px`, top: `${bottom}px` });
    from.setAttribute("aria-expanded", "true");
    opened = { popup, from };
    popup.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }

  const titles = () => [...root.querySelectorAll<HTMLButtonElement>("[data-menu]")];

  function followKeys(event: KeyboardEvent): void {
    if (!opened) return;
    const rows = [...opened.popup.querySelectorAll<HTMLElement>("button:not(:disabled)")].filter((row) => row.offsetParent);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const sideways = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step) rows.at((rows.indexOf(document.activeElement as HTMLElement) + step) % rows.length)?.focus();
    else if (sideways) titles().at((titles().indexOf(opened.from as HTMLButtonElement) + sideways) % titles().length)?.click();
    else if (event.key === "Escape") {
      close();
      dock.focusActive();
    } else return;
    event.preventDefault();
  }

  const titleButton = (menu: MenuTitle, index: number) => {
    const show = () => open(button, () => rowElements(menus[index]!.rows));
    const button: HTMLButtonElement = element("button", { type: "button", "data-menu": menu.id, "aria-haspopup": "menu", "aria-expanded": false, disabled: !menu.rows.length, title: menu.rows.length ? "" : "Solder does not have this menu yet.", onclick: () => (opened?.from === button ? close() : show()), onpointerenter: ({ pointerType }: PointerEvent) => pointerType === "mouse" && opened && opened.from !== button && show() }, menu.label);
    return button;
  };

  const wholeMenu = () => {
    const all: HTMLButtonElement = element("button", { type: "button", id: "whole-menu", "aria-label": "Menu", "aria-haspopup": "menu", "aria-expanded": false, onclick: () => (opened ? close() : open(all, () => menus.filter(({ rows }) => rows.length).map(({ label, rows }) => group(label, rows)))) }, icon(ICONS.menu));
    return all;
  };

  dock.onChanged(() => {
    const page = dock.activePage();
    // A page still loading has sent no menus: those on screen stay, as in Solder's docked window.
    if (page && !page.model) return;
    menus = page?.model?.menus ?? [];
    const titlesDrawn = JSON.stringify(menus.map(({ id, label, rows }) => [id, label, rows.length > 0]));
    if (titlesDrawn === drawn) return;
    drawn = titlesDrawn;
    close();
    root.replaceChildren(...(menus.length ? [wholeMenu(), ...menus.map(titleButton)] : []));
  });
}
