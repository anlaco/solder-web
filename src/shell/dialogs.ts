// The page's dialogs: what the system's message boxes and file dialogs are on the desktop. The options and the answer
// of `message` are those of Electron's `showMessageBox`, which Solder's save questions are written for.

import { element } from "./elements.ts";

export interface MessageOptions {
  title?: string;
  message: string;
  detail?: string;
  buttons?: string[];
  defaultId?: number;
  /** The button that Esc presses. */
  cancelId?: number;
  checkboxLabel?: string;
  checkboxChecked?: boolean;
}

export interface MessageAnswer {
  response: number;
  checkboxChecked: boolean;
}

/** Shows `dialog` over the page until it closes, and takes it away. */
function showUntilClosed(dialog: HTMLDialogElement): Promise<void> {
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve();
    }),
  );
}

/** A message with its buttons; Enter presses the default one, which has the focus. */
export async function showMessage(options: MessageOptions): Promise<MessageAnswer> {
  const { title = "Solder Web", message, detail, buttons = ["OK"], defaultId = 0, cancelId = buttons.length - 1, checkboxLabel, checkboxChecked = false } = options;
  let response = cancelId;
  const checkbox = element("input", { type: "checkbox", checked: checkboxChecked });
  const dialog = element("dialog", { className: "message" });
  const press = (index: number) => {
    response = index;
    dialog.close();
  };
  dialog.append(
    element("h2", {}, title),
    element("p", { className: "message-text" }, message),
    detail ? element("p", { className: "detail" }, detail) : "",
    checkboxLabel ? element("label", {}, checkbox, checkboxLabel) : "",
    element("div", { className: "buttons" }, ...buttons.map((label, index) => element("button", { type: "button", autofocus: index === defaultId, className: index === defaultId ? "primary" : "", onclick: () => press(index) }, label))),
  );
  await showUntilClosed(dialog);
  return { response, checkboxChecked: checkbox.checked };
}

export interface PathQuestion {
  title: string;
  /** What its button says: "Open" or "Save". */
  action: string;
  /** The path it starts with. */
  proposal?: string;
  /** The paths to choose from. */
  paths: string[];
  /** Whether a path that is not in the list may be typed: a new file. */
  allowNew: boolean;
}

/** Asks for a path of the workspace, chosen in the list or typed; null for Cancel. */
export async function askPath({ title, action, proposal = "", paths, allowNew }: PathQuestion): Promise<string | null> {
  let answer: string | null = null;
  const dialog = element("dialog", { className: "path" });
  const typed = element("input", { type: "text", value: proposal, spellcheck: false, autofocus: true, "aria-label": "Path" });
  const accept = element("button", { type: "submit", className: "primary" }, action);
  const refresh = () => (accept.disabled = allowNew ? !typed.value.trim() : !paths.includes(typed.value));
  const choose = (path: string) => {
    typed.value = path;
    refresh();
  };
  const row = (path: string) => element("li", {}, element("button", { type: "button", onclick: () => choose(path), ondblclick: () => accept.click() }, path));
  const form = element("form", { method: "dialog", onsubmit: () => (answer = typed.value.trim()) },
    element("h2", {}, title),
    paths.length ? element("ul", { className: "paths" }, ...paths.map(row)) : element("p", { className: "detail" }, "The workspace has no files yet."),
    element("label", {}, allowNew ? "Path in the workspace (a new folder is made by naming it)" : "Path in the workspace", typed),
    element("div", { className: "buttons" }, accept, element("button", { type: "button", onclick: () => dialog.close() }, "Cancel")),
  );
  typed.oninput = refresh;
  refresh();
  dialog.append(form);
  const closed = showUntilClosed(dialog);
  // The name is what a person changes: neither its folder nor its extension.
  typed.setSelectionRange(proposal.lastIndexOf("/") + 1, Math.max(proposal.lastIndexOf("."), proposal.lastIndexOf("/") + 1));
  await closed;
  return answer;
}

/** Asks for some of `paths`, several at once; none for Cancel. */
export async function askPaths({ title, action, paths }: Pick<PathQuestion, "title" | "action" | "paths">): Promise<string[]> {
  let answer: string[] = [];
  const boxes = paths.map((path) => element("input", { type: "checkbox", value: path }));
  const chosen = () => boxes.filter((box) => box.checked).map((box) => box.value);
  const accept = element("button", { type: "submit", className: "primary", disabled: true }, action);
  const dialog = element("dialog", { className: "path" });
  dialog.append(element("form", { method: "dialog", onchange: () => (accept.disabled = !chosen().length), onsubmit: () => (answer = chosen()) },
    element("h2", {}, title),
    paths.length ? element("ul", { className: "paths" }, ...boxes.map((box) => element("li", {}, element("label", {}, box, box.value)))) : element("p", { className: "detail" }, "The workspace has no files yet."),
    element("div", { className: "buttons" }, accept, element("button", { type: "button", onclick: () => dialog.close() }, "Cancel")),
  ));
  await showUntilClosed(dialog);
  return answer;
}

/** A dialog that shows a page of Solder; it is closed from outside, and `onDismissed` hears its Esc. */
export function showPageDialog(url: string, onDismissed: () => void): { resize(width: number, height: number): void; close(): void } {
  const frame = element("iframe", { src: url, title: "Solder" });
  const dialog = element("dialog", { className: "page", oncancel: (event: Event) => (event.preventDefault(), onDismissed()) }, frame);
  void showUntilClosed(dialog);
  return {
    resize(width, height) {
      Object.assign(frame.style, { width: `${Math.ceil(width)}px`, height: `${Math.ceil(height)}px` });
      frame.focus();
    },
    close: () => dialog.close(),
  };
}
