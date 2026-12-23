// What Solder's windows can ask for and the web version does not have. It says so instead of doing nothing.

/** Each function, by the name of what a person pressed, and why it is not here. */
export const UNAVAILABLE = Object.freeze({
  newDialog: ["New...", "The web version makes only OVIs, with New OVI. Type definitions, polymorphic OVIs and global variables are not in it yet."],
  projects: ["Projects", "Projects are not in the web version yet: OVIs are kept in the workspace, in folders."],
  options: ["Options", "The web version has no options yet."],
  typeDefinitions: ["Type definitions", "The web version uses the type definitions an OVI follows, but does not make or edit them yet."],
  globals: ["Global variables", "Global variables are not in the web version yet."],
  polymorphic: ["Polymorphic OVIs", "The web version uses polymorphic OVIs, but does not edit them yet."],
  libraries: ["Libraries", "A browser cannot call the libraries of the computer (.dll, .so)."],
  diskFiles: ["Files of the computer", "A browser gives a page no path to the files of the computer."],
} as const);

export type UnavailableFeature = keyof typeof UNAVAILABLE;

/** The rows of Solder's menu bar that ask for one of them, by the last part of their ids. */
const UNAVAILABLE_ROWS: Record<string, UnavailableFeature> = {
  new: "newDialog",
  "create-project": "projects",
  "open-project": "projects",
  "save-project": "projects",
  "close-project": "projects",
  "show-project": "projects",
  options: "options",
  "customize-control": "typeDefinitions",
};

/** What a row of the menu bar needs and the web version does not have, if anything. */
export const unavailableRow = (id: string): UnavailableFeature | undefined => UNAVAILABLE_ROWS[id.slice(id.lastIndexOf(".") + 1)];

/** An answer that never comes: whoever asked goes no further, as with a dialog left open, and nothing is changed. */
export const noAnswer = <Value>() => new Promise<Value>(() => {});
