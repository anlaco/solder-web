// The page's own HTML is made with this and nothing else: text is always text, never markup, whoever wrote it.

type Child = Node | string | null | false;
type Properties = Record<string, unknown>;

/** An element with its `properties` (a listener is `onclick`; `aria-`, `data-` and `role` are attributes) and children. */
export function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, properties: Properties = {}, ...children: Child[]): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (/^(aria-|data-|role$)/.test(name)) made.setAttribute(name, String(value));
    else Object.assign(made, { [name]: value });
  }
  made.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return made;
}

const SVG = "http://www.w3.org/2000/svg";

/** A line icon of 24 by 24, from the `d` of its path; it takes the text's colour. */
export function icon(path: string): SVGSVGElement {
  const drawing = document.createElementNS(SVG, "svg");
  drawing.setAttribute("viewBox", "0 0 24 24");
  drawing.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(SVG, "path");
  line.setAttribute("d", path);
  drawing.append(line);
  return drawing;
}

export const ICONS = {
  menu: "M4 7h16M4 12h16M4 17h16",
  files: "M3 6h6l2 2h10v11H3z",
  split: "M4 5h16v14H4zM12 5v14",
  panel: "M4 5h16v14H4zM8 15v-3M12 15V9M16 15v-5",
  diagram: "M3 5h6v5H3zM15 14h6v5h-6zM9 7.5h4v9h2",
  run: "M7 5l12 7-12 7z",
  stop: "M6 6h12v12H6z",
  add: "M12 5v14M5 12h14",
  undo: "M8 5L4 9l4 4M4 9h10a5 5 0 010 10H9",
  delete: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  download: "M12 4v11M7 11l5 5 5-5M5 20h14",
  close: "M7 7l10 10M17 7L7 17",
};
