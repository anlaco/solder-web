// The unsaved work of each open OVI, kept in the browser a moment after every change, so that a tab closed or a
// computer that stops loses nothing. A draft never touches the OVI's file, which only Save writes.

import { isDirty, oviName } from "../../solder/editor/electron/ovi-registry.mjs";
import { STORES, type Database } from "../workspace/database.ts";
import type { OpenOVI } from "./open-ovi.ts";

export interface Draft {
  id: string;
  path: string | null;
  name: string;
  text: string;
  modified: number;
}

/** How long after a change its draft is written: a drag gives many changes a second. */
const WRITE_DELAY_MS = 400;

export function createDrafts(database: Database, onProblem: (error: Error) => void) {
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  const cancel = (id: string) => {
    clearTimeout(pending.get(id));
    pending.delete(id);
  };
  const write = (ovi: OpenOVI) => {
    cancel(ovi.id);
    const writing = isDirty(ovi) && ovi.current !== null
      ? database.put(STORES.drafts, { id: ovi.id, path: ovi.path, name: oviName(ovi), text: ovi.current, modified: Date.now() } satisfies Draft)
      : database.delete(STORES.drafts, ovi.id);
    writing.catch(onProblem);
  };
  return {
    /** The OVI changed: its draft follows in a moment. */
    follow(ovi: OpenOVI) {
      cancel(ovi.id);
      pending.set(ovi.id, setTimeout(write, WRITE_DELAY_MS, ovi));
    },
    write,
    /** Writes now what was waiting: the page is about to go. */
    flush(ovis: OpenOVI[]) {
      for (const ovi of ovis) if (pending.has(ovi.id)) write(ovi);
    },
    async forget(id: string) {
      cancel(id);
      await database.delete(STORES.drafts, id);
    },
    list: () => database.all<Draft>(STORES.drafts),
  };
}

export type Drafts = ReturnType<typeof createDrafts>;
