// The bar at the foot of a phone or a tablet: what a mouse does with a right click, a keyboard with its keys and a wide
// toolbar with its buttons, within reach of the thumb. Each button is a command of Solder's own menus or toolbar.

import type { Dock, DockedPage, MenuRow } from "./dock.ts";
import { element, icon, ICONS } from "./elements.ts";
import { kindSwitch } from "./tab-bar.ts";

const menuRow = (page: DockedPage | null, id: string): MenuRow | undefined => page?.model?.menus.flatMap(({ rows }) => rows).find((row) => row.id === id);
const isRunning = (page: DockedPage | null) => /\bejecutando\b/.test(page?.model?.toolbar?.windowClasses ?? "");

export function createTouchBar(root: HTMLElement, dock: Dock): void {
  const button = (name: string, sign: string, action: () => unknown, disabled: boolean) =>
    element("button", { type: "button", "data-command": name.toLowerCase(), disabled, onclick: action }, icon(sign), element("span", {}, name));

  /** Undo or Delete, as the window's Edit menu has it now. */
  function editButton(page: DockedPage | null, name: string, sign: string, command: string): HTMLElement {
    const id = `window.${page?.kind}.menu.edit.${command}`;
    return button(name, sign, () => dock.run({ id, from: "menu" }, page), !menuRow(page, id)?.enabled || isRunning(page));
  }

  let drawn = "";
  dock.onChanged(() => {
    // Of the OVI, whatever has the menus: a Project Explorer has nothing to run.
    const page = dock.oviPage();
    const running = isRunning(page);
    const edits = ["undo", "delete"].map((command) => menuRow(page, `window.${page?.kind}.menu.edit.${command}`)?.enabled);
    const state = JSON.stringify([page?.kind, !!page?.model, !!page?.canvas, dock.shownKind(), dock.isSplit(), dock.isHome(), running, edits]);
    if (state === drawn) return;
    drawn = state;
    const toolbar = (command: string) => () => dock.run({ id: `window.${page?.kind}.toolbar.${command}`, from: "toolbar" }, page);
    root.replaceChildren(
      ...kindSwitch(dock),
      running ? button("Stop", ICONS.stop, toolbar("abort-execution"), false) : button("Run", ICONS.run, toolbar("run"), !page?.model),
      button("Add", ICONS.add, () => page?.canvas?.openPalette(), !page?.canvas || running),
      editButton(page, "Undo", ICONS.undo, "undo"),
      editButton(page, "Delete", ICONS.delete, "delete"),
      button("Fit", ICONS.fit, () => page?.canvas?.fit(), !page?.canvas),
    );
  });
}
