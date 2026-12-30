"use server";

import { siteCheckSchema, websiteCheck } from "@/lib/crm/after-sale";
import { crmConnected } from "@/lib/crm/db";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";

export type SiteCheckState = {
  status: "idle" | "done" | "error";
  message?: string;
  errors?: Partial<Record<"url" | "name" | "email" | "consent", string>>;
  values?: { url: string; name: string; email: string; business: string };
  result?: { url: string; score: number; ms: number; emailed: boolean; problems: { title: string; detail: string }[] };
};

export async function runSiteCheck(_previous: SiteCheckState, form: FormData): Promise<SiteCheckState> {
  const field = (name: string) => String(form.get(name) ?? "");
  const values = { url: field("url"), name: field("name"), email: field("email"), business: field("business") };
  // People never see this field, so anything in it came from a bot.
  if (field("website")) return { status: "error", message: "That didn't work.", values };
  const parsed = siteCheckSchema.safeParse({ ...values, consent: form.get("consent") === "on" });
  if (!parsed.success) {
    const errors: SiteCheckState["errors"] = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as "url"] ??= issue.message;
    return { status: "error", message: "Check the highlighted fields.", errors, values };
  }
  if (!crmConnected()) return { status: "error", message: "The check isn't available right now. Please book a call instead.", values };
  try {
    const wait = await minutesBlocked("site-check", 3);
    if (wait > 0) return { status: "error", message: `You've run a few checks already. Try again in ${wait} minutes.`, values };
    await countAttempt("site-check", 60);
    const { report, score, emailed } = await websiteCheck(parsed.data);
    if (report.error) return { status: "error", message: report.error, errors: { url: report.error }, values };
    return { status: "done", values, result: { url: report.finalUrl, score, ms: report.ms, emailed, problems: report.problems.map((p) => ({ title: p.title, detail: p.detail })) } };
  } catch (error) {
    console.error("A website check failed", error);
    return { status: "error", message: "The check didn't finish. Try again in a minute.", values };
  }
}
