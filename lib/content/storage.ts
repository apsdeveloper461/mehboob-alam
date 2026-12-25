import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { BlobNotFoundError, del, get, list, put } from "@vercel/blob";

/**
 * Where the CMS keeps things: a private Vercel Blob store when deployed, or the
 * git-ignored .data folder when running locally without one.
 */
const blobReady = Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const localReady = !process.env.VERCEL;
const LOCAL_ROOT = path.join(process.cwd(), ".data");

export const storageMode: "blob" | "local" | "none" = blobReady ? "blob" : localReady ? "local" : "none";

/** Preview deployments share the store with the live site, so they keep to a folder of their own. */
const SPACE = process.env.VERCEL_ENV === "preview" ? "preview/" : "";

function localPath(key: string) {
  const full = path.resolve(LOCAL_ROOT, key);
  if (!full.startsWith(LOCAL_ROOT + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export type StoredFile = { stream: ReadableStream<Uint8Array>; contentType: string; size: number };

const TYPES: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  pdf: "application/pdf",
  json: "application/json",
};

export function contentTypeFor(key: string) {
  return TYPES[key.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
}

export async function readFile(key: string): Promise<StoredFile | null> {
  if (storageMode === "blob") {
    try {
      const result = await get(SPACE + key, { access: "private", useCache: false });
      if (!result || !result.stream) return null;
      return {
        stream: result.stream as ReadableStream<Uint8Array>,
        contentType: result.blob.contentType ?? contentTypeFor(key),
        size: result.blob.size ?? 0,
      };
    } catch (error) {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    }
  }
  if (storageMode === "local") {
    try {
      const bytes = await fs.readFile(localPath(key));
      return {
        stream: new Blob([new Uint8Array(bytes)]).stream(),
        contentType: contentTypeFor(key),
        size: bytes.length,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
  return null;
}

export async function readJson<T>(key: string): Promise<T | null> {
  const file = await readFile(key);
  return file ? ((await new Response(file.stream).json()) as T) : null;
}

export async function writeFile(key: string, body: Uint8Array | string, contentType = contentTypeFor(key)) {
  if (storageMode === "none") {
    throw new Error("Storage isn't connected. Connect a Blob store to this project in Vercel, then redeploy.");
  }
  if (storageMode === "blob") {
    await put(SPACE + key, typeof body === "string" ? body : Buffer.from(body), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
    });
    return;
  }
  const full = localPath(key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, body);
}

export const writeJson = (key: string, value: unknown) =>
  writeFile(key, JSON.stringify(value), "application/json");

export type StoredItem = { key: string; size: number; uploadedAt: string };

export async function listFiles(prefix: string): Promise<StoredItem[]> {
  if (storageMode === "blob") {
    const items: StoredItem[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: SPACE + prefix, cursor, limit: 1000 });
      for (const b of page.blobs) {
        items.push({ key: b.pathname.slice(SPACE.length), size: b.size, uploadedAt: new Date(b.uploadedAt).toISOString() });
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return items;
  }
  if (storageMode === "local") {
    const dir = localPath(prefix.replace(/\/$/, ""));
    try {
      const names = await fs.readdir(dir);
      return await Promise.all(
        names.map(async (name) => {
          const stat = await fs.stat(path.join(dir, name));
          return { key: `${prefix}${name}`, size: stat.size, uploadedAt: stat.mtime.toISOString() };
        }),
      );
    } catch {
      return [];
    }
  }
  return [];
}

export async function deleteFile(key: string) {
  if (storageMode === "blob") await del(SPACE + key);
  else if (storageMode === "local") await fs.rm(localPath(key), { force: true });
}
