import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import type { Content } from "./content/schema";
import { deleteFile, listFiles, writeFile } from "./content/storage";

export const MAX_UPLOAD = 4 * 1024 * 1024;
const FOLDER = "uploads/";
const MAX_EDGE = 2000;

/**
 * Every picture is stored as WebP, no longer than 2000 pixels on its longest side.
 * The browser usually does this before sending (components/admin/media.tsx); this
 * catches the rest, such as a browser that can't write WebP or a big WebP sent as it is.
 */
async function toWebp(bytes: Uint8Array, type: "webp" | "png" | "jpg", always = false): Promise<Uint8Array> {
  const meta = await sharp(bytes).metadata();
  const tooBig = Math.max(meta.width ?? 0, meta.height ?? 0) > MAX_EDGE;
  if (type === "webp" && !tooBig && !always) return bytes;
  const out = await sharp(bytes)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86, alphaQuality: 100 })
    .toBuffer();
  return new Uint8Array(out);
}

/** Goes by the file's first bytes, not the name or type the browser claims. */
function detect(bytes: Uint8Array): "webp" | "png" | "jpg" | "pdf" | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (ascii(0, 5) === "%PDF-") return "pdf";
  return null;
}

export async function saveUpload(file: File): Promise<{ src: string } | { error: string }> {
  if (file.size > MAX_UPLOAD) return { error: "That file is over 4 MB. Choose a smaller one." };
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  let type = detect(bytes);
  if (!type) return { error: "Only JPG, PNG, WebP and PDF files can be uploaded." };
  if (type !== "pdf") {
    try {
      bytes = await toWebp(bytes, type);
      type = "webp";
    } catch {
      return { error: "That picture couldn't be read. Try saving it again as JPG, PNG or WebP." };
    }
  }
  const base =
    file.name
      .replace(/\.[^.]*$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "file";
  const name = `${base}-${randomBytes(4).toString("hex")}.${type}`;
  await writeFile(`${FOLDER}${name}`, bytes);
  return { src: `/media/${name}` };
}

const PROOFS = "uploads/proofs/";

/**
 * A payment proof: a picture (made WebP again, which drops its metadata) or a PDF. Kept in the
 * private bucket under a random name; /media never serves this folder, only the admin routes do.
 */
export async function saveProof(file: File): Promise<{ key: string } | { error: string }> {
  if (file.size > MAX_UPLOAD) return { error: "That file is over 4 MB. Choose a smaller one." };
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  let type = detect(bytes);
  if (!type) return { error: "Only a JPG, PNG, WebP or PDF file can be the proof." };
  if (type !== "pdf") {
    try {
      bytes = await toWebp(bytes, type, true);
      type = "webp";
    } catch {
      return { error: "That picture couldn't be read. Try saving it again as JPG, PNG or WebP." };
    }
  }
  const key = `${PROOFS}${randomBytes(8).toString("hex")}.${type}`;
  await writeFile(key, bytes);
  return { key };
}

export type MediaItem = { src: string; size: number; uploadedAt: string; usedIn: string[] };

export async function listUploads(content: Content): Promise<MediaItem[]> {
  const used = new Map<string, Set<string>>();
  const note = (src: string, where: string) => {
    if (src) used.set(src, (used.get(src) ?? new Set()).add(where));
  };
  note(content.profile.photo, "Profile photo");
  note(content.profile.cv, "CV");
  for (const p of content.projects) {
    note(p.cover, p.title);
    note(p.docs, p.title);
    p.gallery.forEach((g) => note(g.src, p.title));
  }
  return (await listFiles(FOLDER))
    .map((f) => {
      const src = `/media/${f.key.slice(FOLDER.length)}`;
      return { src, size: f.size, uploadedAt: f.uploadedAt, usedIn: [...(used.get(src) ?? [])] };
    })
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function removeUpload(src: string) {
  const name = src.match(/^\/media\/([a-z0-9][a-z0-9-]*\.(?:webp|png|jpg|pdf))$/)?.[1];
  if (name) await deleteFile(`${FOLDER}${name}`);
}
