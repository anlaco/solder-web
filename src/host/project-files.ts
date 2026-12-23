// What a project asks of the workspace: the files and folders to put in its tree, and what its tree shows of them.

import { autoPopulatingPlaces, filesOfListing } from "../../solder/core/model/auto-populating.ts";
import { fileNameOf, isProjectPath, itemsWithPaths, readProject } from "../../solder/core/model/project.ts";
import { projectDependencies } from "../../solder/editor/electron/project-dependencies.mjs";
import { addFileDialog, addFolderDialog, connectFolderDialog, renameOviDialog, unableToAddDialogText } from "../../solder/editor/electron/project-dialogs.mjs";
import { projectItemPath, snapshotOfFolder, storedProjectPath } from "../../solder/editor/electron/project-paths.mjs";
import { savePathFor } from "../../solder/editor/src/common/ovi-paths.mjs";
import { askPath, askPaths, showMessage } from "../shell/dialogs.ts";
import { filesIn, foldersOf, listFolder } from "../workspace/folders.ts";
import { OVI_LIB_ROOT, isInLibrary, type Workspace } from "../workspace/workspace.ts";
import { askSavePlace } from "./save-place.ts";

/** What these need of an open project: its file, none when it was never saved, and its text. */
export interface ProjectText {
  path: string | null;
  current: string;
}

const pathsOf = async (workspace: Workspace) => (await workspace.list()).map(({ path }) => path);

/**
 * What the tree shows of the files: Dependencies, the auto-populating folders and the project's own file.
 *
 * WORKAROUND: Solder has it as readProjectDisk in editor/electron/project-disk-requests, which reads the disk itself with
 * node:fs. This goes when that takes its reader from outside (an issue for Solder, not posted yet).
 */
export async function readProjectFiles(workspace: Workspace, { path, current }: ProjectText) {
  const paths = await pathsOf(workspace);
  const folders = new Set(foldersOf(paths));
  const project = readProject(current);
  const read = Object.fromEntries(autoPopulatingPlaces(project).map(({ item }) => {
    const folder: string = projectItemPath(path, item.path!);
    return [item.path!, { exists: folders.has(folder), entries: listFolder(paths, folder, (file) => storedProjectPath(path, file)) }];
  }));
  const stored = [...itemsWithPaths(project), ...Object.values(read).flatMap(({ entries }) => filesOfListing(entries))].map((item) => item.path!);
  const dependencies = await projectDependencies(stored.map((item) => projectItemPath(path, item)), workspace.read, OVI_LIB_ROOT, isInLibrary);
  return { dependencies, folders: read, projectFile: path };
}

export function createProjectFiles(workspace: Workspace, isOpen: (path: string) => boolean) {
  async function chooseFolder(title: string): Promise<string | null> {
    return askPath({ title, action: "Select", paths: foldersOf(await pathsOf(workspace)), allowNew: false });
  }
  return {
    /** Add ▸ File...: the files chosen, as the project stores them. */
    async chooseFiles(path: string | null): Promise<string[]> {
      const { title, buttonLabel } = addFileDialog("/");
      const files = (await pathsOf(workspace)).filter((file) => !isProjectPath(file));
      return (await askPaths({ title, action: buttonLabel, paths: files })).map((file) => storedProjectPath(path, file));
    },
    async chooseSnapshotFolder(path: string | null) {
      const folder = await chooseFolder(addFolderDialog("/").title);
      return folder && snapshotOfFolder(path, folder, filesIn(await pathsOf(workspace), folder));
    },
    async chooseAutoPopulatingFolder(path: string | null): Promise<string | null> {
      const folder = await chooseFolder(addFolderDialog("/").title);
      return folder && storedProjectPath(path, folder);
    },
    async chooseFolderToConnect(path: string | null): Promise<string | null> {
      const folder = await chooseFolder(connectFolderDialog("/").title);
      return folder && storedProjectPath(path, folder);
    },
    unableToAdd(path: string | null, refused: string[]): void {
      void showMessage(unableToAddDialogText(refused.map((stored) => ({ name: fileNameOf(stored), path: projectItemPath(path, stored) }))));
    },
    /** Where Rename... moves the OVI at `from`, or null. */
    async askNewName(from: string): Promise<string | null> {
      const { title, defaultPath } = renameOviDialog(from);
      const refuse = async (detail: string) => (await showMessage({ title: "Rename", message: "The OVI cannot be renamed.", detail }), null);
      const to = await askSavePlace(workspace, { title, proposal: defaultPath, paths: [], complete: savePathFor, current: from, isOpen, refuse });
      return to === from ? null : to;
    },
  };
}
