// Solder Web as an app: kept in the device to open with no connection, installed when the person asks, and kept at the
// version of the web: it changes by itself with nothing open, and asks first when there is one.

import { siteUrl } from "../site.ts";
import { showMessage } from "./dialogs.ts";
import { element } from "./elements.ts";

/** Chrome's and Edge's own question, which a page may keep for its button; other browsers have only their menus. */
interface InstallQuestion extends Event {
  prompt(): Promise<unknown>;
}

/** An app may stay open for days: how often it looks for a new version meanwhile. */
const CHECK_EVERY_MS = 60 * 60 * 1000;

interface AppInstallOptions {
  /** Where a new version is announced. */
  notice: HTMLElement;
  /** An OVI or a project is open. */
  hasOpenWork: () => boolean;
  hasUnsavedWork: () => boolean;
  /** Whether it can be installed changed. */
  onChanged: () => void;
}

export function createAppInstall({ notice, hasOpenWork, hasUnsavedWork, onChanged }: AppInstallOptions) {
  let question: InstallQuestion | null = null;
  const keep = (next: InstallQuestion | null) => {
    question = next;
    onChanged();
  };
  addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    keep(event as InstallQuestion);
  });
  addEventListener("appinstalled", () => keep(null));

  /** The page loads again with the new version: what is not saved would come back only as a draft. */
  async function update(waiting: ServiceWorker): Promise<void> {
    if (hasUnsavedWork()) return void showMessage({ title: "Update", message: "There are unsaved changes.", detail: "Save them, or close what has them, first: Solder Web loads again to update." });
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    waiting.postMessage("use-this-version");
  }

  function announce(waiting: ServiceWorker): void {
    notice.replaceChildren(element("span", {}, "There is a new version of Solder Web."),
      element("button", { type: "button", className: "primary", onclick: () => update(waiting) }, "Update"),
      element("button", { type: "button", onclick: () => (notice.hidden = true) }, "Later"));
    notice.hidden = false;
  }

  async function keepOffline(): Promise<void> {
    const registration = await navigator.serviceWorker.register(siteUrl("service-worker.js"));
    // With no version in use, the one that arrives is the first: there is nothing to announce.
    const settle = () => {
      const { waiting } = registration;
      if (!waiting || !navigator.serviceWorker.controller) return;
      // Loading again closes what is open, and a dialog may be in the middle of something.
      if (hasOpenWork() || document.querySelector("dialog[open]")) announce(waiting);
      else void update(waiting);
    };
    const check = async () => {
      // With no connection there is nothing to find, and the next check comes when it is back.
      await registration.update().catch(() => {});
      settle();
    };
    settle();
    registration.addEventListener("updatefound", () => registration.installing?.addEventListener("statechange", settle));
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void check());
    addEventListener("online", check);
    setInterval(check, CHECK_EVERY_MS);
  }

  return {
    /** Asks the browser to install it, or null where only the browser's menu can. */
    install: () => (question ? () => question?.prompt().finally(() => keep(null)) : null),
    isInstalled: () => matchMedia("(display-mode: standalone)").matches,
    /** Without it everything works, but for opening with no connection. */
    start: () => void ("serviceWorker" in navigator && keepOffline().catch((error) => console.warn("Solder Web will not open without a connection:", error))),
  };
}

export type AppInstall = ReturnType<typeof createAppInstall>;
