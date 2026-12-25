import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { deleteFile, readJson, writeJson } from "./content/storage";

type Bucket = { count: number; resetAt: number };

async function bucketKey(scope: string) {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  // Only a hash is kept, never the visitor's address.
  const id = createHash("sha256").update(`${scope}:${ip}`).digest("hex").slice(0, 32);
  return `limits/${scope}-${id}.json`;
}

/** Minutes left before another try is allowed, or 0 if it's fine to go ahead. */
export async function minutesBlocked(scope: string, limit: number): Promise<number> {
  const bucket = await readJson<Bucket>(await bucketKey(scope));
  if (!bucket || bucket.resetAt < Date.now() || bucket.count < limit) return 0;
  return Math.ceil((bucket.resetAt - Date.now()) / 60_000);
}

export async function countAttempt(scope: string, windowMinutes: number) {
  const key = await bucketKey(scope);
  const bucket = await readJson<Bucket>(key);
  const live = bucket && bucket.resetAt > Date.now();
  await writeJson(key, {
    count: live ? bucket.count + 1 : 1,
    resetAt: live ? bucket.resetAt : Date.now() + windowMinutes * 60_000,
  });
}

export async function clearAttempts(scope: string) {
  await deleteFile(await bucketKey(scope));
}
