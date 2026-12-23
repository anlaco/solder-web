// What Solder's pure modules ask of Node's `path` when they run in a browser (scripts/browser-modules.ts puts it in its
// place). The workspace's paths are absolute and always written with "/".

export const basename = (path: string): string => path.split("/").pop()!;
export const dirname = (path: string): string => path.slice(0, path.lastIndexOf("/")) || "/";
export const join = (...parts: string[]): string => parts.filter(Boolean).join("/").replace(/\/{2,}/g, "/");

/** A path's folder, its last name and that name's two halves; a name that only starts with a dot has no extension. */
export function parse(path: string): { dir: string; base: string; name: string; ext: string } {
  const base = basename(path);
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot) : "";
  return { dir: dirname(path), base, name: base.slice(0, base.length - ext.length), ext };
}

export default { basename, dirname, join, parse };
