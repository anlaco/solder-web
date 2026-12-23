// A finger on an object of the Front Panel while it is edited. With the mouse a press in the middle of a control types in it
// and only the few pixels of its edge move it, which a finger cannot aim at. So here one tap chooses the object, a drag
// moves it by any of its parts, and two taps edit its value. While the OVI runs, a finger operates as the mouse does.

import type { Point } from "./canvas-view.ts";
import { TYPING } from "./touch-keyboard.ts";

/** Where a press goes: Solder looks at what is pressed and, in a control, at how near its edge it is. */
export interface Press {
  target: Element;
  at: Point;
}

const OBJECT = ".objeto-panel";
const HANDLE = "[data-asa-control], [data-asa-libre], [data-asa-cluster], [data-asa-array]";
/** The OVI runs, an object is being placed or a cluster is being put in order: a press is for that. */
const BUSY = ".ejecutando, .contorno-colocar, [data-reorder-element]";
/** Inside the band of 4 px by which Solder moves a control instead of typing in it. */
const EDGE = 2;

const middleOf = (element: Element): Point => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};

/** The object a finger on `under` is for, or null when the press is for something else. */
function objectOf(under: Element): Element | null {
  // The handles of a cluster's element are drawn beside it.
  const id = under.closest<HTMLElement>(HANDLE)?.dataset.nodo;
  const object = under.closest(OBJECT) ?? (id ? document.querySelector(`${OBJECT}[data-nodo="${CSS.escape(id)}"]`) : null);
  // In the text being typed, a finger stays in it.
  return !object || document.querySelector(BUSY) || object.querySelector(TYPING) ? null : object;
}

/** The point of the object's edge nearest to `at`. */
function edgeNear(object: Element, { x, y }: Point): Point {
  const { left, top, right, bottom } = object.getBoundingClientRect();
  const edges = [
    { away: x - left, at: { x: left + EDGE, y } },
    { away: right - x, at: { x: right - EDGE, y } },
    { away: y - top, at: { x, y: top + EDGE } },
    { away: bottom - y, at: { x, y: bottom - EDGE } },
  ];
  return edges.reduce((nearest, edge) => (edge.away < nearest.away ? edge : nearest)).at;
}

const gripOf = (object: Element, at: Point): Press => ({ target: object, at: edgeNear(object, at) });

/** How one tap on `under` chooses an object, without touching its value; null when there is none to choose. */
export function chosenBy(under: Element, at: Point): Press | null {
  const object = objectOf(under);
  return object && gripOf(object, at);
}

/** How a drag from `under` takes an object with it; null for a handle, which resizes it. */
export const draggedBy = (under: Element, at: Point): Press | null => (under.closest(HANDLE) ? null : chosenBy(under, at));

/**
 * What two taps on `under` press, the first that answers: the box of the value, wherever in the control they are, or
 * the part under the finger (an arrow, a field, a Boolean's button).
 */
export function editedBy(under: Element, at: Point): [Press, Press?] {
  const object = objectOf(under);
  if (!object) return [{ target: under, at }];
  const part = under.closest("[data-k], [data-campo], [data-browse], [data-visa-dropdown], [data-daq-dropdown]");
  if (part) return [{ target: part, at: middleOf(part) }];
  const box = object.querySelector("[data-casilla]");
  const pressed = { target: under.closest(HANDLE) ? object : under, at };
  // An arrow is so near the value that a finger takes one for the other: it steps only what cannot be typed.
  return box ? [{ target: box, at: middleOf(object) }, under.closest("[data-paso]") ? pressed : undefined] : [pressed];
}
