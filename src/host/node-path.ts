// What Solder's pure modules ask of Node's `path` when they run in a browser (scripts/browser-modules.ts puts it in its
// place): the last name of a path, which in the workspace is always written with "/".

export const basename = (path: string): string => path.split("/").pop()!;
