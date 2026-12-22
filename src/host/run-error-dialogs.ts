// The error dialogs of a Run, drawn by Solder's own page in a dialog of ours. One at a time for each OVI, as on the
// desktop, and gone when the Run ends.

import { closingAnswer } from "../../solder/editor/electron/run-error-dialogs.ts";
import { showPageDialog } from "../shell/dialogs.ts";
import { solderPageUrl } from "../shell/ovi-windows.ts";

/** A Run's question, as Solder's run worker asks it. */
export interface ErrorQuestion {
  id: number;
  pregunta: string;
  code: number;
}

/** What the dialog's page asks of its host (`window.solder.runErrorDialog`). */
export interface ErrorDialogBridge {
  question(): Promise<ErrorQuestion>;
  shown(size: { width: number; height: number }): void;
  answer(value: string | null): void;
}

export function createRunErrorDialogs() {
  const bridges = new Map<string, ErrorDialogBridge>();
  /** What ends the dialogs of each OVI, those that wait for their turn included. */
  const endings = new Map<string, Set<() => void>>();
  const lastOf = new Map<string, Promise<unknown>>();

  /** Shows one dialog; `ended` settles if its Run ends first. */
  function show(question: ErrorQuestion, ended: Promise<null>): Promise<string | null> {
    const id = crypto.randomUUID();
    const { promise: answered, resolve } = Promise.withResolvers<string | null>();
    const answer = (value: string | null) => resolve(value ?? closingAnswer(question));
    const dialog = showPageDialog(solderPageUrl("run-error-dialog.html", { dialog: id }), () => answer(null));
    bridges.set(id, { question: async () => question, shown: ({ width, height }) => dialog.resize(width, height), answer });
    void Promise.race([answered, ended]).then(() => {
      bridges.delete(id);
      dialog.close();
    });
    return Promise.race([answered, ended]);
  }

  return {
    bridgeOf: (id: string) => bridges.get(id),
    /** The button pressed, or null when the Run ended and the dialog went with it. */
    ask(ovi: string, question: ErrorQuestion): Promise<string | null> {
      let isOver = false;
      const ended = new Promise<null>((resolve) => {
        const end = () => {
          isOver = true;
          resolve(null);
        };
        endings.set(ovi, (endings.get(ovi) ?? new Set()).add(end));
      });
      const answer = (lastOf.get(ovi) ?? Promise.resolve()).then(() => (isOver ? null : show(question, ended)));
      lastOf.set(ovi, answer);
      return answer;
    },
    closeFor(ovi: string) {
      for (const end of endings.get(ovi) ?? []) end();
      endings.delete(ovi);
      lastOf.delete(ovi);
    },
  };
}
