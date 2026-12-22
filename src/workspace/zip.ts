// A ZIP of text files, stored without compression: the workspace taken home in one download. Only what PKWARE's
// APPNOTE.TXT asks of such a file: a local header and the data of each, the central directory, and its end record.

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
/** Version 2.0 of the format: folders in the names. */
const VERSION = 20;
/** General purpose bit 11: the names are in UTF-8. */
const UTF8_NAMES = 0x0800;
const CRC_POLYNOMIAL = 0xedb88320;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ CRC_POLYNOMIAL : value >>> 1;
  return value;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

/** Little-endian fields, each `[value, bytes]`. */
function fields(values: [number, 2 | 4][]): Uint8Array {
  const view = new DataView(new ArrayBuffer(values.reduce((size, [, bytes]) => size + bytes, 0)));
  let at = 0;
  for (const [value, bytes] of values) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  return new Uint8Array(view.buffer);
}

/** A date as MS-DOS writes it, in two seconds' steps from 1980. */
function dosTime(milliseconds: number): { time: number; day: number } {
  const date = new Date(milliseconds);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

export interface ZipEntry {
  name: string;
  text: string;
  modified: number;
}

export function zipOf(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const { name, text, modified } of entries) {
    const [nameBytes, data] = [encoder.encode(name), encoder.encode(text)];
    const { time, day } = dosTime(modified);
    const shared: [number, 2 | 4][] = [[VERSION, 2], [UTF8_NAMES, 2], [0, 2], [time, 2], [day, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [nameBytes.length, 2], [0, 2]];
    const header = fields([[LOCAL_HEADER, 4], ...shared]);
    parts.push(header, nameBytes, data);
    directory.push(fields([[CENTRAL_HEADER, 4], [VERSION, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), nameBytes);
    offset += header.length + nameBytes.length + data.length;
  }
  const directorySize = directory.reduce((size, part) => size + part.length, 0);
  const end = fields([[END_RECORD, 4], [0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [directorySize, 4], [offset, 4], [0, 2]]);
  return joined([...parts, ...directory, end]);
}

function joined(parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
