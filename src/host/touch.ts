// Fingers for a page of Solder, which knows only the mouse. A tap is a click and holding is a right click; a drag moves
// what is under it, or the canvas when there is nothing; two fingers move and zoom. It runs in the page's frame.

import { mouseEvent, type FrameCanvasView, type Point, type Zoom } from "./canvas-view.ts";

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 350;
/** How far a finger may stray and still be a tap. */
const TAP_REACH = 10;

/** What a browser already answers to by touch. */
const NATIVE = "input, textarea, select";
/** What the wheel scrolls outside the canvas. */
const LISTS = ".menu-contextual, .ficha-lista";
/** Everything on the canvas that a press acts on: the parts Solder's own hit tests look for. */
const DRAWN = "[data-nodo], [data-etiqueta], [data-cable], [data-casilla], .asa, .item-menu, .paleta, .barra-desplazamiento";

type Mode = "waiting" | "canvas" | "list" | "mouse" | "two-fingers" | "over";

interface Gesture {
  mode: Mode;
  start: Point;
  last: Point;
  target: Element;
  hold: ReturnType<typeof setTimeout> | undefined;
  /** Of two fingers: how far apart they were and the zoom then, both on the screen. */
  spread: number;
  zoom: number;
}

const pointOf = (touch: Touch): Point => ({ x: touch.clientX, y: touch.clientY });
const distance = (first: Point, second: Point) => Math.hypot(first.x - second.x, first.y - second.y);
const middle = (first: Point, second: Point): Point => ({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 });
const elementAt = ({ x, y }: Point): Element => document.elementFromPoint(x, y) ?? document.documentElement;
const fire = (type: string, at: Point, options: MouseEventInit = {}, target = elementAt(at)) => target.dispatchEvent(mouseEvent(type, at.x, at.y, options));

/** What a drag that starts on `target` does. */
function modeOf(target: Element): Mode {
  if (target.closest(LISTS)) return "list";
  return target.closest(".lienzo") && !target.closest(DRAWN) ? "canvas" : "mouse";
}

/** The nearest element that holds both ends of a press, where a browser gives the click. */
function commonAncestor(first: Element, second: Element): Element {
  let ancestor: Element | null = first.isConnected ? first : null;
  while (ancestor && !ancestor.contains(second)) ancestor = ancestor.parentElement;
  return ancestor ?? document.documentElement;
}

function tap(at: Point, count: number): void {
  fire("mousemove", at);
  const pressed = elementAt(at);
  fire("mousedown", at, { detail: count, buttons: 1 }, pressed);
  const released = elementAt(at);
  fire("mouseup", at, { detail: count }, released);
  fire("click", at, { detail: count }, commonAncestor(pressed, released));
  restPointer(at);
}

/** A finger that lifts hovers over nothing: the page takes its tip strip away, and keeps the pointer's place. */
const restPointer = (at: Point) => fire("mousemove", at, {}, document.documentElement);

export function followTouches({ canvas, zoom, onTouched }: { canvas: FrameCanvasView; zoom: Zoom; onTouched: () => void }): void {
  let gesture: Gesture | null = null;
  let lastTap = { time: 0, at: { x: 0, y: 0 }, count: 0 };

  async function openMenu(at: Point, target: Element): Promise<void> {
    fire("contextmenu", target.closest(".lienzo") ? await canvas.zoomToRead(at, target) : at, { button: 2 });
    onTouched();
  }

  function begin(touch: Touch, target: Element): void {
    const at = pointOf(touch);
    const hold = setTimeout(() => {
      if (gesture?.mode !== "waiting") return;
      gesture.mode = "over";
      navigator.vibrate?.(10);
      void openMenu(at, target);
    }, HOLD_MS);
    gesture = { mode: "waiting", start: at, last: at, target, hold, spread: 0, zoom: 1 };
  }

  function beginTwoFingers(first: Point, second: Point): void {
    clearTimeout(gesture?.hold);
    if (gesture?.mode === "mouse") fire("mouseup", gesture.last);
    const at = middle(first, second);
    gesture = { mode: "two-fingers", start: at, last: at, target: document.body, hold: undefined, spread: distance(first, second) * zoom.get(), zoom: zoom.get() };
  }

  /** Points are the page's, and the page grows with the zoom: what the fingers hold is kept under them. */
  function moveTwoFingers(current: Gesture, first: Point, second: Point): void {
    const before = zoom.get();
    const after = zoom.set((current.zoom * distance(first, second) * before) / current.spread);
    const held = middle(first, second);
    const at = { x: (held.x * before) / after, y: (held.y * before) / after };
    canvas.scrollBy(current.last.x - at.x, current.last.y - at.y);
    current.last = at;
  }

  function moveOne(current: Gesture, at: Point): void {
    if (current.mode === "waiting") {
      if (distance(current.start, at) < TAP_REACH) return;
      clearTimeout(current.hold);
      current.mode = modeOf(current.target);
      if (current.mode === "mouse") {
        fire("mousemove", current.start);
        fire("mousedown", current.start, { detail: 1, buttons: 1 });
      }
    }
    if (current.mode === "mouse") fire("mousemove", at, { buttons: 1 });
    if (current.mode === "canvas") canvas.scrollBy(current.last.x - at.x, current.last.y - at.y);
    if (current.mode === "list") elementAt(current.start).dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: current.last.y - at.y }));
    current.last = at;
  }

  function endTap(at: Point): void {
    const isNext = performance.now() - lastTap.time < DOUBLE_TAP_MS && distance(at, lastTap.at) < 2 * TAP_REACH;
    lastTap = { time: performance.now(), at, count: isNext ? lastTap.count + 1 : 1 };
    tap(at, lastTap.count);
  }

  const listen = (type: "touchstart" | "touchmove" | "touchend" | "touchcancel", listener: (event: TouchEvent) => void) =>
    document.addEventListener(type, (event) => {
      if ((event.target as Element).closest(NATIVE)) return;
      // The browser would otherwise add its own mouse, scrolling and zoom to ours.
      event.preventDefault();
      listener(event);
    }, { passive: false });

  listen("touchstart", ({ touches, target }) => {
    window.focus();
    if (touches.length === 1) begin(touches[0]!, target as Element);
    else if (touches.length === 2) beginTwoFingers(pointOf(touches[0]!), pointOf(touches[1]!));
  });
  listen("touchmove", ({ touches }) => {
    if (gesture?.mode === "two-fingers" && touches.length === 2) moveTwoFingers(gesture, pointOf(touches[0]!), pointOf(touches[1]!));
    else if (gesture && touches.length === 1) moveOne(gesture, pointOf(touches[0]!));
  });
  listen("touchend", ({ touches }) => {
    clearTimeout(gesture?.hold);
    if (gesture?.mode === "waiting") endTap(gesture.start);
    if (gesture?.mode === "mouse") {
      fire("mouseup", gesture.last);
      restPointer(gesture.last);
    }
    // The finger left of two does nothing until it lifts as well.
    if (touches.length && gesture) gesture.mode = "over";
    else gesture = null;
    onTouched();
  });
  listen("touchcancel", () => {
    clearTimeout(gesture?.hold);
    if (gesture?.mode === "mouse") fire("mouseup", gesture.last);
    gesture = null;
  });
}
