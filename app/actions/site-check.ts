"use server";

import { websiteCheck } from "@/lib/crm/after-sale";
import { crmConnected } from "@/lib/crm/db";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { siteCheckSchema } from "@/lib/schemas/public";

export type SiteCheckState = FormState & {
  result?: { url: string; score: number; ms: number; emailed: boolean; problems: { title: string; detail: string }[] };
};

export async function runSiteCheck(_previous: SiteCheckState, form: FormData): Promise<SiteCheckState> {
  const parsed = parseForm(siteCheckSchema, form);
  if (!parsed.success) return parsed.state;
  const { website, ...input } = parsed.data;
  if (website) return formError("That didn't work.");
  if (!crmConnected()) return formError("The check isn't available right now. Please book a call instead.", form);
  try {
    const wait = await minutesBlocked("site-check", 3);
    if (wait > 0) return formError(`You've run a few checks already. Try again in ${wait} minutes.`, form);
    await countAttempt("site-check", 60);
    const { report, score, emailed } = await websiteCheck(input);
    if (report.error) return { ...formError(report.error, form), errors: { url: report.error } };
    return { ok: true, stamp: Date.now(), result: { url: report.finalUrl, score, ms: report.ms, emailed, problems: report.problems.map((p) => ({ title: p.title, detail: p.detail })) } };
  } catch (error) {
    console.error("A website check failed", error);
    return formError("The check didn't finish. Try again in a minute.", form);
  }
}
