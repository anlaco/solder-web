// Where the site is and what it carries. Every address is relative to this file, since the site may hang from any
// folder (`/solder-web/` on GitHub Pages).

/** An example of Solder: its folder, its OVIs and the one a person opens. */
export interface Example {
  folder: string;
  files: string[];
  main: string;
}

/** What scripts/catalog.ts writes in catalog.json. */
export interface Catalog {
  version: string;
  solder: { version: string; commit: string };
  examples: Example[];
  /** The files of ovi.lib, relative to it. */
  library: string[];
}

const SITE = new URL("../", import.meta.url);

/** The address of a file of the site, given from its root. */
export const siteUrl = (file: string) => new URL(file.split("/").map(encodeURIComponent).join("/"), SITE).href;
/** The address of a file of Solder in the site. */
export const solderUrl = (file: string) => siteUrl(`solder/${file}`);

/** The text of a file of the site, or null when it is not there. */
export async function siteText(url: string): Promise<string | null> {
  const response = await fetch(url);
  return response.ok ? response.text() : null;
}

export const loadCatalog = async (): Promise<Catalog> => (await fetch(siteUrl("catalog.json"))).json();
