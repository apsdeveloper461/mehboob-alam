import "server-only";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { supabase, supabaseConnected } from "@/lib/supabase";

/**
 * Where the CMS keeps things: Supabase when deployed (the table site_files for content,
 * history, messages and rate limits, and the private bucket site-uploads for pictures and
 * PDFs), or the git-ignored .data folder when running locally. Locally, SITE_STORAGE=supabase
 * uses the live project instead, so trying things out never changes the live site by accident.
 */
const onVercel = Boolean(process.env.VERCEL);
const useSupabase = supabaseConnected() && (onVercel || process.env.SITE_STORAGE === "supabase");
const LOCAL_ROOT = path.join(process.cwd(), ".data");
const BUCKET = "site-uploads";
const TABLE = "site_files";

export const storageMode: "supabase" | "local" | "none" = useSupabase ? "supabase" : !onVercel ? "local" : "none";

/** Preview deployments share the project with the live site, so they keep to a folder of their own. */
const SPACE = process.env.VERCEL_ENV === "preview" ? "preview/" : "";

/** Pictures and PDFs go to Storage; everything else is text and goes in the table. */
const isUpload = (key: string) => key.startsWith("uploads/");

function localPath(key: string) {
  const full = path.resolve(LOCAL_ROOT, key);
  if (!full.startsWith(LOCAL_ROOT + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export type StoredFile = { stream: ReadableStream<Uint8Array>; contentType: string; size: number; etag: string };

/** Someone else wrote the file between your read and your write. */
export class ChangedMeanwhileError extends Error {}

const hashOf = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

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

const notConnected = () => new Error("Storage isn't connected. Run npm run admin:crm to connect Supabase, then redeploy.");

/** Supabase answers with { data, error }; this turns an error into a thrown one. */
function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Supabase: ${result.error.message}`);
  return result.data as T;
}

/** Storage says "not found" in a few ways, depending on the version. */
const missing = (error: unknown) => {
  const e = error as { statusCode?: string | number; status?: number; message?: string; originalError?: { status?: number } } | null;
  return Boolean(e && (String(e.statusCode) === "404" || e.status === 404 || e.status === 400 || e.originalError?.status === 404 || /not.?found/i.test(e.message ?? "")));
};

export async function readFile(key: string): Promise<StoredFile | null> {
  if (storageMode === "supabase") {
    if (isUpload(key)) {
      const { data, error } = await supabase().storage.from(BUCKET).download(SPACE + key);
      if (error) {
        if (missing(error)) return null;
        throw new Error(`Supabase Storage: ${error.message}`);
      }
      return { stream: data.stream() as ReadableStream<Uint8Array>, contentType: contentTypeFor(key), size: data.size, etag: `${data.size}` };
    }
    const row = must(await supabase().from(TABLE).select("body,content_type,size,etag").eq("key", SPACE + key).maybeSingle()) as {
      body: string;
      content_type: string;
      size: number;
      etag: string;
    } | null;
    if (!row) return null;
    return { stream: new Blob([row.body]).stream(), contentType: row.content_type, size: row.size, etag: row.etag };
  }
  if (storageMode === "local") {
    try {
      const bytes = await fs.readFile(localPath(key));
      return {
        stream: new Blob([new Uint8Array(bytes)]).stream(),
        contentType: contentTypeFor(key),
        size: bytes.length,
        etag: hashOf(bytes),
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

/** Like readJson, plus the tag to pass to writeFile so it only replaces what you read. */
export async function readTagged<T>(key: string): Promise<{ value: T; etag: string } | null> {
  const file = await readFile(key);
  return file ? { value: (await new Response(file.stream).json()) as T, etag: file.etag } : null;
}

/**
 * With `expect`, writes only if the stored file still has that tag, or doesn't
 * exist yet when `expect` is null. Otherwise throws ChangedMeanwhileError.
 */
export async function writeFile(key: string, body: Uint8Array | string, contentType = contentTypeFor(key), expect?: string | null) {
  if (storageMode === "none") throw notConnected();
  if (storageMode === "supabase") {
    if (isUpload(key)) {
      const { error } = await supabase()
        .storage.from(BUCKET)
        .upload(SPACE + key, typeof body === "string" ? new TextEncoder().encode(body) : body, { contentType, upsert: true, cacheControl: "31536000" });
      if (error) throw new Error(`Supabase Storage: ${error.message}`);
      return;
    }
    const text = typeof body === "string" ? body : new TextDecoder().decode(body);
    const row = { key: SPACE + key, body: text, content_type: contentType, size: Buffer.byteLength(text), etag: hashOf(text), updated_at: new Date().toISOString() };
    const table = supabase().from(TABLE);
    if (expect === undefined) {
      must(await table.upsert(row).select("key"));
    } else if (expect === null) {
      const { error } = await table.insert(row).select("key");
      if (error) {
        if (error.code === "23505") throw new ChangedMeanwhileError();
        throw new Error(`Supabase: ${error.message}`);
      }
    } else {
      const changed = must(await table.update(row).eq("key", row.key).eq("etag", expect).select("key")) as { key: string }[];
      if (changed.length === 0) throw new ChangedMeanwhileError();
    }
    return;
  }
  if (expect !== undefined && ((await readFile(key))?.etag ?? null) !== expect) throw new ChangedMeanwhileError();
  const full = localPath(key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, body);
}

export const writeJson = (key: string, value: unknown) => writeFile(key, JSON.stringify(value), "application/json");

export type StoredItem = { key: string; size: number; uploadedAt: string };

const PAGE = 1000;

export async function listFiles(prefix: string): Promise<StoredItem[]> {
  if (storageMode === "supabase") {
    const items: StoredItem[] = [];
    if (isUpload(prefix)) {
      const folder = (SPACE + prefix).replace(/\/$/, "");
      for (let offset = 0; ; offset += PAGE) {
        const page = must(await supabase().storage.from(BUCKET).list(folder, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } }));
        for (const f of page) {
          // Folders come back without an id; Supabase also keeps a placeholder file in empty folders.
          if (!f.id || f.name === ".emptyFolderPlaceholder") continue;
          items.push({ key: `${prefix}${f.name}`, size: Number(f.metadata?.size ?? 0), uploadedAt: new Date(f.created_at ?? f.updated_at ?? Date.now()).toISOString() });
        }
        if (page.length < PAGE) break;
      }
      return items;
    }
    const like = `${(SPACE + prefix).replace(/[\\%_]/g, "\\$&")}%`;
    for (let from = 0; ; from += PAGE) {
      const rows = must(await supabase().from(TABLE).select("key,size,updated_at").like("key", like).order("key").range(from, from + PAGE - 1)) as {
        key: string;
        size: number;
        updated_at: string;
      }[];
      for (const r of rows) items.push({ key: r.key.slice(SPACE.length), size: r.size, uploadedAt: new Date(r.updated_at).toISOString() });
      if (rows.length < PAGE) break;
    }
    return items;
  }
  if (storageMode === "local") {
    const dir = localPath(prefix.replace(/\/$/, ""));
    try {
      const names = await fs.readdir(dir);
      return await Promise.all(
        names.map(async (name) => {
          const stat = await fs.stat(path.join(dir, name));
          return stat.isFile() ? { key: `${prefix}${name}`, size: stat.size, uploadedAt: stat.mtime.toISOString() } : null;
        }),
      ).then((items) => items.filter((item): item is StoredItem => item !== null));
    } catch {
      return [];
    }
  }
  return [];
}

export async function deleteFile(key: string) {
  if (storageMode === "supabase") {
    if (isUpload(key)) {
      const { error } = await supabase().storage.from(BUCKET).remove([SPACE + key]);
      if (error) throw new Error(`Supabase Storage: ${error.message}`);
    } else {
      must(await supabase().from(TABLE).delete().eq("key", SPACE + key).select("key"));
    }
  } else if (storageMode === "local") {
    await fs.rm(localPath(key), { force: true });
  }
}
