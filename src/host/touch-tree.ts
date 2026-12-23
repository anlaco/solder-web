// Fingers for the Project Explorer: a list, which a browser scrolls and taps by itself. What it lacks everywhere is a
// right click, by holding, and the second click of a double tap. It runs in the page's frame.

import { mouseEvent } from "./canvas-view.ts";

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 350;
/** How far a finger may stray and still be a tap. */
const TAP_REACH = 10;

export function followTreeTouches(): void {
  let press: { x: number; y: number; timer: ReturnType<typeof setTimeout>; isHeld: boolean } | null = null;
  let last = { time: 0, x: 0, y: 0, count: 0 };
  const fire = (type: string, x: number, y: number, options: MouseEventInit) => document.elementFromPoint(x, y)?.dispatchEvent(mouseEvent(type, x, y, options));
  const isFar = (from: { x: number; y: number }, { clientX, clientY }: Touch) => Math.hypot(from.x - clientX, from.y - clientY) > TAP_REACH;
  const drop = () => {
    clearTimeout(press?.timer);
    press = null;
  };

  function end(event: TouchEvent): void {
    const ended = press;
    drop();
    if (!ended || (event.target as Element).closest("input")) return;
    // The browser's own click would count each tap as the first, or close the menu that holding opened.
    event.preventDefault();
    if (ended.isHeld) return;
    window.focus();
    const isNext = performance.now() - last.time < DOUBLE_TAP_MS && Math.hypot(ended.x - last.x, ended.y - last.y) < 2 * TAP_REACH;
    last = { time: performance.now(), x: ended.x, y: ended.y, count: isNext ? last.count + 1 : 1 };
    fire("click", ended.x, ended.y, { detail: last.count });
  }

  document.addEventListener("touchstart", ({ touches, target }) => {
    drop();
    if (touches.length !== 1) return;
    const { clientX: x, clientY: y } = touches[0]!;
    const timer = setTimeout(() => {
      press!.isHeld = true;
      navigator.vibrate?.(10);
      fire("contextmenu", x, y, { button: 2 });
    }, HOLD_MS);
    press = { x, y, timer, isHeld: false };
    // Heard on what was touched: the page draws itself again under the finger, and what it took away tells the document nothing.
    const touched = target as HTMLElement;
    touched.ontouchmove = (event) => {
      if (press && !press.isHeld && isFar(press, event.touches[0]!)) drop();
    };
    touched.ontouchcancel = drop;
    touched.ontouchend = end;
  }, { passive: true });
  // While a finger is down the browser has its own menu, and its own drag of a row: both would take the hold.
  for (const type of ["contextmenu", "dragstart"]) document.addEventListener(type, (event) => {
    if (!press || !event.isTrusted) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
}
