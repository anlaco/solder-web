// The workspace's folders. It keeps files by their paths and nothing else, so a folder is there while a file is in it.

import { inDiskOrder, type DiskEntry } from "../../solder/core/model/auto-populating.ts";

/** Every folder that holds one of the files at `paths`, at any depth, in order. */
export function foldersOf(paths: string[]): string[] {
  const folders = new Set<string>();
  for (const path of paths) for (let end = path.lastIndexOf("/"); end > 0; end = path.lastIndexOf("/", end - 1)) folders.add(path.slice(0, end));
  return [...folders].sort((first, second) => first.localeCompare(second));
}

/** The files right inside `folder`, by name. */
export const filesIn = (paths: string[], folder: string): string[] =>
  paths.filter((path) => path.slice(0, path.lastIndexOf("/")) === folder).map((path) => path.slice(folder.length + 1));

/** What `folder` holds, as Solder lists a folder of the disk; `stored` says how a project stores a path. */
export function listFolder(paths: string[], folder: string, stored: (path: string) => string): DiskEntry[] {
  const inside = paths.filter((path) => path.startsWith(`${folder}/`));
  const byName = Map.groupBy(inside, (path) => path.slice(folder.length + 1).split("/")[0]!);
  return inDiskOrder([...byName].map(([name, files]) => {
    const path = `${folder}/${name}`;
    if (files.includes(path)) return { name, path: stored(path) };
    return { name, path: stored(path), folder: true, entries: listFolder(files, path, stored) };
  }));
}
