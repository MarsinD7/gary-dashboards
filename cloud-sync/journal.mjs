// Unlike public preview layouts this file contains no static records.
// The deployment packs one encrypted, read-only collection; callers supply
// only an integer slot and cannot select a filesystem path.
import {createDecipheriv} from "node:crypto";
import {readFile} from "node:fs/promises";

export function decodeJournal(ciphertext, key) {
  if (!/^[0-9a-f]{64}$/.test(key) || ciphertext.length < 32) throw Error("Invalid journal configuration");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key,"hex"), ciphertext.subarray(0,12));
  decipher.setAuthTag(ciphertext.subarray(12,28));
  const raw = Buffer.concat([decipher.update(ciphertext.subarray(28)),decipher.final()]);
  const length = raw.readUInt32LE(0);
  if (!length || length > 2e6) throw Error("Invalid journal metadata");
  const {format, data, sizes} = JSON.parse(raw.subarray(4,4+length).toString("utf8"));
  if (format !== "journal-1" || !data?.meta ||
      ![data.ideas,data.stories,data.artworks,sizes].every(Array.isArray) ||
      sizes.length !== data.artworks.length * 2 || sizes.length > 10000) throw Error("Invalid archive");
  let offset = 4 + length;
  const images = sizes.map(size => {
    if (!Number.isSafeInteger(size) || size < 13 || size > 12e6 || offset + size > raw.length)
      throw Error("Invalid asset length");
    const img = raw.subarray(offset,offset+size);
    offset += size;
    if (img.toString("ascii",0,4) !== "RIFF" || img.toString("ascii",8,12) !== "WEBP")
      throw Error("Invalid asset type");
    return img;
  });
  if (offset !== raw.length) throw Error("Invalid payload size");
  return {data, image(slot) {
    return Number.isSafeInteger(slot) && slot >= 0 && slot < images.length ? images[slot] : null;
  }};
}

export async function loadJournal() {
  const key = process.env.JOURNAL_CONTENT_KEY;
  if (!key) return null;
  return decodeJournal(await readFile(new URL("./journal.enc",import.meta.url)),key);
}
