// The windows of the page and which of them is in front, with the bar that lists them, as a system's desktop has.

import { element } from "./elements.ts";
import { createPageWindow, type PageWindow, type WindowOptions } from "./page-window.ts";

export function createDesktop(area: HTMLElement, list: HTMLElement) {
  /** From the back to the front. */
  let order: PageWindow[] = [];
  /** In the order they were opened, which is the bar's. */
  const opened = new Set<PageWindow>();

  const front = () => order.findLast((window) => window.isShown());
  const redraw = () => {
    const inFront = front();
    order.forEach((window, index) => {
      window.root.style.zIndex = String(index + 1);
      window.root.classList.toggle("active", window === inFront);
    });
    list.replaceChildren(...[...opened].map((window) => element("button", { type: "button", "data-shown": window.isShown(), "aria-pressed": window === inFront, title: window.title(), onclick: () => (window === front() ? window.setShown(false) : focus(window)) }, window.title())));
  };
  const raise = (window: PageWindow) => {
    if (window === order.at(-1) && window.isShown()) return;
    order = [...order.filter((other) => other !== window), window];
    if (!window.isShown()) window.setShown(true);
    redraw();
  };
  /** Brings a window forward and gives it the keyboard. */
  const focus = (window: PageWindow) => {
    raise(window);
    const frame = window.root.querySelector("iframe");
    frame?.focus();
    frame?.contentWindow?.focus();
  };

  addEventListener("resize", () => order.forEach((window) => window.keepReachable()));

  return {
    /** The room windows have: the whole page but the bar. */
    workArea: () => ({ x: 0, y: 0, width: area.clientWidth, height: area.clientHeight }),
    /** Opens a window, behind the others and out of sight until it is raised. */
    open(options: Omit<WindowOptions, "onPressed" | "onBorderPressed" | "onShownChanged">): PageWindow {
      const window: PageWindow = createPageWindow(area, { ...options, onPressed: () => raise(window), onBorderPressed: () => focus(window), onShownChanged: () => redraw() });
      order = [window, ...order];
      if (options.listed ?? true) opened.add(window);
      return window;
    },
    raise,
    focus,
    redraw,
    close(window: PageWindow) {
      order = order.filter((other) => other !== window);
      opened.delete(window);
      window.remove();
      redraw();
    },
  };
}

export type Desktop = ReturnType<typeof createDesktop>;
