/**
 * Copies the live site's data from the old Vercel Blob store into Supabase:
 * content, its history and contact messages into the site_files table, uploads into the
 * site-uploads bucket. Safe to run again: each file is written over with the Blob copy.
 * Rate limits and the preview folder are left behind.
 *
 *   node scripts/move-blob-to-supabase.mjs <env file> [--dry] [--text-only]
 *
 * The env file needs BLOB_READ_WRITE_TOKEN, SUPABASE_URL and SUPABASE_SECRET_KEY, for example
 * one made with `npx vercel env pull --environment=production <file>`; values it lacks are read
 * from .env.local. Delete the pulled file afterwards.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { get, list } from "@vercel/blob";
import { createClient } from "@supabase/supabase-js";

const [file, ...flags] = process.argv.slice(2);
const dry = flags.includes("--dry");
if (!file) {
  console.error("Give the env file: node scripts/move-blob-to-supabase.mjs <env file> [--dry]");
  process.exit(1);
}
const read = (path) =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .split(/\r?\n/)
        .map((l) => l.match(/^([A-Z_]+)=(.*)$/))
        .filter(Boolean)
        .map(([, k, v]) => [k, v.replace(/^"(.*)"$/, "$1")])
        .filter(([, v]) => v && v !== "[SENSITIVE]")
    : [];
// Vercel won't hand out secret values, so the Supabase ones come from .env.local.
const env = Object.fromEntries([...read(".env.local"), ...read(file)]);
for (const name of ["BLOB_READ_WRITE_TOKEN", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
  if (!env[name]) {
    console.error(`${name} is missing from ${file}.`);
    process.exit(1);
  }
}

const token = env.BLOB_READ_WRITE_TOKEN;
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const TYPES = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", pdf: "application/pdf", json: "application/json" };
const typeOf = (key) => TYPES[key.split(".").pop().toLowerCase()] ?? "application/octet-stream";

const blobs = [];
let cursor;
do {
  const page = await list({ token, cursor, limit: 1000 });
  blobs.push(...page.blobs);
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);

const textOnly = flags.includes("--text-only");
const wanted = blobs.filter((b) => !b.pathname.startsWith("preview/") && !b.pathname.startsWith("limits/") && !(textOnly && b.pathname.startsWith("uploads/")));
const counts = { rows: 0, uploads: 0, skipped: blobs.length - wanted.length, failed: 0 };
console.log(`${blobs.length} files in Blob, copying ${wanted.length}${dry ? " (dry run, nothing written)" : ""}.`);

for (const b of wanted) {
  const key = b.pathname;
  try {
    const got = await get(key, { access: "private", token, useCache: false });
    if (!got?.stream) throw new Error("empty");
    const bytes = new Uint8Array(await new Response(got.stream).arrayBuffer());
    if (key.startsWith("uploads/")) {
      if (!dry) {
        const { error } = await db.storage.from("site-uploads").upload(key, bytes, { contentType: typeOf(key), upsert: true, cacheControl: "31536000" });
        if (error) throw error;
      }
      counts.uploads++;
    } else {
      const text = new TextDecoder().decode(bytes);
      if (key.endsWith(".json")) JSON.parse(text);
      if (!dry) {
        const row = { key, body: text, content_type: typeOf(key), size: Buffer.byteLength(text), etag: createHash("sha256").update(text).digest("hex"), updated_at: new Date(b.uploadedAt).toISOString() };
        const { error } = await db.from("site_files").upsert(row);
        if (error) throw error;
      }
      counts.rows++;
    }
  } catch (error) {
    counts.failed++;
    console.error(`Couldn't copy ${key}: ${error?.message ?? error}`);
  }
}

console.log(`Done: ${counts.rows} text files to the table, ${counts.uploads} uploads to Storage, ${counts.skipped} left behind on purpose, ${counts.failed} failed.`);
process.exit(counts.failed ? 1 : 0);
