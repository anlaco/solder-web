// What Solder's pages about projects find in `window.solder`: the Project Explorer and the Create Project dialog. This
// side of the contract of Solder's editor/electron/preload.cjs, as connect-page.ts is for the rest.

import { hasOVIsOutsideProjects } from "../../solder/editor/electron/project-dialogs.mjs";
import type { PageCommand, PageModel } from "../shell/dock.ts";
import type { EditorHost } from "./editor-host.ts";
import type { ProjectHost } from "./project-host.ts";

/** What every window of Solder can ask about projects. */
export const projectCommands = (projects: ProjectHost) => ({
  create: projects.create,
  open: () => void projects.askAndOpen(),
  windowList: async () => projects.windowList(),
  activateWindow: projects.activateWindow,
});

/** The bridge of the Create Project dialog. */
export function createProjectBridge(host: EditorHost, projects: ProjectHost) {
  return {
    createProject: {
      start: async () => ({ oviOpen: hasOVIsOutsideProjects(host.list()) }),
      finish(creation: "blank-project" | "blank-ovi") {
        projects.closeCreateDialog();
        if (creation === "blank-project") projects.createBlank();
        else host.openNew();
      },
      cancel: projects.closeCreateDialog,
    },
  };
}

/** The bridge of the Project Explorer of the project `id`. */
export function explorerBridge(host: EditorHost, projects: ProjectHost, id: string) {
  const { files } = projects;
  const path = () => projects.pathOf(id);
  const explainBuilds = <Value>(answer: Value) => async () => (host.explain("builds"), answer);
  return {
    pagePainted: () => {},
    abrir: () => host.askAndOpen(),
    salir: () => void projects.exit(),
    layout: {
      get: async () => "docked",
      set: () => host.explain("floatingWindows"),
      isPageDocked: async () => true,
      onChanged: () => {},
      onRun: (run: (command: PageCommand) => void) => projects.paneOf(id)?.update({ run }),
      sendModel: (model: PageModel) => projects.paneOf(id)?.update({ model }),
    },
    project: {
      ...projectCommands(projects),
      start: async () => projects.describe(id),
      close: () => void projects.close(id),
      error: (message: string) => void projects.failed(id, message),
      save: () => projects.save(id),
      changed: (text: string) => projects.changed(id, text),
      openItem: (request: { storedPath?: string; unsavedOvi?: string }) => projects.openItem(id, request),
      renameOvi: (storedPath: string) => projects.renameOvi(id, storedPath),
      newOvi: async () => projects.newOvi(id),
      newTypeDefinition: async () => (host.explain("typeDefinitions"), null),
      chooseFiles: () => files.chooseFiles(path()),
      chooseSnapshotFolder: () => files.chooseSnapshotFolder(path()),
      chooseAutoPopulatingFolder: () => files.chooseAutoPopulatingFolder(path()),
      chooseFolderToConnect: () => files.chooseFolderToConnect(path()),
      unableToAdd: (refused: string[]) => files.unableToAdd(path(), refused),
      readDisk: () => projects.readFiles(id),
      onRenamed: (renamed: (name: string) => void) => projects.listen(id, { renamed }),
      onRebased: (rebased: (text: string) => void) => projects.listen(id, { rebased }),
      onNewOviSaved: (newOviSaved: (saved: { entryId: string; storedPath: string }) => void) => projects.listen(id, { newOviSaved }),
      onNewOviClosed: (newOviClosed: (entryId: string) => void) => projects.listen(id, { newOviClosed }),
      onDiskChanged: (diskChanged: () => void) => projects.listen(id, { diskChanged }),
      // Only the control editor makes them, which the web does not have.
      onNewControl: () => {},
      saveForSpecification: explainBuilds(false),
      editSpecification: explainBuilds(null),
      build: explainBuilds(null),
      runApplication: explainBuilds(null),
      exploreApplication: explainBuilds(null),
    },
  };
}
