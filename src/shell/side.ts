// The left of the page: the files and, as on the desktop, the Project Explorer of each open project, one at a time.

import type { Dock, DockedPage } from "./dock.ts";
import { element, icon, ICONS } from "./elements.ts";
import { solderPageUrl } from "./ovi-pages.ts";

interface ExplorerOptions {
  /** The window's title, and the shorter text of its tab. */
  title: string;
  label: string;
  onClose(): void;
}

interface SideParts {
  dock: Dock;
  tabs: HTMLElement;
  /** Where the explorers go, over the files. */
  explorers: HTMLElement;
  /** Brings the left of the page into view, which may be hidden. */
  showSide(): void;
}

export function createSide({ dock, tabs, explorers, showSide }: SideParts) {
  const open = new Map<string, { page: DockedPage; label: string; onClose(): void }>();
  /** The project in view, or null for the files. */
  let shown: string | null = null;

  function redraw(): void {
    tabs.hidden = !open.size;
    const tab = (id: string | null, label: string, onClose?: () => void) =>
      element("div", { className: "tab", "data-project": id ?? "", "data-active": id === shown },
        element("button", { type: "button", className: "tab-name", title: label, "aria-current": id === shown, onclick: () => (id === null ? show(null) : focus(id)) }, label),
        !!onClose && element("button", { type: "button", className: "tab-close", title: "Close Project", "aria-label": `Close ${label}`, onclick: onClose }, icon(ICONS.close)));
    tabs.replaceChildren(tab(null, "Files"), ...[...open].map(([id, { label, onClose }]) => tab(id, label, onClose)));
    explorers.hidden = shown === null;
    for (const [id, { page }] of open) page.root.classList.toggle("shown", id === shown);
  }

  function show(id: string | null): void {
    shown = id;
    redraw();
    dock.setExplorer(id === null ? null : open.get(id)!.page);
  }

  function focus(id: string): void {
    showSide();
    show(id);
    dock.focusExplorer();
  }

  return {
    showFiles: () => show(null),
    /** Opens the Project Explorer of the project `id` and gives it the keyboard. */
    open(id: string, { title, label, onClose }: ExplorerOptions) {
      const frame = element("iframe", { src: solderPageUrl("project.html", { project: id }), title });
      const page: DockedPage = { kind: "project", frame, root: element("section", { className: "pane", "data-kind": "project", "aria-label": title }, frame), zoom: 1, model: null, run: null, canvas: null };
      const entry = { page, label, onClose };
      open.set(id, entry);
      explorers.append(page.root);
      focus(id);
      return {
        focus: () => focus(id),
        /** The person went to it by themselves. */
        activated: () => shown === id && dock.activateExplorer(),
        setTitle(title: string, label: string) {
          entry.label = label;
          frame.title = title;
          page.root.setAttribute("aria-label", title);
          redraw();
          dock.redraw();
        },
        update(values: Partial<Pick<DockedPage, "model" | "run">>) {
          Object.assign(page, values);
          dock.redraw();
        },
        close() {
          page.root.remove();
          open.delete(id);
          if (shown === id) show([...open.keys()].at(-1) ?? null);
          else redraw();
        },
      };
    },
  };
}

export type Side = ReturnType<typeof createSide>;
export type ExplorerPane = ReturnType<Side["open"]>;
