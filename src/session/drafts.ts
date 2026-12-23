// The unsaved work of each open OVI and project, kept in the browser a moment after every change, so that a tab closed or
// a computer that stops loses nothing. A draft never touches the file, which only Save writes.

import { STORES, type Database } from "../workspace/database.ts";

/** Work that is in no file. */
export interface Unsaved {
  path: string | null;
  name: string;
  text: string;
  /** An OVI when it does not say. */
  kind?: "project";
}

export interface Draft extends Unsaved {
  id: string;
  modified: number;
}

/** What is unsaved of something open, asked for when its draft is written; null when nothing is. */
export type UnsavedReader = () => Unsaved | null;

/** How long after a change its draft is written: a drag gives many changes a second. */
const WRITE_DELAY_MS = 400;

export function createDrafts(database: Database, onProblem: (error: Error) => void) {
  /** Solder numbers what is open from 1 in every session: without this, new work would write over the drafts left before. */
  const session = crypto.randomUUID();
  const keyOf = (id: string) => `${session} ${id}`;
  const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; read: UnsavedReader }>();
  const cancel = (id: string) => {
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
  };
  const write = (id: string, read: UnsavedReader) => {
    cancel(id);
    const unsaved = read();
    const writing = unsaved ? database.put(STORES.drafts, { ...unsaved, id: keyOf(id), modified: Date.now() } satisfies Draft) : database.delete(STORES.drafts, keyOf(id));
    writing.catch(onProblem);
  };
  return {
    /** What is open as `id` changed: its draft follows in a moment. */
    follow(id: string, read: UnsavedReader) {
      cancel(id);
      pending.set(id, { timer: setTimeout(write, WRITE_DELAY_MS, id, read), read });
    },
    write,
    /** Writes now what was waiting: the page is about to go. */
    flush() {
      for (const [id, { read }] of [...pending]) write(id, read);
    },
    /** What was open as `id` closed. */
    async forget(id: string) {
      cancel(id);
      await database.delete(STORES.drafts, keyOf(id));
    },
    /** A draft that a session left is no longer needed. */
    discard: (draft: Draft) => database.delete(STORES.drafts, draft.id),
    list: () => database.all<Draft>(STORES.drafts),
  };
}

export type Drafts = ReturnType<typeof createDrafts>;
