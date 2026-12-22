// The page's own HTML is made with this and nothing else: text is always text, never markup, whoever wrote it.

type Child = Node | string | null | false;
type Properties = Record<string, unknown>;

/** An element with its `properties` (a listener is `onclick`; `aria-` and `data-` ones are attributes) and children. */
export function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, properties: Properties = {}, ...children: Child[]): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (/^(aria|data)-/.test(name)) made.setAttribute(name, String(value));
    else Object.assign(made, { [name]: value });
  }
  made.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return made;
}
