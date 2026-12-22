// Solder's Getting Started window: shown at the start and when no OVI is open, as on the desktop. What it remembers, the
// files opened last and its carousel's page, is kept in the browser.

import { nextCarouselPage, parseStartState, rememberFile } from "../../solder/editor/src/getting-started/start-state.mjs";
import type { Desktop } from "./desktop.ts";
import { element } from "./elements.ts";
import { solderPageUrl } from "./ovi-windows.ts";
import { TITLE_BAR_HEIGHT, type PageWindow } from "./page-window.ts";

const STORAGE_KEY = "solder-web.getting-started";
/** What its page draws, menu bar included: GETTING_STARTED_SIZE of Solder's main process. */
const PAGE_SIZE = { width: 837, height: 526 };

interface StartState {
  recentFiles: string[];
  carouselPage: number;
}

export function createGettingStarted(desktop: Desktop, version: string) {
  let state: StartState = parseStartState(localStorage.getItem(STORAGE_KEY));
  let window: PageWindow | null = null;
  let onChanged: ((state: StartState) => void) | null = null;
  const change = (next: StartState) => {
    state = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    onChanged?.(state);
  };
  const open = () => {
    const area = desktop.workArea();
    const [width, height] = [PAGE_SIZE.width, PAGE_SIZE.height + TITLE_BAR_HEIGHT];
    const content = element("iframe", { src: solderPageUrl("getting-started.html"), title: "Getting Started" });
    const bounds = { width, height, x: Math.max(0, Math.round((area.width - width) / 2)), y: Math.max(0, Math.round((area.height - height) / 2)) };
    return desktop.open({ title: "Solder", content, bounds, resizable: false, listed: false, onClose: () => window?.setShown(false) });
  };
  return {
    state: () => ({ ...state, version }),
    listen: (callback: (state: StartState) => void) => void (onChanged = callback),
    remember: (path: string) => change(rememberFile(state, path)),
    forget: (path: string) => change({ ...state, recentFiles: state.recentFiles.filter((file) => file !== path) }),
    show() {
      change(nextCarouselPage(state));
      desktop.focus((window ??= open()));
    },
    hide: () => window?.setShown(false),
  };
}

export type GettingStarted = ReturnType<typeof createGettingStarted>;
