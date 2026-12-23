// What the host tells Solder's pages, each page having said what it wants to hear (`window.solder`'s `on…` functions).
// A page's callbacks belong to its frame, so they are dropped with its OVI.

export type PageEvent = "saved" | "edited" | "reserved" | "clipboard" | "warnings" | "in-project";
type Callback = (...values: never[]) => void;

export function createPageEvents() {
  const listeners = new Set<{ ovi: string; event: PageEvent; callback: Callback }>();
  return {
    on: (ovi: string, event: PageEvent, callback: Callback) => void listeners.add({ ovi, event, callback }),
    /** Tells every page that listens to `event`, but for those of the OVI `except`, or only those of `only`. */
    tell(event: PageEvent, value: unknown, { except, only }: { except?: string; only?: string } = {}) {
      for (const listener of [...listeners]) if (listener.event === event && listener.ovi !== except && (!only || listener.ovi === only)) (listener.callback as (value: unknown) => void)(value);
    },
    drop(ovi: string) {
      for (const listener of [...listeners]) if (listener.ovi === ovi) listeners.delete(listener);
    },
  };
}

export type PageEvents = ReturnType<typeof createPageEvents>;
