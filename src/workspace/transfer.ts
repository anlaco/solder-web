// Files between the workspace and the person's computer: what is uploaded, and what is downloaded.

import { OVI_EXTENSIONS } from "../../solder/editor/src/common/ovi-paths.mjs";
import { PROJECT_EXTENSION } from "../../solder/core/model/project.ts";
import type { WorkspaceFile } from "./workspace.ts";
import { zipOf } from "./zip.ts";

/** Projects, and what an OVI may need next to it: other OVIs, type definitions, polymorphic OVIs and window styles. */
export const UPLOADED_EXTENSIONS: readonly string[] = [...OVI_EXTENSIONS, ".octl", ".sdp", ".css", PROJECT_EXTENSION];

export interface Upload {
  files: { path: string; text: string }[];
  /** The names of the files left out: Solder has no use for them. */
  ignored: string[];
}

/** The chosen `files` as workspace files: a folder keeps its own folders, a loose file goes to the top. */
export async function readUpload(files: Iterable<File>): Promise<Upload> {
  const upload: Upload = { files: [], ignored: [] };
  for (const file of files) {
    const name = file.webkitRelativePath || file.name;
    if (UPLOADED_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension))) upload.files.push({ path: `/${name}`, text: await file.text() });
    else upload.ignored.push(name);
  }
  return upload;
}

function downloadBlob(name: string, blob: Blob): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  // The browser reads the address after the click returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export const downloadFile = (path: string, text: string) => downloadBlob(path.split("/").pop()!, new Blob([text], { type: "application/json" }));

export function downloadAll(files: WorkspaceFile[]): void {
  const zip = zipOf(files.map(({ path, text, modified }) => ({ name: path.slice(1), text, modified })));
  downloadBlob("solder-web.zip", new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }));
}
