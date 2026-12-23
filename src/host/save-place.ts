// Where a new file goes: a path of the workspace, asked for until it is one that can be written.

import { resolveRelative } from "../../solder/editor/src/common/ovi-paths.mjs";
import { askPath, showMessage } from "../shell/dialogs.ts";
import { OVI_LIB_ROOT, isInLibrary, type Workspace } from "../workspace/workspace.ts";

export interface SavePlaceQuestion {
  title: string;
  proposal: string;
  /** The paths to choose from: the files of the same kind. */
  paths: string[];
  /** The path typed, with its extension. */
  complete(path: string): string;
  /** Where the file is now, which is never asked about. */
  current: string | null;
  isOpen(path: string): boolean;
  /** Says why the path cannot be used. */
  refuse(detail: string): Promise<null>;
}

/** The path chosen, or null for Cancel or when it cannot be used; a file that is there is only replaced after asking. */
export async function askSavePlace(workspace: Workspace, { title, proposal, paths, complete, current, isOpen, refuse }: SavePlaceQuestion): Promise<string | null> {
  const typed = await askPath({ title, action: "Save", proposal: resolveRelative("/", proposal), paths, allowNew: true });
  if (!typed) return null;
  const path: string = resolveRelative("/", complete(resolveRelative("/", `/${typed.replace(/^[/\\]+/, "")}`)));
  if (isInLibrary(path)) return refuse(`${OVI_LIB_ROOT} is Solder's library, which is read only.`);
  if (path === current) return path;
  if (isOpen(path)) return refuse(`${path} is open. Close it first, or choose another name.`);
  if ((await workspace.read(path)) === null) return path;
  const { response } = await showMessage({ title: "Save As", message: `${path} already exists.`, detail: "Do you want to replace it?", buttons: ["Replace", "Cancel"], defaultId: 1 });
  return response === 0 ? path : null;
}
