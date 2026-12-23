// Solder's Getting Started page: what the middle shows at the start and when no OVI is open. What it remembers, the files
// opened last and its carousel's page, is kept in the browser.

import { nextCarouselPage, parseStartState, rememberFile } from "../../solder/editor/src/getting-started/start-state.mjs";
import type { Dock } from "./dock.ts";
import { element } from "./elements.ts";
import { solderPageUrl } from "./ovi-pages.ts";

const STORAGE_KEY = "solder-web.getting-started";
/** What its page draws, menu bar included: GETTING_STARTED_SIZE of Solder's main process. */
const PAGE_SIZE = { width: 837, height: 526 };

interface StartState {
  recentFiles: string[];
  carouselPage: number;
}

export function createGettingStarted(root: HTMLElement, dock: Dock, version: string) {
  let state: StartState = parseStartState(localStorage.getItem(STORAGE_KEY));
  let onChanged: ((state: StartState) => void) | null = null;
  const change = (next: StartState) => {
    state = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    onChanged?.(state);
  };
  change(nextCarouselPage(state));
  const frame = element("iframe", { src: solderPageUrl("getting-started.html"), title: "Getting Started" });
  Object.assign(frame.style, { width: `${PAGE_SIZE.width}px`, height: `${PAGE_SIZE.height}px` });
  root.append(frame);
  // Its page has one size: where there is less room it is drawn smaller, never cut.
  new ResizeObserver(() => {
    const scale = Math.min(1, root.clientWidth / PAGE_SIZE.width, root.clientHeight / PAGE_SIZE.height);
    frame.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }).observe(root);
  return {
    state: () => ({ ...state, version }),
    listen: (callback: (state: StartState) => void) => void (onChanged = callback),
    remember: (path: string) => change(rememberFile(state, path)),
    forget: (path: string) => change({ ...state, recentFiles: state.recentFiles.filter((file) => file !== path) }),
    show() {
      if (dock.isHome()) return;
      change(nextCarouselPage(state));
      dock.setHome(true);
    },
  };
}

export type GettingStarted = ReturnType<typeof createGettingStarted>;
