// How the page's parts share the browser's window. Wide: the files at the left, the OVI's windows beside them, with
// Solder's own limits and proportions (dock-sizes.mjs). Narrow, as a phone: one thing at a time, and the files are home.

import { DIVIDERS, createSplitterDrag, horizontalLayout, resetDivider, sanitizeSizes } from "../../solder/editor/electron/dock-sizes.mjs";
import type { Dock } from "./dock.ts";

const STORAGE_KEY = "solder-web.layout";
/** A phone, upright or on its side. */
const NARROW = "(max-width: 760px), (max-height: 480px) and (pointer: coarse)";
const TOUCH = "(pointer: coarse)";

interface LayoutParts {
  dock: Dock;
  /** The middle's splitter and the files' one. */
  splitters: { explorer: HTMLElement; panes: HTMLElement };
}

function storedLayout(): { files: boolean; sizes: { explorerWidth: number; splitRatio: number } } {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return { files: stored.files !== false, sizes: sanitizeSizes(stored.sizes) };
  } catch {
    return { files: true, sizes: sanitizeSizes(null) };
  }
}

export function createLayout({ dock, splitters }: LayoutParts) {
  const [narrow, touch] = [matchMedia(NARROW), matchMedia(TOUCH)];
  let { files, sizes } = storedLayout();
  const drag = createSplitterDrag();
  const store = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ files, sizes }));
  /** Whether the left of the page is in view; on a phone it takes the OVIs' place. */
  const isSideShown = () => (narrow.matches ? dock.isHome() : files);
  const arrangement = () => ({ width: innerWidth, hasExplorer: files, split: dock.isSplit() });

  function place(): void {
    const { classList, style } = document.body;
    classList.toggle("narrow", narrow.matches);
    classList.toggle("touch", touch.matches || narrow.matches);
    classList.toggle("home", dock.isHome());
    classList.toggle("files-shown", isSideShown());
    classList.toggle("with-toolbar", dock.activePage() !== null);
    const columns = horizontalLayout(innerWidth, arrangement(), sizes);
    style.setProperty("--files-width", `${columns.explorerWidth}px`);
    style.setProperty("--first-pane-width", `${columns.firstPaneWidth}px`);
    style.setProperty("--middle-width", `${columns.middleWidth}px`);
  }

  function followSplitter(divider: string, splitter: HTMLElement): void {
    splitter.onpointerdown = (press) => {
      if (press.button !== 0) return;
      // Captured, so that no frame takes the pointer when it passes over it.
      splitter.setPointerCapture(press.pointerId);
      drag.begin(divider, press.clientX, horizontalLayout(innerWidth, arrangement(), sizes));
    };
    splitter.onpointermove = ({ clientX }) => {
      const dragged = drag.move(clientX, sizes, arrangement());
      if (!dragged) return;
      sizes = dragged;
      place();
    };
    splitter.onlostpointercapture = () => void (drag.end() && store());
    splitter.ondblclick = () => {
      sizes = resetDivider(sizes, divider);
      store();
      place();
    };
  }
  followSplitter(DIVIDERS.EXPLORER, splitters.explorer);
  followSplitter(DIVIDERS.PANES, splitters.panes);

  /** The keyboard of a phone covers the page in some browsers instead of making it smaller. */
  const followKeyboard = () => document.body.style.setProperty("--page-height", `${Math.round(visualViewport!.height)}px`);
  visualViewport?.addEventListener("resize", followKeyboard);
  addEventListener("resize", place);
  for (const query of [narrow, touch]) query.addEventListener("change", place);
  dock.onChanged(place);
  place();

  return {
    isNarrow: () => narrow.matches,
    isSideShown,
    showSide() {
      if (narrow.matches) return dock.setHome(true);
      files = true;
      store();
      dock.redraw();
    },
    /** The Files button: on a phone the files take the OVIs' place, and give it back. */
    toggleSide() {
      if (narrow.matches) return dock.setHome(!dock.isHome());
      files = !files;
      store();
      dock.redraw();
    },
  };
}

export type Layout = ReturnType<typeof createLayout>;
