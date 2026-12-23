// An open OVI, as Solder's registry of open OVIs keeps it (its editor/electron/ovi-registry.mjs), and its key.

import { pathKey, untitledKey } from "../../solder/editor/src/common/ovi-paths.mjs";

export interface OpenOVI {
  id: string;
  path: string | null;
  untitledNumber: number | null;
  /** What its windows load; null for a new OVI. */
  initialText: string | null;
  /** The text as it was last saved, or as it was opened. */
  saved: string | null;
  /** The text as its windows last told it. */
  current: string | null;
  /** Unsaved whatever its text is: work recovered that never had a file. */
  unsavedFromStart?: boolean;
  /** The project it is open in, what its titles say of it ("P.sdproj/My Computer") and the folder its first Save proposes. */
  project?: string;
  instance?: string;
  projectFolder?: string | null;
}

/** A project as the OVIs opened in it know it. */
export interface ProjectPlace {
  id: string;
  instance: string;
  folder: string | null;
}

/** What Solder calls an OVI by: its path or, with no file yet, a key that is no path. */
export const keyOf = (ovi: OpenOVI): string => (ovi.path ? pathKey(ovi.path) : untitledKey(ovi.id));
