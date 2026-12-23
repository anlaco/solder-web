// Which OVIs have a tab, which one is in view and which of its windows it shows. Pure.
//
// WORKAROUND: Solder has these rules in editor/electron/dock-layout, which says it is pure but also reads the
// preferences file and so imports node:fs, which no browser has. This goes when those rules can be imported alone (an
// issue for Solder, not posted yet).

import type { WindowKind } from "./ovi-pages.ts";

export interface Tab {
  id: string;
  shown: WindowKind;
}

export interface Tabs {
  open: Tab[];
  active: string | null;
}

export const noTabs = (): Tabs => ({ open: [], active: null });
export const activeTab = ({ open, active }: Tabs) => open.find(({ id }) => id === active) ?? null;

/** Brings the tab of `id` into view, making it if it has none, with its window `shown` or the one it had. */
export function showTab({ open }: Tabs, id: string, shown?: WindowKind): Tabs {
  const isOpen = open.some((tab) => tab.id === id);
  const tabs = isOpen ? open.map((tab) => (tab.id === id && shown ? { id, shown } : tab)) : [...open, { id, shown: shown ?? "front-panel" }];
  return { open: tabs, active: id };
}

/** Takes away the tab of `id`; when it was in view, the next one takes its place, or the last. */
export function withoutTab(tabs: Tabs, id: string): Tabs {
  const place = tabs.open.findIndex((tab) => tab.id === id);
  const open = tabs.open.filter((tab) => tab.id !== id);
  return { open, active: tabs.active === id ? (open[place] ?? open.at(-1))?.id ?? null : tabs.active };
}
