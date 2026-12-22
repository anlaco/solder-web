// A window inside the page: a title bar with its buttons and, under it, what it shows. It is moved by its title bar and
// resized by its edges, as a window of the system.

import { element } from "./elements.ts";

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowOptions {
  title: string;
  content: HTMLElement;
  /** The outer bounds, title bar included. */
  bounds: Bounds;
  resizable?: boolean;
  /** Whether the bar lists it; the windows with a button of their own there are not. */
  listed?: boolean;
  /** Its close button was pressed: whoever made the window decides what closing it means. */
  onClose: () => void;
  /** It wants to be in front: it was pressed. */
  onPressed: () => void;
  /** Its title bar or an edge was pressed: what it shows is to have the keyboard, which that press takes away. */
  onBorderPressed: () => void;
  /** It was minimized or restored. */
  onShownChanged?: () => void;
}

export const TITLE_BAR_HEIGHT = 30;
const MINIMUM = { width: 320, height: 160 };
/** How much of a window's title bar always stays in the page, so that it can be brought back. */
const KEPT_IN_SIGHT = 80;
const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/** Follows a drag from `press` until the button is released; the pointer is captured, so that no frame swallows it. */
function followDrag(press: PointerEvent, onMoved: (deltaX: number, deltaY: number) => void): void {
  if (press.button !== 0) return;
  const target = press.currentTarget as HTMLElement;
  target.setPointerCapture(press.pointerId);
  const ending = new AbortController();
  target.addEventListener("pointermove", (event) => onMoved(event.clientX - press.clientX, event.clientY - press.clientY), { signal: ending.signal });
  target.addEventListener("lostpointercapture", () => ending.abort(), { signal: ending.signal });
}

/** `start` with `edge` dragged by `deltaX` and `deltaY`: the opposite edge stays where it is. */
export function resizedBounds(start: Bounds, edge: string, deltaX: number, deltaY: number): Bounds {
  const width = Math.max(MINIMUM.width, start.width + (edge.includes("e") ? deltaX : edge.includes("w") ? -deltaX : 0));
  const height = Math.max(MINIMUM.height, start.height + (edge.includes("s") ? deltaY : edge.includes("n") ? -deltaY : 0));
  return {
    x: edge.includes("w") ? start.x + start.width - width : start.x,
    y: edge.includes("n") ? Math.max(0, start.y + start.height - height) : start.y,
    width,
    height,
  };
}

/** `bounds` moved so that its title bar can be reached in an area of `width` by `height`. */
export const reachableBounds = (bounds: Bounds, area: { width: number; height: number }): Bounds => ({
  ...bounds,
  x: Math.min(Math.max(bounds.x, KEPT_IN_SIGHT - bounds.width), area.width - KEPT_IN_SIGHT),
  y: Math.min(Math.max(bounds.y, 0), Math.max(0, area.height - TITLE_BAR_HEIGHT)),
});

export function createPageWindow(desktop: HTMLElement, { title, content, bounds, resizable = true, onClose, onPressed, onBorderPressed, onShownChanged }: WindowOptions) {
  let current = bounds;
  let shown = false;
  const label = element("span", { className: "window-title" }, title);
  const button = (name: string, sign: string, action: () => void) => element("button", { type: "button", tabIndex: -1, title: name, "aria-label": `${name} ${title}`, "data-window-button": name.toLowerCase(), onclick: action }, sign);
  const maximize = () => {
    if (resizable) root.classList.toggle("maximized");
  };
  const setShown = (next: boolean) => {
    shown = next;
    root.classList.toggle("shown", next);
    onShownChanged?.();
  };
  const bar = element("header", { className: "title-bar", ondblclick: (event: Event) => (event.target as Element).closest("button") || maximize() }, label,
    button("Minimize", "–", () => setShown(false)), resizable ? button("Maximize", "□", maximize) : null, button("Close", "×", onClose));
  const root = element("section", { className: "window", "aria-label": title }, bar, content);
  const place = (next: Bounds) => {
    current = reachableBounds(next, { width: desktop.clientWidth, height: desktop.clientHeight });
    Object.assign(root.style, { left: `${current.x}px`, top: `${current.y}px`, width: `${current.width}px`, height: `${current.height}px` });
  };
  bar.onpointerdown = (event) => {
    if ((event.target as Element).closest("button") || root.classList.contains("maximized")) return;
    const start = current;
    followDrag(event, (deltaX, deltaY) => place({ ...start, x: start.x + deltaX, y: start.y + deltaY }));
  };
  for (const edge of resizable ? EDGES : []) {
    const handle = element("div", { className: "resize", "data-edge": edge });
    handle.onpointerdown = (event) => {
      const start = current;
      followDrag(event, (deltaX, deltaY) => place(resizedBounds(start, edge, deltaX, deltaY)));
    };
    root.append(handle);
  }
  root.addEventListener("pointerdown", onPressed, { capture: true });
  root.addEventListener("click", ({ target }) => {
    const onButton = (target as Element).closest("button");
    if ((target as Element).closest(".title-bar, .resize") && (!onButton || onButton.dataset.windowButton === "maximize")) onBorderPressed();
  });
  desktop.append(root);
  place(bounds);
  return {
    root,
    title: () => label.textContent!,
    setTitle: (text: string) => (label.textContent = text),
    isShown: () => shown,
    setShown,
    /** Where it is, or goes back to when it is no longer maximized. */
    bounds: () => current,
    setBounds(next: Bounds) {
      root.classList.remove("maximized");
      place(next);
    },
    /** The page changed its size: the window comes back into it. */
    keepReachable: () => place(current),
    remove: () => root.remove(),
  };
}

export type PageWindow = ReturnType<typeof createPageWindow>;
