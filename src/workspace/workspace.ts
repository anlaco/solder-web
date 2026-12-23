// The workspace: a person's files, kept in their browser and named by absolute paths, as on a disk, so that an OVI
// finds its subOVIs by the relative paths its file stores. Solder's library of OVIs is seen in it, read only.

import { solderUrl, siteText, type Example } from "../site.ts";
import { STORES, type Database } from "./database.ts";

/** Where Solder's library of OVIs is seen (`<ovilib>` in a file). */
export const OVI_LIB_ROOT = "/ovi.lib";
/** The folder where the examples a person opens are copied. */
export const EXAMPLES_FOLDER = "/Examples";

export interface WorkspaceFile {
  path: string;
  text: string;
  /** Milliseconds since 1970. */
  modified: number;
}

export const isInLibrary = (path: string) => path.startsWith(`${OVI_LIB_ROOT}/`);

export interface Workspace {
  /** The text at `path`, or null when there is none. */
  read(path: string): Promise<string | null>;
  write(path: string, text: string): Promise<void>;
  writeAll(files: { path: string; text: string }[]): Promise<void>;
  delete(path: string): Promise<void>;
  /** Every file, by path; the library's are not a person's and are left out. */
  list(): Promise<WorkspaceFile[]>;
  /** Copies an example into the workspace, keeping what is already there, and gives the path of its main OVI. */
  copyExample(example: Example): Promise<string>;
  /** Hears of every file written or deleted. */
  onChanged(listener: () => void): void;
}

export function createWorkspace(database: Database, library: string[]): Workspace {
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());
  const libraryPaths = new Set(library.map((file) => `${OVI_LIB_ROOT}/${file}`));
  const refuseLibrary = (path: string) => {
    if (isInLibrary(path)) throw new Error(`${path} is part of Solder's library, which is read only.`);
  };
  const read = async (path: string) => {
    if (libraryPaths.has(path)) return siteText(solderUrl(path.slice(1)));
    return (await database.get<WorkspaceFile>(STORES.files, path))?.text ?? null;
  };
  const writeAll = async (files: { path: string; text: string }[]) => {
    for (const { path } of files) refuseLibrary(path);
    const modified = Date.now();
    await database.putAll(STORES.files, files.map(({ path, text }) => ({ path, text, modified })));
    changed();
  };
  return {
    read,
    writeAll,
    write: (path, text) => writeAll([{ path, text }]),
    async delete(path) {
      refuseLibrary(path);
      await database.delete(STORES.files, path);
      changed();
    },
    onChanged: (listener) => void listeners.add(listener),
    list: async () => (await database.all<WorkspaceFile>(STORES.files)).sort((first, second) => first.path.localeCompare(second.path)),
    async copyExample({ folder, files, main }) {
      const missing: { path: string; text: string }[] = [];
      for (const file of files) {
        const path = `${EXAMPLES_FOLDER}/${folder}/${file}`;
        if ((await read(path)) !== null) continue;
        const text = await siteText(solderUrl(`examples/${folder}/${file}`));
        if (text === null) throw new Error(`The example's file ${file} could not be downloaded.`);
        missing.push({ path, text });
      }
      await writeAll(missing);
      return `${EXAMPLES_FOLDER}/${folder}/${main}`;
    },
  };
}
