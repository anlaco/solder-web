// Where OVIs run: Solder's run service in this page, whose engine is the browser's own WebAssembly in a worker of
// Solder's. With an isolated page the Run has a pool of threads; without it, as on GitHub Pages, it runs on one.

import { registerEngine } from "../../solder/core/runtime/engine-interface.mjs";
import { createRunService } from "../../solder/core/runtime/run-service.mjs";
import { createBrowserPool } from "../../solder/editor/src/window/browser-pool.mjs";
import { solderUrl } from "../site.ts";

/** Solder's name for the browser's engine. */
const ENGINE_NAME = "v8";

interface RunMessage {
  orden: string;
  [field: string]: unknown;
}

/** One OVI's engine: a worker and, where the browser lets threads share memory, their pool. */
function connectToWorker() {
  const worker = new Worker(solderUrl("editor/src/window/run-worker.mjs"), { type: "module" });
  const pool = crossOriginIsolated ? createBrowserPool() : null;
  const end = () => {
    worker.terminate();
    pool?.close();
  };
  const connection = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    send(message: RunMessage) {
      if (message.orden !== "run") return worker.postMessage(message);
      const poolPorts = pool?.connect() ?? [];
      worker.postMessage({ ...message, poolPorts }, poolPorts);
    },
    kill: end,
    close: end,
  };
  worker.onmessage = (event) => connection.onmessage?.(event);
  // A worker that breaks sends no end of its Run, and its windows would stay in Run mode for ever.
  worker.onerror = (event) => connection.onmessage?.({ data: { fin: true, error: `The engine failed: ${event.message || "its worker could not start"}.` } });
  return connection;
}

export function createBrowserRunService() {
  registerEngine(ENGINE_NAME, connectToWorker);
  return createRunService({ engineName: ENGINE_NAME });
}

export type RunService = ReturnType<typeof createBrowserRunService>;

/** What a compiled OVI says it needs from its host (Solder's `CompiledModule`). */
interface CompiledNeeds {
  usesInstrumentIo?: boolean;
  globalItems?: unknown[];
}

/** What a Run asks for that the web version does not have, in words; empty when it has everything. */
export function missingForRun({ usesInstrumentIo, globalItems }: CompiledNeeds): string[] {
  return [
    ...(usesInstrumentIo ? ["files, instruments (VISA) or libraries (.dll, .so)"] : []),
    ...(globalItems?.length ? ["global variables"] : []),
  ];
}
