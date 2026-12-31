import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { seed } from "@/content/seed";
import { contentSchema, type Content, type Project } from "./schema";
import { ChangedMeanwhileError, deleteFile, listFiles, readJson, readTagged, writeFile, writeJson } from "./storage";

export const CONTENT_TAG = "content";
const CURRENT = "content/current.json";
const HISTORY = "content/history/";
const KEEP_VERSIONS = 30;

/** Reads the saved content straight from storage, or the seed if nothing has been saved yet. */
export async function readContentFresh(): Promise<Content> {
  const stored = await readJson<unknown>(CURRENT);
  // A storage error or damaged file throws on purpose: Next.js then keeps
  // serving the last good page instead of quietly going back to the seed.
  return stored ? contentSchema.parse(stored) : seed;
}

// Vercel keeps this cache between deployments, so the key follows the seed. Without
// that, projects taken out of the seed would stay reachable at their old address.
const readContentCached = unstable_cache(readContentFresh, ["content-v4", fingerprint(seed)], {
  tags: [CONTENT_TAG],
  revalidate: 3600,
});

/** Published site content. Refreshed as soon as the CMS saves. */
export const getContent = cache(() =>
  process.env.NODE_ENV === "development" ? readContentFresh() : readContentCached(),
);

/** The packages and prices on /hire, which the CRM, proposals and agents use too. */
export async function getOffer() {
  return (await getContent()).offer;
}

export async function getPublishedProjects(): Promise<Project[]> {
  return (await getContent()).projects.filter((p) => p.published);
}

/** Same value, same fingerprint, whatever order the keys were written in. */
export function fingerprint(value: unknown): string {
  const sorted = (_: string, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v;
  return createHash("sha256").update(JSON.stringify(value, sorted)).digest("hex").slice(0, 24);
}

export class ConflictError extends Error {
  constructor() {
    super("This was changed in another tab or on another device. Copy anything you need, reload the page, then save again.");
  }
}

/** Throws if the part being saved is no longer the one the editor was opened with. */
export function assertUnchanged(current: unknown, base: string) {
  if (fingerprint(current) !== base) throw new ConflictError();
}

/**
 * Saves a change and keeps the previous version, so every save can be undone.
 * If another save lands in between, the change is tried again on top of it, so
 * edits to different parts both survive and edits to the same part conflict.
 */
export async function saveContent(change: (current: Content) => Content): Promise<Content> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const stored = await readTagged<unknown>(CURRENT);
    const current = stored ? contentSchema.parse(stored.value) : seed;
    const next = contentSchema.parse({
      ...change(current),
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
    });
    await writeJson(`${HISTORY}${String(current.version).padStart(6, "0")}.json`, current);
    try {
      await writeFile(CURRENT, JSON.stringify(next), "application/json", stored?.etag ?? null);
    } catch (error) {
      if (error instanceof ChangedMeanwhileError) continue;
      throw error;
    }
    const versions = (await listFiles(HISTORY)).sort((a, b) => b.key.localeCompare(a.key));
    await Promise.all(versions.slice(KEEP_VERSIONS).map((v) => deleteFile(v.key)));
    return next;
  }
  throw new ConflictError();
}

export async function listVersions() {
  const files = await listFiles(HISTORY);
  return files
    .map((f) => ({ version: Number(f.key.match(/(\d+)\.json$/)?.[1] ?? -1), savedAt: f.uploadedAt }))
    .filter((f) => f.version >= 0)
    .sort((a, b) => b.version - a.version);
}

export async function readVersion(version: number): Promise<Content | null> {
  const stored = await readJson<unknown>(`${HISTORY}${String(version).padStart(6, "0")}.json`);
  return stored ? contentSchema.parse(stored) : null;
}
