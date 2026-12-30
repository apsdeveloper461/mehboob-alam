"use client";

import { useRouter } from "next/navigation";
import { useActionState, useId, useState, useTransition } from "react";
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
import { FILL_INS, fillIn, missingFillIns, STATUS_LABEL, type CrmSettings, type Email, type Enrollment, type FillValues, type Sequence, type Step, type Template } from "@/lib/crm/email-schema";
import { formatWhen } from "@/lib/crm/schema";

function Status({ state, pending }: { state: FormResult; pending: boolean }) {
  return (
    <p role="status" className={state.ok ? "text-ink-soft" : "font-semibold text-pomegranate"}>
      {pending ? "Working" : state.message}
    </p>
  );
}

const FILL_HINT = `Fill-ins: ${FILL_INS.map(([k]) => `{{${k}}}`).join(", ")}. A line with only an empty fill-in is left out.`;

/* ---------------------------------------------------------------- Compose */

/** Write to a lead from their page, from scratch or from a template. */
export function ComposeEmail({ leadId, templates, values, warning, blocked, replyTo }: { leadId: number; templates: Template[]; values: FillValues; warning?: string; blocked?: string; replyTo?: Email }) {
  const [state, action, pending] = useActionState(sendEmail.bind(null, leadId), {});
  const [subject, setSubject] = useState(state.values?.subject ?? (replyTo ? `Re: ${replyTo.subject.replace(/^re:\s*/i, "")}` : ""));
  const [body, setBody] = useState(state.values?.body ?? "");
  const [preview, setPreview] = useState(false);
  const ids = { template: useId(), subject: useId(), body: useId() };
  const missing = missingFillIns(`${subject}\n${body}`, values);

  if (blocked) return <p className="font-semibold text-pomegranate">{blocked}</p>;
  return (
    <form
      key={state.ok ? state.stamp : "compose"}
      action={action}
      className="space-y-4"
      onSubmit={(e) => {
        if (!confirm(`Send this email now?`)) e.preventDefault();
      }}
    >
      {warning && <p className="rounded-md bg-[#fdf0cf] p-3 font-semibold text-[#7a5300]">{warning}</p>}
      {replyTo && <input type="hidden" name="replyTo" value={replyTo.id} />}
      {templates.length > 0 && (
        <Field id={ids.template} label="Start from a template">
          <select
            id={ids.template}
            className={inputClass}
            defaultValue=""
            onChange={(e) => {
              const t = templates.find((x) => String(x.id) === e.target.value);
              if (t) {
                if (!replyTo) setSubject(t.subject);
                setBody(t.body);
              }
            }}
          >
            <option value="">Blank email</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field id={ids.subject} label="Subject" error={state.errors?.subject}>
        <input id={ids.subject} name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} maxLength={200} />
      </Field>
      <Field id={ids.body} label="Email" hint={FILL_HINT} error={state.errors?.body}>
        <textarea id={ids.body} name="body" rows={9} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputClass} resize-y`} />
      </Field>
      {missing.length > 0 && <p className="text-sm font-semibold text-[#7a5300]">No value yet for: {missing.join(", ")}.</p>}
      {preview && (
        <div className="rounded-md border border-line p-4">
          <p className="font-semibold">{fillIn(subject, values)}</p>
          <p className="mt-2 whitespace-pre-wrap">{fillIn(body, values)}</p>
          <p className="mt-3 text-sm text-ink-soft">Your name, address and an unsubscribe link are added underneath.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-solid min-h-10 py-1.5 disabled:opacity-45" disabled={pending || !subject.trim() || !body.trim()}>
          Send now
        </button>
        <button type="button" className="link" onClick={() => setPreview(!preview)}>
          {preview ? "Hide preview" : "Preview"}
        </button>
        <Status state={state} pending={pending} />
      </div>
    </form>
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
  const [asking, setAsking] = useState(false);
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
        {sequence &&
          (asking ? (
            <span className="flex gap-3">
              Delete it? Leads in it stop.
              <button type="button" className="link" onClick={() => setAsking(false)}>
                Keep
              </button>
              <button type="button" className="link font-semibold text-pomegranate" onClick={() => start(async () => { await removeSequence(sequence.id); router.push("/admin/crm/sequences"); })}>
                Delete
              </button>
            </span>
          ) : (
            <button type="button" className="link text-pomegranate" onClick={() => setAsking(true)}>
              Delete
            </button>
          ))}
        <p role="status" className={result.ok ? "text-ink-soft" : "font-semibold text-pomegranate"}>
          {busy ? "Saving" : result.message}
        </p>
      </div>
      {!templates.length && <p className="font-semibold text-[#7a5300]">Make a template first; email steps use one.</p>}
    </div>
  );
}

/* -------------------------------------------------------------- Templates */

export function TemplateEditor({ template }: { template?: Template }) {
  const [state, action, pending] = useActionState(saveTemplateAction.bind(null, template?.id ?? null), {});
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const v = state.values ?? template ?? { name: "", subject: "", body: "" };
  const ids = { name: useId(), subject: useId(), body: useId() };
  return (
    <form key={state.ok || !template ? (state.stamp ?? 0) : "t"} action={action} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={ids.name} label="Name" error={state.errors?.name}>
          <input id={ids.name} name="name" defaultValue={v.name} className={inputClass} maxLength={100} />
        </Field>
        <Field id={ids.subject} label="Subject" error={state.errors?.subject}>
          <input id={ids.subject} name="subject" defaultValue={v.subject} className={inputClass} maxLength={200} />
        </Field>
      </div>
      <Field id={ids.body} label="Email" hint={FILL_HINT} error={state.errors?.body}>
        <textarea id={ids.body} name="body" rows={8} defaultValue={v.body} className={`${inputClass} resize-y`} />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-solid min-h-10 py-1.5" disabled={pending}>
          {template ? "Save changes" : "Add template"}
        </button>
        {template && (
          <button
            type="button"
            className="link text-pomegranate"
            disabled={busy}
            onClick={() =>
              start(async () => {
                if (!confirm(`Delete "${template.name}"?`)) return;
                setError((await removeTemplate(template.id)).error ?? "");
              })
            }
          >
            Delete
          </button>
        )}
        <Status state={state} pending={pending} />
        {error && <p className="font-semibold text-pomegranate">{error}</p>}
      </div>
    </form>
  );
}

/* ------------------------------------------------------- Settings, lists */

export function SettingsForm({ settings, templates }: { settings: CrmSettings; templates: Template[] }) {
  const [state, action, pending] = useActionState(saveSettingsAction, {});
  const v = { ...settings, ...(state.values ?? {}) } as Record<string, unknown>;
  const e = state.errors ?? {};
  const num = (name: keyof CrmSettings, label: string, hint?: string, max = 100) => (
    <label className="block">
      <span className="mb-1.5 block font-semibold">{label}</span>
      <input name={name} type="number" min={0} max={max} defaultValue={String(v[name] ?? "")} className={inputClass} />
      {e[name] ? <span className="mt-1 block text-sm font-semibold text-pomegranate">{e[name]}</span> : hint && <span className="mt-1 block text-sm text-ink-soft">{hint}</span>}
    </label>
  );
  const str = (name: keyof CrmSettings, label: string, hint?: string) => (
    <label className="block">
      <span className="mb-1.5 block font-semibold">{label}</span>
      <input name={name} defaultValue={String(v[name] ?? "")} className={inputClass} />
      {e[name] ? <span className="mt-1 block text-sm font-semibold text-pomegranate">{e[name]}</span> : hint && <span className="mt-1 block text-sm text-ink-soft">{hint}</span>}
    </label>
  );
  return (
    <form key={state.stamp ?? 0} action={action} className="space-y-6">
      <div className="grid gap-5 md:grid-cols-3">
        {num("dailyCap", "Automatic emails a day", "Start around 20. Your own emails don't count.")}
        {num("startHour", "Send from (hour)", "In the lead's time zone.", 23)}
        {num("endHour", "Send until (hour)", undefined, 24)}
        {str("defaultTimeZone", "Time zone when unknown", "Used when the lead has none and their country isn't known.")}
        <label className="flex items-center gap-3 self-center font-semibold">
          <input type="checkbox" name="weekdaysOnly" defaultChecked={Boolean(v.weekdaysOnly)} className="size-5 accent-cobalt" /> Weekdays only
        </label>
        <label className="flex items-start gap-3 font-semibold md:col-span-3">
          <input type="checkbox" name="sequenceApproval" defaultChecked={Boolean(v.sequenceApproval)} className="mt-0.5 size-5 accent-cobalt" />
          <span>
            Sequence emails wait for my approval
            <span className="block text-sm font-normal text-ink-soft">Each step goes to the inbox as a draft instead of sending by itself. The next step is planned once you send or reject it.</span>
          </span>
        </label>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {str("senderName", "Your name in the footer")}
        {str("postalAddress", "Your postal address in the footer", "US law asks for one in sales email. A PO box or business address is fine.")}
      </div>
      <fieldset className="grid gap-5 md:grid-cols-2">
        <legend className="mb-3 text-lg font-bold">When X, do Y</legend>
        {num("noReplyDays", "No reply after this many days: set a follow-up", "0 turns it off.", 60)}
        {num("lostRevisitDays", "Lost: bring the lead back after this many days", "0 turns it off.", 730)}
        <label className="block">
          <span className="mb-1.5 block font-semibold">Won: send this welcome email</span>
          <select name="welcomeTemplateId" defaultValue={String(v.welcomeTemplateId ?? "")} className={inputClass}>
            <option value="">Don&rsquo;t send one</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {num("paymentCheckDays", "Won: remind me to check the payment after this many days", "0 turns it off.", 60)}
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-solid min-h-10 py-1.5" disabled={pending}>
          Save settings
        </button>
        <Status state={state} pending={pending} />
      </div>
    </form>
  );
}

export function DoNotContact({ list }: { list: { email: string; reason: string; note: string; created_at: string }[] }) {
  const [state, action, pending] = useActionState(addToDoNotContact, {});
  const [busy, start] = useTransition();
  const reason: Record<string, string> = { unsubscribe: "Unsubscribed", bounce: "Bounced", complaint: "Marked as spam", manual: "Added by you" };
  return (
    <div className="space-y-4">
      <form key={state.stamp ?? 0} action={action} className="flex flex-wrap items-end gap-3">
        <label className="block min-w-60 flex-1">
          <span className="mb-1.5 block font-semibold">Email address</span>
          <input name="email" type="email" required className={inputClass} />
        </label>
        <label className="block min-w-60 flex-1">
          <span className="mb-1.5 block font-semibold">Note</span>
          <input name="note" className={inputClass} maxLength={300} placeholder="Asked on LinkedIn not to be emailed" />
        </label>
        <button className="btn btn-solid min-h-11 py-2" disabled={pending}>
          Add
        </button>
        <Status state={state} pending={pending} />
      </form>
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
