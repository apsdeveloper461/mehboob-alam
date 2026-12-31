"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { MailIcon, SendIcon, TriangleAlertIcon } from "lucide-react";
import {
  addStarter,
  addToDoNotContact,
  discardEmail,
  removeFromDoNotContact,
  removeSequence,
  removeTemplate,
  runNow,
  saveSequenceAction,
  saveSettingsAction,
  saveTemplateAction,
  sendEmail,
  startSequence,
  stopSequence,
  type FormResult,
} from "@/app/admin/email-actions";
import { Field, inputClass } from "@/components/admin/form";
import { FormMessage, SelectField, SubmitButton, SwitchField, TextareaField, TextField, ZodForm } from "@/components/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/blocks/actions";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { doNotContactSchema, NONE, sendEmailSchema, settingsFormSchema, templateSchema } from "@/lib/schemas/crm";
import { FILL_INS, fillIn, missingFillIns, STATUS_LABEL, type CrmSettings, type Email, type Enrollment, type FillValues, type Sequence, type Step, type Template } from "@/lib/crm/email-schema";
import { formatWhen } from "@/lib/crm/schema";
import { TestButton, WrittenPreview } from "@/components/admin/email-studio";
import type { Look } from "@/lib/email-look";

const FILL_HINT = `Fill-ins: ${FILL_INS.map(([k]) => `{{${k}}}`).join(", ")}. A line with only an empty fill-in is left out. Blank line = new paragraph, "- " = list, [Button text](https://link) = button.`;

/* ---------------------------------------------------------------- Compose */

/** Write to a lead from their page, from scratch or from a template. */
export function ComposeEmail({ leadId, templates, values, warning, blocked, replyTo, look }: { leadId: number; templates: Template[]; values: FillValues; warning?: string; blocked?: string; replyTo?: Email; look?: Look }) {
  const startSubject = replyTo ? `Re: ${replyTo.subject.replace(/^re:\s*/i, "")}` : "";
  const [subject, setSubject] = useState(startSubject);
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const missing = missingFillIns(`${subject}\n${body}`, values);

  if (blocked) return <p className="font-semibold text-destructive">{blocked}</p>;
  return (
    <ZodForm
      schema={sendEmailSchema}
      action={sendEmail.bind(null, leadId)}
      confirmMessage="Send this email now?"
      onSuccess={() => {
        setSubject(startSubject);
        setBody("");
        setPreview(false);
      }}
      className="gap-4"
    >
      {warning && (
        <Alert>
          <TriangleAlertIcon />
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      )}
      {replyTo && <input type="hidden" name="replyTo" value={replyTo.id} />}
      {templates.length > 0 && (
        <SelectField
          name="template"
          label="Start from a template"
          optional
          placeholder="Blank email"
          options={templates.map((t) => ({ value: String(t.id), label: t.name }))}
          onValueChange={(id) => {
            const t = templates.find((x) => String(x.id) === id);
            if (!t) return;
            if (!replyTo) setSubject(t.subject);
            setBody(t.body);
          }}
        />
      )}
      <TextField name="subject" label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
      <TextareaField name="body" label="Email" description={FILL_HINT} rows={9} value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} />
      {missing.length > 0 && <p className="text-sm font-semibold text-[#7a5300] dark:text-saffron">No value yet for: {missing.join(", ")}.</p>}
      {preview &&
        (look ? (
          <div className="flex flex-col gap-2">
            <WrittenPreview subject={subject} body={body} look={look} values={values} className="h-[560px]" />
            <p className="text-sm text-muted-foreground">Exactly what they get. Your address and the unsubscribe link go in the footer.</p>
          </div>
        ) : (
          <div className="rounded-md border p-4">
            <p className="font-semibold">{fillIn(subject, values)}</p>
            <p className="mt-2 whitespace-pre-wrap">{fillIn(body, values)}</p>
            <p className="mt-3 text-sm text-muted-foreground">Your name, address and an unsubscribe link are added underneath.</p>
          </div>
        ))}
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton pendingLabel="Sending">
          <SendIcon data-icon="inline-start" />
          Send now
        </SubmitButton>
        <Button type="button" variant="link" onClick={() => setPreview(!preview)}>
          {preview ? "Hide preview" : "Preview"}
        </Button>
      </div>
      <FormMessage />
    </ZodForm>
  );
}

/** Every email to and from a lead, newest first. */
export function EmailList({ emails, onReply }: { emails: Email[]; onReply?: boolean }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  if (!emails.length) return <p className="text-ink-soft">No emails yet.</p>;
  return (
    <ol className="space-y-3">
      {emails.map((e) => (
        <li key={e.id} className={`rounded-md border-l-4 p-3 ${e.direction === "in" ? "border-cobalt bg-glaze/50" : "border-line"}`}>
          <details>
            <summary className="cursor-pointer list-none">
              <span className="flex flex-wrap items-baseline gap-x-3 text-sm text-ink-soft">
                <span className="font-semibold text-ink">{e.direction === "in" ? "From them" : "From you"}</span>
                <span>{STATUS_LABEL[e.status]}</span>
                <time dateTime={e.sent_at ?? e.created_at}>{formatWhen(e.sent_at ?? e.send_at ?? e.created_at)}</time>
                {e.origin !== "manual" && <span>({e.origin === "sequence" ? "sequence" : e.origin === "rule" ? "rule" : e.origin === "writer" || e.origin === "reply" ? "agent" : e.origin})</span>}
              </span>
              <span className="mt-1 block font-semibold">{e.subject || "(no subject)"}</span>
            </summary>
            <p className="mt-2 max-w-[70ch] whitespace-pre-wrap break-words">{e.body}</p>
            {e.error && <p className="mt-2 text-sm font-semibold text-pomegranate">{e.error}</p>}
            <p className="mt-2 flex gap-4">
              {onReply && e.direction === "in" && (
                <a className="link" href={`?reply=${e.id}#write`}>
                  Reply to this
                </a>
              )}
              {(e.status === "queued" || e.status === "draft") && (
                <button type="button" className="link text-pomegranate" disabled={busy} onClick={() => start(async () => { await discardEmail(e.id); router.refresh(); })}>
                  Don&rsquo;t send
                </button>
              )}
            </p>
          </details>
        </li>
      ))}
    </ol>
  );
}

/* -------------------------------------------------------------- Sequences */

export function SequenceControl({ leadId, sequences, active, history }: { leadId: number; sequences: Sequence[]; active?: { enrollment: Enrollment; name: string }; history: { enrollment: Enrollment; name: string }[] }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [pick, setPick] = useState(sequences[0]?.id ?? 0);
  const id = useId();
  return (
    <div className="space-y-4">
      {active ? (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>
            In <strong>{active.name}</strong>, step {active.enrollment.step + 1}. Next run {formatWhen(active.enrollment.next_at)}.
          </span>
          <button type="button" className="btn btn-line min-h-10 py-1.5" disabled={busy} onClick={() => start(() => stopSequence(leadId))}>
            Stop the sequence
          </button>
        </p>
      ) : sequences.length ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field id={id} label="Start a sequence" className="min-w-56 flex-1">
            <select id={id} className={inputClass} value={pick} onChange={(e) => setPick(Number(e.target.value))}>
              {sequences.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.steps.length} steps)
                </option>
              ))}
            </select>
          </Field>
          <button
            type="button"
            className="btn btn-solid min-h-11 py-2"
            disabled={busy}
            onClick={() =>
              start(async () => {
                const r = await startSequence(leadId, pick);
                setError(r.error ?? "");
              })
            }
          >
            Start
          </button>
        </div>
      ) : (
        <p className="text-ink-soft">
          No sequences yet. <a className="link" href="/admin/crm/sequences">Make one</a>.
        </p>
      )}
      {error && <p className="font-semibold text-pomegranate">{error}</p>}
      {history.filter((h) => h.enrollment.status !== "active").length > 0 && (
        <ul className="text-sm text-ink-soft">
          {history
            .filter((h) => h.enrollment.status !== "active")
            .map((h) => (
              <li key={h.enrollment.id}>
                {h.name}: {h.enrollment.status === "done" ? "finished" : `stopped (${h.enrollment.stop_reason || "by hand"})`}, started {formatWhen(h.enrollment.started_at)}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

type DraftStep = { kind: "email" | "task"; day: number; template_id: number; task: string };

export function SequenceEditor({ sequence, templates }: { sequence?: Sequence; templates: Template[] }) {
  const router = useRouter();
  const [name, setName] = useState(sequence?.name ?? "");
  const [steps, setSteps] = useState<DraftStep[]>(
    sequence?.steps.map((s) => ({ kind: s.kind, day: s.day, template_id: s.kind === "email" ? s.template_id : templates[0]?.id ?? 0, task: s.kind === "task" ? s.task : "" })) ?? [
      { kind: "email", day: 0, template_id: templates[0]?.id ?? 0, task: "" },
      { kind: "email", day: 3, template_id: templates[1]?.id ?? templates[0]?.id ?? 0, task: "" },
      { kind: "task", day: 7, template_id: templates[0]?.id ?? 0, task: "Connect on LinkedIn and send a short note" },
      { kind: "email", day: 14, template_id: templates[2]?.id ?? templates[0]?.id ?? 0, task: "" },
    ],
  );
  const [result, setResult] = useState<FormResult>({});
  const [busy, start] = useTransition();
  const set = (i: number, change: Partial<DraftStep>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...change } : s)));
  const nameId = useId();

  const save = () =>
    start(async () => {
      const payload = { name, steps: steps.map((s): Step => (s.kind === "email" ? { kind: "email", day: s.day, template_id: s.template_id } : { kind: "task", day: s.day, task: s.task })) };
      const r = await saveSequenceAction(sequence?.id ?? null, payload);
      setResult(r);
      if (r.ok && !sequence && r.id) router.push(`/admin/crm/sequences?open=${r.id}`);
    });

  return (
    <div className="space-y-5">
      <Field id={nameId} label="Name">
        <input id={nameId} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Clinics, first contact" />
      </Field>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="grid gap-3 rounded-md border border-line p-3 md:grid-cols-[7rem_9rem_minmax(0,1fr)_auto] md:items-end">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">Day</span>
              <input type="number" min={0} max={120} className={inputClass} value={s.day} onChange={(e) => set(i, { day: Number(e.target.value) })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">Step</span>
              <select className={inputClass} value={s.kind} onChange={(e) => set(i, { kind: e.target.value as DraftStep["kind"] })}>
                <option value="email">Send email</option>
                <option value="task">Reminder for you</option>
              </select>
            </label>
            {s.kind === "email" ? (
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">Template</span>
                <select className={inputClass} value={s.template_id} onChange={(e) => set(i, { template_id: Number(e.target.value) })}>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">What to do</span>
                <input className={inputClass} value={s.task} maxLength={300} onChange={(e) => set(i, { task: e.target.value })} />
              </label>
            )}
            <button type="button" className="link text-pomegranate md:mb-2.5" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
              Remove
            </button>
          </li>
        ))}
      </ol>
      <p className="text-sm text-ink-soft">Emails after the first go out as replies in the same thread. The sequence stops when they reply, book a call, unsubscribe, or the lead is won or lost.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-line min-h-10 py-1.5" disabled={steps.length >= 12} onClick={() => setSteps([...steps, { kind: "email", day: (steps.at(-1)?.day ?? 0) + 3, template_id: templates[0]?.id ?? 0, task: "" }])}>
          Add a step
        </button>
        <button type="button" className="btn btn-solid min-h-10 py-1.5" disabled={busy || !templates.length} onClick={save}>
          {sequence ? "Save changes" : "Create sequence"}
        </button>
        {sequence && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive">
                Delete
              </Button>
            }
            title={`Delete the sequence "${sequence.name}"?`}
            description="Leads in it stop getting its emails and reminders. This can't be undone."
            confirmLabel="Delete sequence"
            onConfirm={async () => {
              await removeSequence(sequence.id);
              router.push("/admin/crm/sequences");
            }}
          />
        )}
        <p role="status" className={result.ok ? "text-ink-soft" : "font-semibold text-pomegranate"}>
          {busy ? "Saving" : result.message}
        </p>
      </div>
      {!templates.length && <p className="font-semibold text-[#7a5300]">Make a template first; email steps use one.</p>}
    </div>
  );
}

/* -------------------------------------------------------------- Templates */

export function TemplateEditor({ template, look, canSend }: { template?: Template; look?: Look; canSend?: boolean }) {
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  return (
    <ZodForm
      schema={templateSchema}
      action={saveTemplateAction.bind(null, template?.id ?? null)}
      onSuccess={() => {
        if (template) return;
        setSubject("");
        setBody("");
      }}
      className="gap-4"
    >
      <div className={look ? "grid gap-6 xl:grid-cols-2" : "flex flex-col gap-4"}>
        <div className="flex min-w-0 flex-col gap-4">
          <TextField name="name" label="Name" defaultValue={template?.name ?? ""} maxLength={100} />
          <TextField name="subject" label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
          <TextareaField name="body" label="Email" description={FILL_HINT} rows={14} value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000} />
        </div>
        {look && (
          <div className="flex min-w-0 flex-col gap-2">
            <WrittenPreview subject={subject} body={body} look={look} className="h-[600px]" />
            <p className="text-sm text-muted-foreground">Live preview with a made-up lead (Sarah from Bright Smile Clinic). Change the logo and colours in Admin → Emails.</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton pendingLabel="Saving">{template ? "Save changes" : "Add template"}</SubmitButton>
        {look && <TestButton input={{ kind: "written", subject, body }} look={look} disabled={!canSend || !subject.trim() || !body.trim()} />}
        {template && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive">
                Delete
              </Button>
            }
            title={`Delete the template "${template.name}"?`}
            description="Sequences that use it skip that step. This can't be undone."
            confirmLabel="Delete template"
            onConfirm={async () => {
              const { error } = await removeTemplate(template.id);
              return error ? { ok: false, message: error } : { ok: true, message: "Template deleted." };
            }}
          />
        )}
      </div>
      <FormMessage />
    </ZodForm>
  );
}

/* ------------------------------------------------------- Settings, lists */

export function SettingsForm({ settings, templates }: { settings: CrmSettings; templates: Template[] }) {
  const num = (name: keyof CrmSettings, label: string, description?: string) => (
    <TextField name={name} label={label} inputMode="numeric" defaultValue={String(settings[name] ?? "")} description={description} />
  );
  return (
    <ZodForm schema={settingsFormSchema} action={saveSettingsAction} className="gap-6">
      <div className="grid gap-5 lg:grid-cols-3">
        {num("dailyCap", "Automatic emails a day", "Start around 20. Your own emails don't count.")}
        {num("startHour", "Send from (hour)", "In the lead's time zone.")}
        {num("endHour", "Send until (hour)")}
        <TextField name="defaultTimeZone" label="Time zone when unknown" defaultValue={settings.defaultTimeZone} description="Used when the lead has none and their country isn't known." />
        <SwitchField name="weekdaysOnly" label="Weekdays only" defaultChecked={settings.weekdaysOnly} className="self-center md:col-span-2" />
        <SwitchField
          name="sequenceApproval"
          label="Sequence emails wait for my approval"
          description="Each step goes to the inbox as a draft instead of sending by itself. The next step is planned once you send or reject it."
          defaultChecked={settings.sequenceApproval}
          className="md:col-span-3"
        />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <TextField name="senderName" label="Your name in the footer" defaultValue={settings.senderName} maxLength={100} />
        <TextField name="postalAddress" label="Your postal address in the footer" optional defaultValue={settings.postalAddress} maxLength={200} description="US law asks for one in sales email. A PO box or business address is fine." />
      </div>
      <FieldSet>
        <FieldLegend>When X, do Y</FieldLegend>
        <div className="grid gap-5 md:grid-cols-2">
          {num("noReplyDays", "No reply after this many days: set a follow-up", "0 turns it off.")}
          {num("lostRevisitDays", "Lost: bring the lead back after this many days", "0 turns it off.")}
          <SelectField
            name="welcomeTemplateId"
            label="Won: send this welcome email"
            options={[{ value: NONE, label: "Don't send one" }, ...templates.map((t) => ({ value: String(t.id), label: t.name }))]}
            defaultValue={settings.welcomeTemplateId ? String(settings.welcomeTemplateId) : NONE}
          />
          {num("paymentCheckDays", "Won: remind me to check the payment after this many days", "0 turns it off.")}
        </div>
      </FieldSet>
      <SubmitButton pendingLabel="Saving" className="self-start">
        Save settings
      </SubmitButton>
      <FormMessage />
    </ZodForm>
  );
}

export function DoNotContact({ list }: { list: { email: string; reason: string; note: string; created_at: string }[] }) {
  const [busy, start] = useTransition();
  const reason: Record<string, string> = { unsubscribe: "Unsubscribed", bounce: "Bounced", complaint: "Marked as spam", manual: "Added by you" };
  return (
    <div className="space-y-4">
      <ZodForm schema={doNotContactSchema} action={addToDoNotContact} className="flex-row flex-wrap items-start gap-3">
        <TextField name="email" label="Email address" type="email" icon={MailIcon} className="min-w-60 flex-1" />
        <TextField name="note" label="Note" optional maxLength={300} placeholder="Asked on LinkedIn not to be emailed" className="min-w-60 flex-1" />
        <SubmitButton className="mt-7">Add</SubmitButton>
      </ZodForm>
      {list.length ? (
        <ul className="divide-y divide-line">
          {list.map((s) => (
            <li key={s.email} className="flex flex-wrap items-baseline gap-x-4 py-2">
              <span className="font-semibold">{s.email}</span>
              <span className="text-sm text-ink-soft">
                {reason[s.reason] ?? s.reason}, {formatWhen(s.created_at)}
                {s.note && `: ${s.note}`}
              </span>
              <button type="button" className="link ml-auto text-sm" disabled={busy} onClick={() => start(() => removeFromDoNotContact(s.email))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-soft">Nobody yet.</p>
      )}
    </div>
  );
}

export function RunNow() {
  const [busy, start] = useTransition();
  const [summary, setSummary] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" className="btn btn-line min-h-10 py-1.5" disabled={busy} onClick={() => start(async () => setSummary((await runNow()).summary))}>
        {busy ? "Running" : "Run automation now"}
      </button>
      <p role="status" className="text-ink-soft">
        {summary}
      </p>
    </div>
  );
}

export function StarterSet() {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" className="btn btn-solid min-h-10 py-1.5" disabled={busy} onClick={() => start(async () => setError((await addStarter()).error ?? ""))}>
        Add the starter set
      </button>
      <span className="text-ink-soft">Three outreach emails, a welcome email for won clients, and a 14-day sequence. Edit them to sound like you.</span>
      {error && <p className="font-semibold text-pomegranate">{error}</p>}
    </div>
  );
}
