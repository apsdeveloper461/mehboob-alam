"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clearPending, endSession, hasPending, passwordIsSet, requireAdmin, startPending, startSession, verifyLogin } from "@/lib/auth";
import { checkSecondStep, twoStepOn } from "@/lib/two-step";
import { assertUnchanged, ConflictError, CONTENT_TAG, fingerprint, readContentFresh, readVersion, saveContent } from "@/lib/content";
import { projectSchema, sectionSchemas, type Content, type LayerKey, type Project, type SectionKey } from "@/lib/content/schema";
import { storageMode } from "@/lib/content/storage";
import { removeMessage, setMessageRead } from "@/lib/messages";
import { clearAttempts, countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { listUploads, removeUpload, saveUpload } from "@/lib/uploads";
import { echoValues, formError, parseForm, type FormState } from "@/lib/forms";
import { loginSchema, secondStepSchema } from "@/lib/schemas/public";

export type SaveResult =
  | { ok: true; base: string; goTo?: string }
  | { ok: false; message: string; issues?: Record<string, string> };

function publish() {
  updateTag(CONTENT_TAG);
  revalidatePath("/", "layout");
}

function failure(error: unknown): { ok: false; message: string; issues?: Record<string, string> } {
  if (error instanceof ConflictError) return { ok: false, message: error.message };
  if (error instanceof z.ZodError) {
    return { ok: false, message: "Check the highlighted fields.", issues: Object.fromEntries(error.issues.map((i) => [i.path.join("."), i.message])) };
  }
  console.error("CMS save failed", error);
  return { ok: false, message: error instanceof Error ? `Not saved. ${error.message}` : "Not saved. Try again." };
}

/* ---------------------------------------------------------------- Session */

export type LoginState = FormState;

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = parseForm(loginSchema, form);
  if (!parsed.success) return parsed.state;
  if (!passwordIsSet()) return formError("No password has been set yet.");
  if (storageMode === "none") return formError("Storage isn't connected. Run npm run admin:crm to connect Supabase, then redeploy.");
  const wait = await minutesBlocked("login", 8);
  if (wait > 0) return formError(`Too many tries. Wait ${wait} ${wait === 1 ? "minute" : "minutes"} and try again.`, form);
  if (!verifyLogin(parsed.data.email, parsed.data.password)) {
    await countAttempt("login", 15);
    // One message for both: saying which one was wrong would help a guesser.
    return { ok: false, errors: { password: "That email and password don't match." }, values: echoValues(form), stamp: Date.now() };
  }
  await clearAttempts("login");
  if (await twoStepOn()) {
    await startPending();
    redirect("/admin/login/verify");
  }
  await startSession({ twoStep: false });
  redirect("/admin");
}

/** The second step of signing in, after a correct password. */
export async function verifySecondStep(_: FormState, form: FormData): Promise<FormState> {
  if (!(await hasPending())) return formError("That took too long. Sign in with your password again.");
  const parsed = parseForm(secondStepSchema, form);
  if (!parsed.success) return parsed.state;
  const wait = await minutesBlocked("two-step", 6);
  if (wait > 0) return formError(`Too many tries. Wait ${wait} ${wait === 1 ? "minute" : "minutes"} and try again.`);
  const how = await checkSecondStep(parsed.data.code);
  if (!how) {
    await countAttempt("two-step", 15);
    return { ok: false, errors: { code: "That code didn’t work. Codes change every 30 seconds, and each works once." }, stamp: Date.now() };
  }
  await clearAttempts("two-step");
  await startSession({ twoStep: true });
  redirect(how === "recovery" ? "/admin/security?used=recovery" : "/admin");
}

export async function cancelSecondStep() {
  await clearPending();
  redirect("/admin/login");
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}

/* ---------------------------------------------------------------- Content */

export async function saveSection(key: SectionKey, base: string, value: unknown): Promise<SaveResult> {
  await requireAdmin();
  try {
    if (!Object.hasOwn(sectionSchemas, key)) return { ok: false, message: "Unknown section." };
    const parsed = sectionSchemas[key].parse(value);
    const next = await saveContent((current) => {
      assertUnchanged(current[key], base);
      return { ...current, [key]: parsed } as Content;
    });
    publish();
    return { ok: true, base: fingerprint(next[key]) };
  } catch (error) {
    return failure(error);
  }
}

/** Creates a project when `original` is null, otherwise updates that one (its address may change too). */
export async function saveProject(original: string | null, base: string, value: unknown): Promise<SaveResult> {
  await requireAdmin();
  try {
    const project = { ...projectSchema.parse(value), changed: new Date().toISOString() };
    await saveContent((current) => {
      const existing = current.projects.find((p) => p.slug === original);
      if (original !== null) {
        if (!existing) throw new ConflictError();
        assertUnchanged(existing, base);
      }
      if (project.slug !== original && current.projects.some((p) => p.slug === project.slug)) {
        throw new z.ZodError([{ code: "custom", path: ["slug"], message: "Another project already uses this address", input: project.slug }]);
      }
      return {
        ...current,
        projects: existing ? current.projects.map((p) => (p.slug === original ? project : p)) : [project, ...current.projects],
      };
    });
    publish();
    return { ok: true, base: fingerprint(project), goTo: project.slug === original ? undefined : `/admin/projects/${project.slug}` };
  } catch (error) {
    return failure(error);
  }
}

type Result = { ok: true } | { ok: false; message: string };

async function change(edit: (current: Content) => Content): Promise<Result> {
  await requireAdmin();
  try {
    await saveContent(edit);
    publish();
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteProject(slug: string) {
  return change((c) => ({ ...c, projects: c.projects.filter((p) => p.slug !== slug) }));
}

const flags = z.object({ published: z.boolean(), featured: z.boolean(), inHero: z.boolean() }).partial().strict();

export async function setProjectFlags(slug: string, value: z.infer<typeof flags>) {
  const parsed = flags.safeParse(value);
  if (!parsed.success) return { ok: false as const, message: "Unknown setting." };
  return change((c) => ({ ...c, projects: c.projects.map((p) => (p.slug === slug ? { ...p, ...parsed.data, ...(parsed.data.published && { changed: new Date().toISOString() }) } : p)) }));
}

/** Projects that aren't in the list (added meanwhile in another tab) keep their place at the end. */
export async function orderProjects(slugs: string[]) {
  if (!Array.isArray(slugs)) return { ok: false as const, message: "Unknown order." };
  return change((c) => {
    const place = new Map(slugs.map((s, i) => [s, i]));
    return { ...c, projects: [...c.projects].sort((a, b) => (place.get(a.slug) ?? 9999) - (place.get(b.slug) ?? 9999)) };
  });
}

export async function restoreVersion(version: number): Promise<Result> {
  await requireAdmin();
  const old = await readVersion(Number(version));
  if (!old) return { ok: false, message: "That version is no longer stored." };
  return change((current) => ({ ...old, version: current.version }));
}

/* ----------------------------------------------------------- GitHub import */

const repoSchema = z.object({
  name: z.string().regex(/^[\w.-]{1,100}$/),
  description: z.string().max(1000).nullable(),
  html_url: z.string().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/),
  homepage: z.string().max(500).nullable(),
  language: z.string().max(40).nullable(),
  topics: z.array(z.string().max(60)).max(30).default([]),
  created_at: z.string().regex(/^\d{4}-\d{2}/),
  fork: z.boolean(),
});
export type Repo = z.infer<typeof repoSchema>;

const FRONT = new Set(["html", "css", "scss", "javascript", "typescript", "vue", "svelte", "dart", "swift", "kotlin", "react", "nextjs", "tailwindcss"]);
const STORES = new Set(["mongodb", "postgresql", "postgres", "mysql", "sqlite", "redis", "firebase", "supabase", "prisma", "tsql", "plpgsql"]);
const EXTRAS = new Set(["openai", "gemini", "stripe", "aws", "docker", "langchain", "jupyter notebook"]);

function draftFrom(repo: Repo, taken: Set<string>): Project {
  const words = repo.name.replace(/[-_.]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  const stem = words.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "project";
  let slug = stem;
  for (let n = 2; taken.has(slug); n++) slug = `${stem}-${n}`;
  taken.add(slug);
  const layers = { interface: [], api: [], data: [], services: [] } as Record<LayerKey, string[]>;
  for (const tool of new Set([repo.language, ...repo.topics].filter((t): t is string => Boolean(t)))) {
    const t = tool.toLowerCase();
    layers[FRONT.has(t) ? "interface" : STORES.has(t) ? "data" : EXTRAS.has(t) ? "services" : "api"].push(tool);
  }
  const layer = (l: LayerKey) => ({ tools: layers[l].slice(0, 8), note: "" });
  return {
    slug,
    title: words.charAt(0).toUpperCase() + words.slice(1),
    tagline: (repo.description ?? "").slice(0, 220),
    description: "",
    kind: "practice",
    date: repo.created_at.slice(0, 7),
    role: "",
    published: false,
    featured: false,
    inHero: false,
    isFork: repo.fork,
    cover: "",
    gallery: [],
    layers: { interface: layer("interface"), api: layer("api"), data: layer("data"), services: layer("services") },
    features: [],
    live: repo.homepage && /^https?:\/\//.test(repo.homepage) ? repo.homepage : "",
    repos: [{ label: "Code", url: repo.html_url }],
    video: "",
    docs: "",
    changed: "",
  };
}

export async function importRepos(repos: unknown): Promise<Result> {
  const parsed = z.array(repoSchema).min(1).max(100).safeParse(repos);
  if (!parsed.success) return { ok: false, message: "GitHub sent something unexpected. Reload the page and try again." };
  return change((c) => {
    const taken = new Set(c.projects.map((p) => p.slug));
    return { ...c, projects: [...parsed.data.map((r) => draftFrom(r, taken)), ...c.projects] };
  });
}

/* ------------------------------------------------------- Media and messages */

export async function upload(form: FormData): Promise<{ src: string } | { error: string }> {
  await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file first." };
  try {
    return await saveUpload(file);
  } catch (error) {
    console.error("Upload failed", error);
    return { error: error instanceof Error ? error.message : "The upload failed. Try again." };
  }
}

export async function getMedia() {
  await requireAdmin();
  return listUploads(await readContentFresh());
}

export async function deleteMedia(src: string): Promise<Result> {
  await requireAdmin();
  const item = (await getMedia()).find((m) => m.src === src);
  if (item?.usedIn.length) return { ok: false, message: `Still used in ${item.usedIn.join(", ")}. Replace it there first.` };
  await removeUpload(src);
  revalidatePath("/admin/media");
  return { ok: true };
}

export async function markMessage(key: string, read: boolean) {
  await requireAdmin();
  await setMessageRead(key, read);
  revalidatePath("/admin", "layout");
}

export async function deleteMessage(key: string) {
  await requireAdmin();
  await removeMessage(key);
  revalidatePath("/admin", "layout");
}
