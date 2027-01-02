import "server-only";
import { randomBytes } from "node:crypto";
import { resolveMx, resolveTxt } from "node:dns/promises";
import { readLook, writtenEmail, type Look } from "@/lib/email-look";
import { absolute } from "@/lib/site";
import { supabase } from "@/lib/supabase";
import { addActivities, addJob, createLead, findLeadByEmail, getLead, stopSequences, updateLead } from "./db";
import {
  DEFAULT_SETTINGS,
  fillIn,
  firstName,
  isUk,
  nextSendingTime,
  sequenceSchema,
  settingsSchema,
  type CrmSettings,
  type Email,
  type EmailOrigin,
  type Enrollment,
  type Sequence,
  type SequenceInput,
  type Template,
  type TemplateInput,
  zoneFor,
} from "./email-schema";
import { bareAddress, fromAddress, fromDomain, getReceived, htmlToText, mailReady, sendMail, withoutQuote } from "./mail";
import { todayHere, ZONE_OFFSET, type Lead, type Stage } from "./schema";

const db = supabase;

function must<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data as T;
}

const DAY = 86_400_000;
const EMAIL_COLUMNS = "id,lead_id,direction,status,origin,to_email,from_email,subject,body,provider_id,message_id,in_reply_to,enrollment_id,template_id,send_at,sent_at,error,reply_category,agent_note,created_at";

/* --------------------------------------------------------------- Settings */

export async function getSettings(): Promise<CrmSettings> {
  const row = must(await db().from("crm_settings").select("value").eq("key", "email").maybeSingle()) as { value: unknown } | null;
  const parsed = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...(row?.value as object | undefined) });
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function saveSettings(settings: CrmSettings) {
  must(await db().from("crm_settings").upsert({ key: "email", value: settings, updated_at: new Date().toISOString() }).select("key"));
}

/** A small named value, such as the day the morning brief last went out. */
export async function getFlag(key: string): Promise<unknown> {
  const row = must(await db().from("crm_settings").select("value").eq("key", key).maybeSingle()) as { value: unknown } | null;
  return row?.value ?? null;
}

export async function setFlag(key: string, value: unknown) {
  must(await db().from("crm_settings").upsert({ key, value, updated_at: new Date().toISOString() }).select("key"));
}

/** The look of every email (logo, colours, font, signature), edited at Settings → Email look. */
export async function getLook(): Promise<Look> {
  return readLook(await getFlag("email_look"));
}

export async function saveLook(look: Look) {
  await setFlag("email_look", look);
}

/* -------------------------------------------------------------- Templates */

export async function listTemplates(): Promise<Template[]> {
  return must(await db().from("crm_templates").select("*").order("name")) as Template[];
}

export async function getTemplate(id: number): Promise<Template | null> {
  return must(await db().from("crm_templates").select("*").eq("id", id).maybeSingle()) as Template | null;
}

export async function saveTemplate(id: number | null, input: TemplateInput): Promise<number> {
  const row = { ...input, updated_at: new Date().toISOString() };
  try {
    if (id) {
      must(await db().from("crm_templates").update(row).eq("id", id).select("id"));
      return id;
    }
    return (must(await db().from("crm_templates").insert(row).select("id").single()) as { id: number }).id;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new Error("A template with that name already exists.");
    throw error;
  }
}

export async function deleteTemplate(id: number) {
  const used = (await listSequences()).filter((s) => s.steps.some((step) => step.kind === "email" && step.template_id === id));
  if (used.length) throw new Error(`It's used in ${used.map((s) => `"${s.name}"`).join(", ")}. Take it out of the sequence first.`);
  must(await db().from("crm_templates").delete().eq("id", id).select("id"));
}

/* -------------------------------------------------------------- Sequences */

function readSequence(row: { id: number; name: string; steps: unknown; updated_at: string }): Sequence {
  const parsed = sequenceSchema.shape.steps.safeParse(row.steps);
  return { id: row.id, name: row.name, steps: parsed.success ? parsed.data : [], updated_at: row.updated_at };
}

export async function listSequences(): Promise<Sequence[]> {
  return (must(await db().from("crm_sequences").select("*").order("name")) as { id: number; name: string; steps: unknown; updated_at: string }[]).map(readSequence);
}

export async function getSequence(id: number): Promise<Sequence | null> {
  const row = must(await db().from("crm_sequences").select("*").eq("id", id).maybeSingle()) as { id: number; name: string; steps: unknown; updated_at: string } | null;
  return row ? readSequence(row) : null;
}

export async function saveSequence(id: number | null, input: SequenceInput): Promise<number> {
  const row = { ...input, updated_at: new Date().toISOString() };
  try {
    if (id) {
      must(await db().from("crm_sequences").update(row).eq("id", id).select("id"));
      return id;
    }
    return (must(await db().from("crm_sequences").insert(row).select("id").single()) as { id: number }).id;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new Error("A sequence with that name already exists.");
    throw error;
  }
}

export async function deleteSequence(id: number) {
  must(await db().from("crm_enrollments").update({ status: "stopped", stop_reason: "Sequence deleted" }).eq("sequence_id", id).eq("status", "active").select("id"));
  must(await db().from("crm_sequences").delete().eq("id", id).select("id"));
}

export async function sequenceCounts(): Promise<Record<number, { active: number; done: number; stopped: number }>> {
  const rows = must(await db().from("crm_enrollments").select("sequence_id,status").limit(10000)) as { sequence_id: number; status: Enrollment["status"] }[];
  const counts: Record<number, { active: number; done: number; stopped: number }> = {};
  for (const r of rows) (counts[r.sequence_id] ??= { active: 0, done: 0, stopped: 0 })[r.status] += 1;
  return counts;
}

export async function leadEnrollments(leadId: number): Promise<Enrollment[]> {
  return must(await db().from("crm_enrollments").select("*").eq("lead_id", leadId).order("started_at", { ascending: false }).limit(20)) as Enrollment[];
}

/** Starts a sequence for a lead. The first step runs on the next automation pass. */
export async function enroll(lead: Lead, sequenceId: number) {
  const sequence = await getSequence(sequenceId);
  if (!sequence?.steps.length) throw new Error("That sequence has no steps.");
  const blocked = await whyNotEmail(lead, true);
  if (blocked && sequence.steps.some((s) => s.kind === "email")) throw new Error(blocked);
  const now = Date.now();
  try {
    must(
      await db()
        .from("crm_enrollments")
        .insert({ lead_id: lead.id, sequence_id: sequenceId, started_at: new Date(now).toISOString(), next_at: new Date(now + sequence.steps[0].day * DAY).toISOString() })
        .select("id"),
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new Error("This lead is already in a sequence. Stop that one first.");
    throw error;
  }
  await addActivities([{ lead_id: lead.id, kind: "auto", body: `Started the sequence "${sequence.name}".` }]);
}

/* ---------------------------------------------------- Do-not-contact list */

export type Suppression = { email: string; reason: "unsubscribe" | "bounce" | "complaint" | "manual"; note: string; created_at: string };

export async function listSuppressions(): Promise<Suppression[]> {
  return must(await db().from("crm_suppressions").select("*").order("created_at", { ascending: false }).limit(2000)) as Suppression[];
}

export async function isSuppressed(email: string) {
  if (!email) return false;
  const row = must(await db().from("crm_suppressions").select("email").eq("email", email.trim().toLowerCase()).maybeSingle());
  return Boolean(row);
}

export async function suppress(email: string, reason: Suppression["reason"], note = "") {
  const address = email.trim().toLowerCase();
  if (!address) return;
  must(await db().from("crm_suppressions").upsert({ email: address, reason, note: note.slice(0, 300) }, { onConflict: "email", ignoreDuplicates: true }).select("email"));
  const lead = await findLeadByEmail(address);
  if (lead) await stopSequences(lead.id, reason === "unsubscribe" ? "Unsubscribed" : reason === "manual" ? "Do not contact" : reason === "bounce" ? "Email bounced" : "Marked as spam");
}

export async function unsuppress(email: string) {
  must(await db().from("crm_suppressions").delete().eq("email", email.trim().toLowerCase()).select("email"));
}

/* ------------------------------------------------------------------ Rules */

/**
 * Why this lead can't be emailed, or null if it can. Automatic mail has one more
 * rule: UK sole traders count as people, so they need consent first.
 */
export async function whyNotEmail(lead: Lead, automatic: boolean): Promise<string | null> {
  if (!lead.email) return "This lead has no email address.";
  if (await isSuppressed(lead.email)) return "This address is on the do-not-contact list.";
  if (automatic && lead.sole_trader && isUk(lead.country)) return "UK sole traders need consent before automatic email. Write to them yourself instead.";
  if (automatic && (lead.stage === "won" || lead.stage === "lost")) return "This lead is closed.";
  return null;
}

export const fillValues = (lead: Lead, settings: CrmSettings) => ({
  first_name: firstName(lead.name),
  name: lead.name,
  business: lead.business,
  opener: lead.opener,
  my_name: settings.senderName,
  // Personal links: a visit shows up on the lead's history (see /r/[token]).
  prices_link: lead.token ? absolute(`/r/${lead.token}`) : absolute("/hire"),
  work_link: lead.token ? absolute(`/r/${lead.token}?to=%2Fwork`) : absolute("/work"),
});

/** Your name and address, plus the unsubscribe link, under every email. */
export function footer(lead: Lead, settings: CrmSettings) {
  return ["--", settings.senderName, settings.postalAddress, `Don't want these emails? ${unsubscribeUrl(lead)}`].filter(Boolean).join("\n");
}

export const unsubscribeUrl = (lead: Pick<Lead, "token">) => absolute(`/unsubscribe/${lead.token}`);

/* ---------------------------------------------------------------- Sending */

type SendOptions = {
  subject: string;
  body: string;
  origin: EmailOrigin;
  automatic: boolean;
  enrollmentId?: number | null;
  templateId?: number | null;
  inReplyTo?: string;
  /** Send an email row that already exists (a queued email or an approved draft). */
  emailId?: number;
  /** Files sent with it, like a proposal's PDF. */
  attachments?: { filename: string; content: Buffer }[];
};

/** The day's count of automatic mail, which the daily limit applies to. */
async function sentToday(automaticOnly: boolean) {
  let query = db().from("crm_emails").select("id", { count: "exact", head: true }).eq("direction", "out").gte("sent_at", `${todayHere()}T00:00:00${ZONE_OFFSET}`);
  if (automaticOnly) query = query.in("origin", ["sequence", "rule"]);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Sends one email to a lead now, records it, and moves a new lead to Contacted. */
export async function sendToLead(lead: Lead, options: SendOptions): Promise<Email> {
  const blocked = await whyNotEmail(lead, options.automatic);
  if (blocked) throw new Error(blocked);
  if (!mailReady()) throw new Error("Email isn't set up yet. Add RESEND_API_KEY and MAIL_FROM in Vercel.");
  // Resend's free plan stops at 100 a day; the CRM stops a little before.
  if ((await sentToday(false)) >= 95) throw new Error("95 emails went out today, near Resend's free limit of 100. Try again tomorrow.");

  const settings = await getSettings();
  const messageId = `<crm-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}@${fromDomain() || "crm.local"}>`;
  // The same words go out as plain text and, in the brand frame, as HTML.
  const mail = writtenEmail(await getLook(), options.subject.slice(0, 300), options.body.trim(), footer(lead, settings));
  const row = {
    lead_id: lead.id,
    direction: "out",
    status: "sending",
    origin: options.origin,
    to_email: lead.email,
    from_email: fromAddress(),
    subject: options.subject.slice(0, 300),
    body: options.body.slice(0, 50000),
    message_id: messageId,
    in_reply_to: options.inReplyTo ?? "",
    enrollment_id: options.enrollmentId ?? null,
    template_id: options.templateId ?? null,
  };

  let id = options.emailId;
  if (id) {
    // Only an email still waiting can be sent, so two clicks never send it twice.
    const claimed = must(await db().from("crm_emails").update(row).eq("id", id).in("status", ["draft", "queued"]).select("id")) as { id: number }[];
    if (!claimed.length) throw new Error("That email was already sent or removed.");
  } else {
    id = (must(await db().from("crm_emails").insert(row).select("id").single()) as { id: number }).id;
  }

  try {
    const result = await sendMail(
      {
        to: lead.email,
        subject: row.subject,
        text: mail.text,
        html: mail.html,
        inReplyTo: options.inReplyTo,
        headers: {
          "Message-ID": messageId,
          "List-Unsubscribe": `<${absolute(`/hooks/unsubscribe/${lead.token}`)}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: { crm_email: String(id) },
        attachments: options.attachments,
      },
      `crm-email-${id}`,
    );
    const sent = must(await db().from("crm_emails").update({ status: "sent", provider_id: result.id, sent_at: new Date().toISOString(), error: "" }).eq("id", id).select(EMAIL_COLUMNS).single()) as Email;
    await addActivities([{ lead_id: lead.id, kind: "email_out", body: `${row.subject}\n\n${row.body.slice(0, 600)}` }]);
    await db().rpc("crm_count_outreach", { p_day: todayHere(), p_channel: "email", p_by: 1 });
    if (lead.stage === "new") await updateLead(lead.id, { stage: "contacted" });
    return sent;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sending failed.";
    await db().from("crm_emails").update({ status: "failed", error: message.slice(0, 1000) }).eq("id", id);
    throw new Error(message);
  }
}

export async function listEmails(leadId: number): Promise<Email[]> {
  return must(await db().from("crm_emails").select(EMAIL_COLUMNS).eq("lead_id", leadId).order("created_at", { ascending: false }).limit(200)) as Email[];
}

export async function getEmail(id: number): Promise<Email | null> {
  return must(await db().from("crm_emails").select(EMAIL_COLUMNS).eq("id", id).maybeSingle()) as Email | null;
}

/** Puts an email in the queue; the automation pass sends it inside sending hours. */
export async function queueEmail(lead: Lead, mail: { subject: string; body: string; origin: EmailOrigin; at?: Date }) {
  must(
    await db()
      .from("crm_emails")
      .insert({ lead_id: lead.id, direction: "out", status: "queued", origin: mail.origin, to_email: lead.email, from_email: fromAddress(), subject: mail.subject.slice(0, 300), body: mail.body.slice(0, 50000), send_at: (mail.at ?? new Date()).toISOString() })
      .select("id"),
  );
}

/** An email that waits in the approval inbox until you send or reject it. */
export async function addDraft(lead: Lead, mail: { subject: string; body: string; origin: EmailOrigin; enrollmentId?: number | null; templateId?: number | null; inReplyTo?: string; note?: string; category?: string }) {
  return (must(
    await db()
      .from("crm_emails")
      .insert({
        lead_id: lead.id,
        direction: "out",
        status: "draft",
        origin: mail.origin,
        to_email: lead.email,
        from_email: fromAddress(),
        subject: mail.subject.slice(0, 300),
        body: mail.body.slice(0, 50000),
        in_reply_to: mail.inReplyTo ?? "",
        enrollment_id: mail.enrollmentId ?? null,
        template_id: mail.templateId ?? null,
        agent_note: (mail.note ?? "").slice(0, 1000),
        reply_category: (mail.category ?? "").slice(0, 40),
      })
      .select("id")
      .single(),
  ) as { id: number }).id;
}

export async function listDrafts(): Promise<(Email & { lead_name: string; lead_business: string })[]> {
  const rows = must(await db().from("crm_emails").select(`${EMAIL_COLUMNS},crm_leads(name,business)`).eq("status", "draft").order("created_at").limit(100)) as unknown as (Email & { crm_leads: { name: string; business: string } | null })[];
  return rows.map(({ crm_leads, ...e }) => ({ ...e, lead_name: crm_leads?.name ?? "", lead_business: crm_leads?.business ?? "" }));
}

/** Sends an approved draft, as edited, and moves its sequence on if it came from one. */
export async function approveDraft(id: number, edit: { subject: string; body: string }) {
  const draft = await getEmail(id);
  if (!draft || draft.status !== "draft") throw new Error("That draft was already sent or removed.");
  const lead = draft.lead_id ? await getLead(draft.lead_id) : null;
  if (!lead) throw new Error("The lead was deleted.");
  const sent = await sendToLead(lead, { subject: edit.subject, body: edit.body, origin: draft.origin, automatic: false, emailId: id, enrollmentId: draft.enrollment_id, templateId: draft.template_id, inReplyTo: draft.in_reply_to || undefined });
  if (draft.enrollment_id) await advanceEnrollment(draft.enrollment_id);
  return sent;
}

export async function rejectDraft(id: number) {
  const draft = await getEmail(id);
  await cancelEmail(id);
  if (draft?.enrollment_id) await advanceEnrollment(draft.enrollment_id);
}

/** After a sequence draft is dealt with, the next step is planned from now. */
async function advanceEnrollment(enrollmentId: number) {
  const enrollment = must(await db().from("crm_enrollments").select("*").eq("id", enrollmentId).eq("status", "active").maybeSingle()) as Enrollment | null;
  if (!enrollment) return;
  const sequence = await getSequence(enrollment.sequence_id);
  const step = sequence?.steps[enrollment.step];
  const next = sequence?.steps[enrollment.step + 1];
  const now = Date.now();
  if (!step || !next) {
    await db().from("crm_enrollments").update({ status: "done", step: enrollment.step + 1, updated_at: new Date(now).toISOString() }).eq("id", enrollmentId);
    return;
  }
  await db().from("crm_enrollments").update({ step: enrollment.step + 1, next_at: new Date(now + (next.day - step.day) * DAY).toISOString(), updated_at: new Date(now).toISOString() }).eq("id", enrollmentId);
}

export async function cancelEmail(id: number) {
  must(await db().from("crm_emails").update({ status: "rejected" }).eq("id", id).in("status", ["draft", "queued"]).select("id"));
}

/* ------------------------------------------------------- Automation pass */

export type RunReport = { sent: number; tasks: number; waiting: number; stopped: number; rules: number; jobs: number; errors: string[] };

/**
 * Runs every hour (GitHub Actions, see .github/workflows/crm-automation.yml):
 * sends what is due inside sending hours and under the daily limit, moves
 * sequences on, and applies the "when X, do Y" rules.
 */
export async function runAutomation(now = new Date()): Promise<RunReport> {
  const report: RunReport = { sent: 0, tasks: 0, waiting: 0, stopped: 0, rules: 0, jobs: 0, errors: [] };
  const settings = await getSettings();
  const note = (where: string, error: unknown) => report.errors.push(`${where}: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300));

  await runJobs(now, settings, report).catch((e) => note("jobs", e));
  await runSequences(now, settings, report).catch((e) => note("sequences", e));
  await runQueue(now, settings, report).catch((e) => note("queue", e));
  await runNoReplyRule(now, settings, report).catch((e) => note("no-reply rule", e));
  for (const [name, pass] of passes) await pass(now, settings, report).catch((e) => note(name, e));
  return report;
}

/** Extra work for the hourly pass, added by later parts of the CRM (call briefs, the morning brief). */
type Pass = (now: Date, settings: CrmSettings, report: RunReport) => Promise<void>;
const passes = new Map<string, Pass>();
export const onPass = (name: string, pass: Pass) => passes.set(name, pass);

/** How many more automatic emails may go out today. */
async function roomToday(settings: CrmSettings) {
  return Math.max(0, settings.dailyCap - (await sentToday(true)));
}

/** A few minutes either way, so automatic mail doesn't go out on the hour, every hour. */
const jitter = () => Math.floor(Math.random() * 40) * 60_000;

async function runSequences(now: Date, settings: CrmSettings, report: RunReport) {
  const due = must(await db().from("crm_enrollments").select("*").eq("status", "active").lte("next_at", now.toISOString()).order("next_at").limit(60)) as Enrollment[];
  if (!due.length) return;
  const sequences = new Map((await listSequences()).map((s) => [s.id, s]));
  let room = await roomToday(settings);

  for (const enrollment of due) {
    const stop = async (reason: string) => {
      await db().from("crm_enrollments").update({ status: "stopped", stop_reason: reason, updated_at: now.toISOString() }).eq("id", enrollment.id);
      await addActivities([{ lead_id: enrollment.lead_id, kind: "auto", body: `Sequence stopped: ${reason}` }]);
      report.stopped += 1;
    };
    const later = (at: Date) => db().from("crm_enrollments").update({ next_at: at.toISOString(), updated_at: now.toISOString() }).eq("id", enrollment.id);

    try {
      const sequence = sequences.get(enrollment.sequence_id);
      const lead = await getLead(enrollment.lead_id);
      if (!sequence || !lead) {
        await db().from("crm_enrollments").update({ status: "stopped", stop_reason: "Missing sequence or lead" }).eq("id", enrollment.id);
        continue;
      }
      const step = sequence.steps[enrollment.step];
      if (!step) {
        await db().from("crm_enrollments").update({ status: "done", updated_at: now.toISOString() }).eq("id", enrollment.id);
        continue;
      }

      if (step.kind === "task") {
        await updateLead(lead.id, { next_step: step.task.slice(0, 300), next_step_on: todayHere(now) });
        await addActivities([{ lead_id: lead.id, kind: "auto", body: `From "${sequence.name}": ${step.task}` }]);
        report.tasks += 1;
      } else {
        const blocked = await whyNotEmail(lead, true);
        if (blocked) {
          await stop(blocked);
          continue;
        }
        const zone = zoneFor(lead, settings.defaultTimeZone);
        const window = nextSendingTime(now, zone, settings);
        if (window > now) {
          await later(new Date(window.getTime() + jitter()));
          report.waiting += 1;
          continue;
        }
        if (room <= 0) {
          await later(new Date(now.getTime() + 3 * 3_600_000));
          report.waiting += 1;
          continue;
        }
        const template = await getTemplate(step.template_id);
        if (!template) {
          await stop("its email template was deleted");
          continue;
        }
        // Follow-ups answer the first email, so the person sees one thread.
        const earlier = must(
          await db().from("crm_emails").select("subject,message_id").eq("enrollment_id", enrollment.id).eq("direction", "out").not("sent_at", "is", null).order("sent_at").limit(1),
        ) as { subject: string; message_id: string }[];
        const values = fillValues(lead, settings);
        const first = earlier[0];
        const mail = {
          subject: first ? `Re: ${first.subject.replace(/^re:\s*/i, "")}` : fillIn(template.subject, values),
          body: fillIn(template.body, values),
          origin: "sequence" as const,
          automatic: true,
          enrollmentId: enrollment.id,
          templateId: template.id,
          inReplyTo: first?.message_id || undefined,
        };
        if (settings.sequenceApproval) {
          // Waits in the approval inbox; the sequence moves on when it's sent or rejected.
          await addDraft(lead, { ...mail, note: `Step ${enrollment.step + 1} of "${sequence.name}"` });
          await later(new Date(now.getTime() + 30 * DAY));
          report.waiting += 1;
          continue;
        }
        await sendToLead(lead, mail);
        room -= 1;
        report.sent += 1;
      }

      const nextIndex = enrollment.step + 1;
      const next = sequence.steps[nextIndex];
      if (!next) {
        await db().from("crm_enrollments").update({ status: "done", step: nextIndex, updated_at: now.toISOString() }).eq("id", enrollment.id);
        continue;
      }
      // Keep to the plan's days, but never two steps closer than the plan allows.
      const planned = Date.parse(enrollment.started_at) + next.day * DAY;
      const gap = now.getTime() + (next.day - step.day) * DAY;
      await db()
        .from("crm_enrollments")
        .update({ step: nextIndex, next_at: new Date(Math.max(planned, gap)).toISOString(), updated_at: now.toISOString() })
        .eq("id", enrollment.id);
    } catch (error) {
      report.errors.push(`lead ${enrollment.lead_id}: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300));
      await later(new Date(now.getTime() + 3_600_000));
    }
  }
}

async function runQueue(now: Date, settings: CrmSettings, report: RunReport) {
  const queued = must(await db().from("crm_emails").select(EMAIL_COLUMNS).eq("status", "queued").lte("send_at", now.toISOString()).order("send_at").limit(40)) as Email[];
  let room = await roomToday(settings);
  for (const email of queued) {
    try {
      const lead = email.lead_id ? await getLead(email.lead_id) : null;
      if (!lead) {
        await db().from("crm_emails").update({ status: "failed", error: "The lead was deleted." }).eq("id", email.id);
        continue;
      }
      const window = nextSendingTime(now, zoneFor(lead, settings.defaultTimeZone), settings);
      if (window > now || room <= 0) {
        await db().from("crm_emails").update({ send_at: new Date((window > now ? window.getTime() : now.getTime() + 3 * 3_600_000) + jitter()).toISOString() }).eq("id", email.id);
        report.waiting += 1;
        continue;
      }
      await sendToLead(lead, { subject: email.subject, body: email.body, origin: email.origin, automatic: true, emailId: email.id, inReplyTo: email.in_reply_to || undefined });
      room -= 1;
      report.sent += 1;
    } catch (error) {
      report.errors.push(`email ${email.id}: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300));
      await db().from("crm_emails").update({ status: "failed", error: (error instanceof Error ? error.message : "Failed").slice(0, 1000) }).eq("id", email.id).eq("status", "queued");
    }
  }
}

/** Contacted leads with no reply for a few days, no sequence and no next step get a follow-up. */
async function runNoReplyRule(now: Date, settings: CrmSettings, report: RunReport) {
  if (!settings.noReplyDays) return;
  const leads = must(await db().from("crm_leads").select("id,name").eq("stage", "contacted").is("next_step_on", null).limit(200)) as { id: number; name: string }[];
  if (!leads.length) return;
  const ids = leads.map((l) => l.id);
  const [active, mail] = await Promise.all([
    db().from("crm_enrollments").select("lead_id").eq("status", "active").in("lead_id", ids),
    db().from("crm_emails").select("lead_id,direction,sent_at,created_at").in("lead_id", ids).in("status", ["sent", "delivered", "received"]).limit(5000),
  ]);
  const running = new Set((must(active) as { lead_id: number }[]).map((r) => r.lead_id));
  const rows = must(mail) as { lead_id: number; direction: "in" | "out"; sent_at: string | null; created_at: string }[];
  const cutoff = now.getTime() - settings.noReplyDays * DAY;
  for (const lead of leads) {
    if (running.has(lead.id)) continue;
    const theirs = rows.filter((r) => r.lead_id === lead.id);
    const lastOut = Math.max(0, ...theirs.filter((r) => r.direction === "out").map((r) => Date.parse(r.sent_at ?? r.created_at)));
    const lastIn = Math.max(0, ...theirs.filter((r) => r.direction === "in").map((r) => Date.parse(r.created_at)));
    if (!lastOut || lastOut > cutoff || lastIn > lastOut) continue;
    await updateLead(lead.id, { next_step: `Follow up: no reply in ${settings.noReplyDays} days`, next_step_on: todayHere(now) });
    await addActivities([{ lead_id: lead.id, kind: "auto", body: `No reply in ${settings.noReplyDays} days, so a follow-up was set for today.` }]);
    report.rules += 1;
  }
}

type Job = { id: number; lead_id: number | null; kind: string; run_at: string; payload: Record<string, unknown> };

/** Extra kinds of timed work, added by later parts of the CRM (agents, payments). */
const jobHandlers = new Map<string, (job: Job, lead: Lead | null, now: Date, settings: CrmSettings) => Promise<void>>();
export const onJob = (kind: string, handler: (job: Job, lead: Lead | null, now: Date, settings: CrmSettings) => Promise<void>) => jobHandlers.set(kind, handler);

async function runJobs(now: Date, settings: CrmSettings, report: RunReport) {
  const jobs = must(await db().from("crm_jobs").select("id,lead_id,kind,run_at,payload").is("done_at", null).lte("run_at", now.toISOString()).order("run_at").limit(50)) as Job[];
  for (const job of jobs) {
    // Taken by this pass first, so two passes at once never do the same job.
    const taken = must(await db().from("crm_jobs").update({ done_at: now.toISOString() }).eq("id", job.id).is("done_at", null).select("id")) as { id: number }[];
    if (!taken.length) continue;
    try {
      const lead = job.lead_id ? await getLead(job.lead_id) : null;
      if (job.lead_id && !lead) continue;
      await runJob(job, lead, now, settings);
      report.jobs += 1;
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
      await db().from("crm_jobs").update({ error: message }).eq("id", job.id);
      report.errors.push(`job ${job.id}: ${message}`.slice(0, 300));
    }
  }
}

async function runJob(job: Job, lead: Lead | null, now: Date, settings: CrmSettings) {
  const extra = jobHandlers.get(job.kind);
  if (extra) return extra(job, lead, now, settings);
  if (!lead) return;
  switch (job.kind) {
    case "stage_won": {
      if (lead.stage !== "won") return;
      const template = settings.welcomeTemplateId ? await getTemplate(settings.welcomeTemplateId) : null;
      if (template && !(await whyNotEmail(lead, false))) {
        const values = fillValues(lead, settings);
        await queueEmail(lead, { subject: fillIn(template.subject, values), body: fillIn(template.body, values), origin: "rule" });
        await addActivities([{ lead_id: lead.id, kind: "auto", body: `Won: the welcome email "${template.name}" goes out in sending hours.` }]);
      }
      if (settings.paymentCheckDays) {
        const day = todayHere(new Date(now.getTime() + settings.paymentCheckDays * DAY));
        await updateLead(lead.id, { next_step: "Check the payment came in", next_step_on: day });
      }
      return;
    }
    case "stage_lost": {
      if (lead.stage !== "lost" || !settings.lostRevisitDays) return;
      await addJob(lead.id, "revisit", new Date(now.getTime() + settings.lostRevisitDays * DAY));
      await addActivities([{ lead_id: lead.id, kind: "auto", body: `Lost: this lead comes back in ${settings.lostRevisitDays} days.` }]);
      return;
    }
    case "revisit": {
      if (lead.stage !== "lost") return;
      await updateLead(lead.id, { stage: "new" as Stage, next_step: "Check back in: lost a while ago", next_step_on: todayHere(now) });
      await addActivities([{ lead_id: lead.id, kind: "auto", body: "Brought back to New, to check in again." }]);
      return;
    }
  }
}

/* ------------------------------------------------------- Replies and events */

const AUTO_REPLY = /(out of (the )?office|automatic reply|auto[- ]?reply|autoreply|on (annual )?leave|away from (the )?office|abwesenheit)/i;

/** Hooks a later part of the CRM (the reply agent) uses to act on a reply. */
type ReplyHook = (lead: Lead, email: Email, autoReply: boolean) => Promise<boolean>;
let replyHook: ReplyHook | null = null;
export const onReply = (hook: ReplyHook) => (replyHook = hook);

/** A reply came in: record it, stop the sequence, and put answering it on today's list. */
export async function receiveEmail(resendId: string) {
  const mail = await getReceived(resendId);
  const from = bareAddress(mail.from);
  if (!from || from === fromAddress()) return null;
  const headers = Object.fromEntries(Object.entries(mail.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const autoReply = (headers["auto-submitted"] ?? "no") !== "no" || AUTO_REPLY.test(mail.subject ?? "");
  const text = withoutQuote(mail.text ?? htmlToText(mail.html ?? "")).slice(0, 50000);

  let lead = await findLeadByEmail(from);
  if (!lead && !autoReply) {
    const name = mail.from.replace(/<[^>]+>/, "").replace(/"/g, "").trim() || from;
    const id = await createLead({ name: name.slice(0, 200), email: from, source: "email", stage: "replied", next_step: "Reply to their email", next_step_on: todayHere() });
    lead = await getLead(id);
  }

  const inserted = await db()
    .from("crm_emails")
    .insert({
      lead_id: lead?.id ?? null,
      direction: "in",
      status: "received",
      origin: "manual",
      to_email: (mail.to?.[0] ?? "").slice(0, 320),
      from_email: from.slice(0, 320),
      subject: (mail.subject ?? "").slice(0, 300),
      body: text,
      provider_id: `in:${resendId}`,
      message_id: (mail.message_id ?? "").slice(0, 500),
      in_reply_to: (headers["in-reply-to"] ?? "").slice(0, 500),
      sent_at: new Date().toISOString(),
    })
    .select(EMAIL_COLUMNS)
    .single();
  // Resend may deliver the same event twice; the second copy is ignored.
  if (inserted.error?.code === "23505") return lead?.id ?? null;
  const email = must(inserted) as Email;
  if (!lead) return null;

  await addActivities([{ lead_id: lead.id, kind: "email_in", body: `${email.subject}\n\n${text.slice(0, 600)}` }]);
  if (replyHook && (await replyHook(lead, email, autoReply))) return lead.id;

  if (autoReply) {
    // An away message doesn't count as a reply: the sequence waits a few days instead.
    const later = new Date(Date.now() + 4 * DAY).toISOString();
    await db().from("crm_enrollments").update({ next_at: later }).eq("lead_id", lead.id).eq("status", "active").lt("next_at", later);
    await addActivities([{ lead_id: lead.id, kind: "auto", body: "That was an automatic reply, so the sequence waits four days." }]);
    return lead.id;
  }
  await stopSequences(lead.id, "They replied");
  await updateLead(lead.id, {
    next_step: "Reply to their email",
    next_step_on: todayHere(),
    ...(["new", "contacted", "lost"].includes(lead.stage) ? { stage: "replied" as Stage } : {}),
  });
  return lead.id;
}

/** Delivery news from Resend for mail the CRM sent. */
export async function emailEvent(type: string, resendId: string, bounce?: { type?: string; message?: string }) {
  const row = must(await db().from("crm_emails").select("id,lead_id,to_email,status").eq("provider_id", resendId).maybeSingle()) as { id: number; lead_id: number | null; to_email: string; status: string } | null;
  if (!row) return;
  if (type === "email.delivered") {
    if (row.status === "sent") await db().from("crm_emails").update({ status: "delivered" }).eq("id", row.id);
    return;
  }
  if (type === "email.bounced") {
    const permanent = (bounce?.type ?? "Permanent") === "Permanent";
    await db().from("crm_emails").update({ status: "bounced", error: (bounce?.message ?? "").slice(0, 1000) }).eq("id", row.id);
    if (permanent) await suppress(row.to_email, "bounce", bounce?.message ?? "");
    if (row.lead_id) await addActivities([{ lead_id: row.lead_id, kind: "auto", body: `The email bounced${permanent ? ", so this address won't be emailed again" : " (a temporary problem)"}.${bounce?.message ? `\n\n${bounce.message}` : ""}` }]);
    return;
  }
  if (type === "email.complained") {
    await db().from("crm_emails").update({ status: "complained" }).eq("id", row.id);
    await suppress(row.to_email, "complaint");
    if (row.lead_id) await addActivities([{ lead_id: row.lead_id, kind: "auto", body: "They marked the email as spam. This address won't be emailed again." }]);
    return;
  }
  if (type === "email.failed") await db().from("crm_emails").update({ status: "failed" }).eq("id", row.id);
}

/** The unsubscribe link: the address goes on the do-not-contact list for good. */
export async function unsubscribe(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return false;
  const lead = must(await db().from("crm_leads").select("id,email").eq("token", token).maybeSingle()) as { id: number; email: string } | null;
  if (!lead) return false;
  if (lead.email && !(await isSuppressed(lead.email))) {
    await suppress(lead.email, "unsubscribe");
    await addActivities([{ lead_id: lead.id, kind: "auto", body: "Unsubscribed. No more email will go to them." }]);
  }
  return true;
}

/* ------------------------------------------------------------------ Health */

export type DnsCheck = { name: string; host: string; ok: boolean; found: string; fix: string };

async function txt(host: string) {
  try {
    return (await Promise.race([resolveTxt(host), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 5000))])).map((r) => r.join(""));
  } catch {
    return [];
  }
}

/** The DNS records that make mail from the domain trusted: DKIM, SPF, DMARC and receiving. */
export async function dnsChecks(): Promise<DnsCheck[]> {
  const domain = fromDomain();
  if (!domain) return [];
  const root = domain.split(".").slice(-2).join(".");
  const [dkim, spf, dmarcHere, dmarcRoot, mx] = await Promise.all([
    txt(`resend._domainkey.${domain}`),
    txt(`send.${domain}`),
    txt(`_dmarc.${domain}`),
    root === domain ? Promise.resolve([]) : txt(`_dmarc.${root}`),
    resolveMx(domain).catch(() => []),
  ]);
  const dmarc = [...dmarcHere, ...dmarcRoot].find((r) => r.startsWith("v=DMARC1")) ?? "";
  const spfRecord = spf.find((r) => r.startsWith("v=spf1")) ?? "";
  return [
    { name: "DKIM (signs your mail)", host: `resend._domainkey.${domain}`, ok: dkim.some((r) => r.includes("p=")), found: dkim[0]?.slice(0, 60) ?? "", fix: "Copy the DKIM record from Resend → Domains into Cloudflare DNS." },
    { name: "SPF (allowed senders)", host: `send.${domain}`, ok: spfRecord.includes("amazonses.com"), found: spfRecord, fix: "Copy the SPF TXT and MX records for send.… from Resend → Domains." },
    { name: "DMARC (policy)", host: `_dmarc.${root}`, ok: Boolean(dmarc), found: dmarc, fix: 'Add a TXT record "_dmarc" with "v=DMARC1; p=none; rua=mailto:you@yourdomain".' },
    { name: "Receiving (replies reach the CRM)", host: domain, ok: mx.some((r) => /resend|amazonaws|amazonses/i.test(r.exchange)), found: mx.map((r) => r.exchange).join(", "), fix: "Turn on receiving for this domain in Resend and add its MX record." },
  ];
}

export type EmailStats = { sent: number; bounced: number; complained: number; unsubscribed: number; replies: number; today: number; todayAutomatic: number; queued: number; drafts: number };

export async function emailStats(days = 30): Promise<EmailStats> {
  const since = new Date(Date.now() - days * DAY).toISOString();
  const base = () => db().from("crm_emails").select("id", { count: "exact", head: true });
  const count = async (build: (q: ReturnType<typeof base>) => PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const { count: n, error } = await build(base());
    if (error) throw new Error(error.message);
    return n ?? 0;
  };
  const [sent, bounced, complained, replies, queued, drafts, unsub, today, todayAutomatic] = await Promise.all([
    count((q) => q.eq("direction", "out").gte("sent_at", since)),
    count((q) => q.eq("status", "bounced").gte("sent_at", since)),
    count((q) => q.eq("status", "complained").gte("sent_at", since)),
    count((q) => q.eq("direction", "in").gte("created_at", since)),
    count((q) => q.eq("status", "queued")),
    count((q) => q.eq("status", "draft")),
    db().from("crm_suppressions").select("email", { count: "exact", head: true }).eq("reason", "unsubscribe").gte("created_at", since),
    sentToday(false),
    sentToday(true),
  ]);
  return { sent, bounced, complained, replies, queued, drafts, unsubscribed: unsub.count ?? 0, today, todayAutomatic };
}

/* ---------------------------------------------------------- Starter set */

const STARTER: TemplateInput[] = [
  {
    name: "First email",
    subject: "Quick question about {{business}}",
    body: "Hi {{first_name}},\n\n{{opener}}\n\nI'm Mehboob. I build websites that take bookings and answer common questions on their own, so fewer calls and messages get missed.\n\nWould it help if I sent three things I'd change on your current site? No charge.\n\nThanks,\n{{my_name}}",
  },
  {
    name: "Follow-up",
    subject: "Quick question about {{business}}",
    body: "Hi {{first_name}},\n\nJust checking this reached you. Happy to send the three ideas for {{business}} if they're useful; a one-word reply is fine.\n\n{{my_name}}",
  },
  {
    name: "Last email",
    subject: "Quick question about {{business}}",
    body: "Hi {{first_name}},\n\nI won't keep writing. If a faster website or online booking becomes a priority for {{business}}, reply here and I'll pick it up.\n\nAll the best,\n{{my_name}}",
  },
  {
    name: "Welcome (won)",
    subject: "Welcome aboard, {{first_name}}",
    body: "Hi {{first_name}},\n\nThank you for choosing to work with me. Here is what happens next:\n\n1. I send the invoice for the first half today.\n2. Once it's paid, I start, and you get a preview every week.\n3. You hear from me before each step.\n\nIf anything changes on your side, just reply here.\n\n{{my_name}}",
  },
];

/** Adds a starting set of templates and a 14-day sequence, when there are none yet. */
export async function addStarterSet() {
  if ((await listTemplates()).length) throw new Error("You already have templates; the starter set is only for an empty list.");
  const ids: number[] = [];
  for (const t of STARTER) ids.push(await saveTemplate(null, t));
  await saveSequence(null, {
    name: "First contact",
    steps: [
      { kind: "email", day: 0, template_id: ids[0] },
      { kind: "email", day: 3, template_id: ids[1] },
      { kind: "task", day: 7, task: "Connect on LinkedIn with a short note" },
      { kind: "email", day: 14, template_id: ids[2] },
    ],
  });
  const settings = await getSettings();
  if (!settings.welcomeTemplateId) await saveSettings({ ...settings, welcomeTemplateId: ids[3] });
}
