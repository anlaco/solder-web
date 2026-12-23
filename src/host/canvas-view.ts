// Moves the canvas of a page of Solder as a person would, with the wheel and the scrollbar the page already answers to:
// the page's own state is never touched. It runs in the page's frame.

/** Solder's rule for the wheel (scrolling.mjs): 100 px of `deltaY` are a notch, and a notch scrolls 30. */
const WHEEL_PER_PIXEL = 100 / 30;
/** The room left around what is drawn when it is fitted. */
const FIT_MARGIN = 12;
/** Smaller than this it cannot be read: the rest is reached by scrolling. */
const LEAST_FIT = 0.5;
/** The least a menu or a palette is opened at by touch: smaller, a finger cannot choose in it. */
const READABLE = 0.9;
/** Where the palette opens, as a share of the canvas: near a corner, so that its subpalettes find room. */
const PALETTE_PLACE = { x: 0.05, y: 0.1 };

export interface Point {
  x: number;
  y: number;
}

export interface Zoom {
  get(): number;
  /** Asks for a zoom and gives the one it was left at. */
  set(zoom: number): number;
}

/** A mouse event at a point of the page, with its exact place: the browser would round it. */
export function mouseEvent(type: string, x: number, y: number, options: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, ...options });
  Object.defineProperties(event, { clientX: { value: x }, clientY: { value: y } });
  return event;
}

const canvas = () => document.querySelector<HTMLElement>(".lienzo");
/** The page draws its scrollbars again once it has its new size. */
const resized = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/** Scrolls across by dragging the thumb of the scrollbar, the one way across the page has. */
function scrollAcross(distance: number): void {
  const thumb = document.querySelector('.barra-desplazamiento[data-axis="x"] .pulgar');
  const visible = canvas()?.getBoundingClientRect().width;
  if (!thumb || !visible) return;
  const { left, top, width } = thumb.getBoundingClientRect();
  const [x, y] = [left + width / 2, top];
  // The thumb is to its track as the view is to the whole.
  const moved = (distance * width) / visible;
  thumb.dispatchEvent(mouseEvent("mousedown", x, y));
  document.body.dispatchEvent(mouseEvent("mousemove", x + moved, y));
  document.body.dispatchEvent(mouseEvent("mouseup", x + moved, y));
}

/** The box around everything drawn on the canvas, from the canvas's corner; null when it is empty. */
function drawnBox(): { left: number; top: number; width: number } | null {
  const corner = canvas()?.getBoundingClientRect();
  const boxes = [...document.querySelectorAll(".capa-desplazada > :not(svg.cables)")].map((drawn) => drawn.getBoundingClientRect()).filter(({ width, height }) => width > 0 && height > 0);
  if (!corner || !boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.left));
  return { left: left - corner.left, top: Math.min(...boxes.map((box) => box.top)) - corner.top, width: Math.max(...boxes.map((box) => box.right)) - left };
}

export function createCanvasView(zoom: Zoom) {
  /** What the page's whole pixels left over of each scroll: slow drags would otherwise fall behind the finger. */
  const left = { x: 0, y: 0 };
  function scrollBy(x: number, y: number): void {
    const whole = { x: Math.round(x + left.x), y: Math.round(y + left.y) };
    Object.assign(left, { x: x + left.x - whole.x, y: y + left.y - whole.y });
    if (whole.y) canvas()?.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: whole.y * WHEEL_PER_PIXEL }));
    if (whole.x) scrollAcross(whole.x);
  }
  return {
    scrollBy,
    async fit(): Promise<void> {
      const box = drawnBox();
      // The strip of the scrollbar is of the page, not of the canvas, at any zoom.
      const strip = innerWidth - (canvas()?.getBoundingClientRect().width ?? innerWidth);
      zoom.set(box ? Math.min(1, Math.max(LEAST_FIT, (innerWidth * zoom.get()) / (box.width + 2 * FIT_MARGIN + strip))) : 1);
      await resized();
      const placed = drawnBox();
      if (placed) scrollBy(placed.left - FIT_MARGIN, placed.top - FIT_MARGIN);
    },
    /**
     * Zooms in, if it is needed to read, on what is at `at`, and gives where that is then. `target` is what is there:
     * at the end of the scroll the canvas may not come far enough to keep it under the finger.
     */
    async zoomToRead(at: Point, target: Element): Promise<Point> {
      const before = zoom.get();
      if (before >= READABLE) return at;
      const box = target.getBoundingClientRect();
      const ratio = before / zoom.set(READABLE);
      await resized();
      const held = { x: at.x * ratio, y: at.y * ratio };
      scrollBy(at.x - held.x, at.y - held.y);
      if (target === canvas() || !target.isConnected) return held;
      const moved = target.getBoundingClientRect();
      return { x: at.x + moved.left - box.left, y: at.y + moved.top - box.top };
    },
    /** A right click on the empty canvas, which opens Controls or Functions. */
    async openPalette() {
      if (zoom.get() < READABLE) {
        zoom.set(READABLE);
        await resized();
      }
      const box = canvas()?.getBoundingClientRect();
      if (box) canvas()!.dispatchEvent(mouseEvent("contextmenu", box.left + box.width * PALETTE_PLACE.x, box.top + box.height * PALETTE_PLACE.y, { button: 2 }));
    },
  };
}

export type FrameCanvasView = ReturnType<typeof createCanvasView>;
