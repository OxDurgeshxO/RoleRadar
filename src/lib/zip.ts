import { inflateRawSync } from "node:zlib";

export class ZipTooLargeError extends Error {}

/**
 * Throws ZipTooLargeError if the archive unpacks to more than `maxBytes` in total, or holds more than
 * `maxMarkup` "<" and "=" characters. Parsed XML takes far more memory than its text, and each tag or
 * attribute needs one of those characters.
 * The sizes written in a zip can be false, so every entry is really unpacked, stopping at the limit.
 * Entries are located exactly as mammoth's zip reader (JSZip) does; anything unusual is refused.
 */
export function assertUnzippedSize(zip: Buffer, maxBytes: number, maxMarkup: number): void {
  const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw new Error("Not a zip file");
  let at = zip.readUInt32LE(end + 16);
  if (at + zip.readUInt32LE(end + 12) !== end) throw new Error("Unsupported zip layout");

  let total = 0;
  let markup = 0;
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const method = zip.readUInt16LE(at + 10);
    const packedSize = zip.readUInt32LE(at + 20);
    const local = zip.readUInt32LE(at + 42);
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);

    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (start + packedSize > end) throw new Error("Unsupported zip entry"); // also catches zip64 markers
    let data = zip.subarray(start, start + packedSize);
    if (method === 8) {
      try {
        data = inflateRawSync(data, { maxOutputLength: maxBytes - total + 1 });
      } catch (err) {
        if ((err as { code?: unknown }).code === "ERR_BUFFER_TOO_LARGE") throw new ZipTooLargeError();
        throw err;
      }
    } else if (method !== 0) {
      throw new Error("Unsupported zip compression");
    }
    total += data.length;
    for (const byte of data) if (byte === 0x3c || byte === 0x3d) markup++;
    if (total > maxBytes || markup > maxMarkup) throw new ZipTooLargeError();
  }
}
