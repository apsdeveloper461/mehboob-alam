"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { MailIcon } from "lucide-react";
import { approveAction, briefAction, draftAction, importAction, rejectAction, researchAction, saveAgentSettingsAction, sendBriefNow, type ImportResult } from "@/app/admin/agent-actions";
import type { FormResult } from "@/app/admin/email-actions";
import { FileField, FormMessage, SelectField, SubmitButton, SwitchField, TextareaField, TextField, ZodForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { agentSettingsFormSchema, approveDraftSchema, draftRequestSchema, importSchema } from "@/lib/schemas/crm";
import type { Email } from "@/lib/crm/email-schema";
import { formatWhen, SOURCES, type Lead } from "@/lib/crm/schema";

function Status({ state, pending, working = "Working" }: { state: FormResult; pending: boolean; working?: string }) {
  return (
    <p role="status" aria-live="polite" className={state.ok ? "text-ink-soft" : "font-semibold text-pomegranate"}>
      {pending ? working : state.message}
    </p>
  );
}

/** A button that runs one server action and shows how it went. */
function RunButton({ run, label, working, solid }: { run: () => Promise<FormResult>; label: string; working: string; solid?: boolean }) {
  const [state, setState] = useState<FormResult>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant={solid ? "default" : "outline"} disabled={pending} onClick={() => start(async () => setState(await run()))}>
        {label}
      </Button>
      <Status state={state} pending={pending} working={working} />
    </div>
  );
}

const ORIGIN: Record<string, string> = { writer: "Writer agent", reply: "Reply agent", sequence: "Sequence step", rule: "Rule", manual: "You", system: "System" };

/* ------------------------------------------------------------- Lead page */

export function ResearchPanel({ lead, ready }: { lead: Lead; ready: boolean }) {
  const [summary, fit] = lead.research.split("\n\nFit: ");
  return (
    <div className="space-y-4">
      {lead.researched_at ? (
        <>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            {lead.fit_score != null && (
              <span className="text-2xl font-bold">
                {lead.fit_score}
                <span className="text-base font-semibold text-ink-soft">/100 fit</span>
              </span>
            )}
            <span className="text-sm text-ink-soft">Checked {formatWhen(lead.researched_at)}</span>
          </div>
          <p>{summary}</p>
          {fit && <p className="text-ink-soft">{fit}</p>}
          {lead.problems.length > 0 && (
            <div>
              <h3 className="font-bold">What could be better</h3>
              <ul className="mt-2 space-y-2">
                {lead.problems.map((p) => (
                  <li key={p.title}>
                    <span className="font-semibold">{p.title}.</span> {p.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {lead.opener && (
            <p>
              <span className="font-semibold">Opening line:</span> {lead.opener}
            </p>
          )}
        </>
      ) : (
        <p className="text-ink-soft">{lead.link ? "Not researched yet. The agent reads their website, lists what could be better and suggests an opening line." : "Add their website or profile link first."}</p>
      )}
      {ready ? lead.link && <RunButton run={() => researchAction(lead.id)} label={lead.researched_at ? "Research again" : "Research this lead"} working="Reading their site. This takes about a minute." /> : <AgentsOff />}
    </div>
  );
}

export function DraftWithAgent({ leadId, hasEmail, ready, firstContact }: { leadId: number; hasEmail: boolean; ready: boolean; firstContact: boolean }) {
  const [drafted, setDrafted] = useState(false);
  if (!ready) return <AgentsOff />;
  if (!hasEmail) return <p className="text-muted-foreground">Add their email address to draft one.</p>;
  return (
    <ZodForm schema={draftRequestSchema} action={draftAction.bind(null, leadId)} onSuccess={() => setDrafted(true)} className="gap-3">
      <TextField
        name="purpose"
        label="What should the email do?"
        maxLength={500}
        defaultValue={firstContact ? "First email: mention one thing I noticed and ask if a short call makes sense" : "Follow up on my last email in two or three lines"}
      />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton variant="outline" pendingLabel="Writing">
          Draft it
        </SubmitButton>
        {drafted && (
          <Link href="/admin/crm/inbox" className="link font-semibold">
            Open the inbox
          </Link>
        )}
      </div>
      <FormMessage />
    </ZodForm>
  );
}

export function CallBrief({ lead, ready }: { lead: Lead; ready: boolean }) {
  const stale = lead.call_brief && lead.call_brief_for !== lead.call_at;
  return (
    <div className="space-y-4">
      {lead.call_brief ? (
        <>
          {stale && <p className="font-semibold text-pomegranate">Written for an earlier call time.</p>}
          <div className="whitespace-pre-wrap">{lead.call_brief}</div>
        </>
      ) : (
        <p className="text-ink-soft">{lead.call_at ? "The brief is written by itself the day before the call." : "No call booked. You can still write one before a chat."}</p>
      )}
      {ready ? <RunButton run={() => briefAction(lead.id)} label={lead.call_brief ? "Write it again" : "Write the brief now"} working="Writing the brief" /> : <AgentsOff />}
    </div>
  );
}

function AgentsOff() {
  return <p className="text-ink-soft">Agents are off until ANTHROPIC_API_KEY is set. See Settings → Email sending.</p>;
}

/* --------------------------------------------------------------- Inbox */

export function DraftCard({ draft }: { draft: Email & { lead_name: string; lead_business: string } }) {
  const [sent, setSent] = useState(false);
  const [rejected, setRejected] = useState<FormResult>({});
  const [rejecting, startReject] = useTransition();
  if (sent || rejected.ok) return <p className="rounded-lg bg-card p-5 text-muted-foreground">{sent ? `Sent to ${draft.lead_name}.` : `Draft for ${draft.lead_name} removed.`}</p>;
  return (
    <article className="rounded-lg bg-card p-5 md:p-7">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-xl font-bold">
          <Link href={`/admin/crm/leads/${draft.lead_id}`} className="hover:underline">
            {draft.lead_name}
          </Link>
          {draft.lead_business && <span className="font-semibold text-muted-foreground">, {draft.lead_business}</span>}
        </h2>
        <span className="text-sm text-muted-foreground">
          {ORIGIN[draft.origin] ?? draft.origin}, {formatWhen(draft.created_at)} · to {draft.to_email}
        </span>
      </header>
      {draft.agent_note && (
        <p className="mb-4 rounded-md bg-muted px-4 py-3">
          {draft.reply_category && <span className="font-semibold">{draft.reply_category.replace(/_/g, " ")}: </span>}
          {draft.agent_note}
        </p>
      )}
      <ZodForm schema={approveDraftSchema} action={approveAction.bind(null, draft.id)} feedback="none" onSuccess={() => setSent(true)} className="gap-3">
        <TextField name="subject" label="Subject" defaultValue={draft.subject} maxLength={300} />
        <TextareaField
          name="body"
          label="Email"
          counter={false}
          rows={Math.min(18, Math.max(7, draft.body.split("\n").length + 2))}
          defaultValue={draft.body}
          description="Your footer and unsubscribe line are added when it sends."
        />
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton pendingLabel="Sending" disabled={rejecting}>
            Approve and send
          </SubmitButton>
          <Button type="button" variant="outline" disabled={rejecting} onClick={() => startReject(async () => setRejected(await rejectAction(draft.id)))}>
            {rejecting ? "Removing" : "Reject"}
          </Button>
          {rejected.message && !rejected.ok && <p className="font-semibold text-destructive">{rejected.message}</p>}
        </div>
        <FormMessage />
      </ZodForm>
    </article>
  );
}

/* ------------------------------------------------------------ Settings */

type AgentSettings = { autoResearch: boolean; callBriefs: boolean; replyAgent: boolean; morningBrief: boolean; briefTo: string };

export function AgentSettingsForm({ settings }: { settings: AgentSettings }) {
  const toggle = (name: keyof AgentSettings, label: string, description: string) => <SwitchField name={name} label={label} description={description} defaultChecked={Boolean(settings[name])} />;
  return (
    <div className="flex flex-col gap-5">
      <ZodForm schema={agentSettingsFormSchema} action={saveAgentSettingsAction} className="gap-5">
        <div className="grid gap-5 md:grid-cols-2">
          {toggle("autoResearch", "Research new leads by itself", "Up to three leads with a website each hour.")}
          {toggle("replyAgent", "Sort replies and draft answers", "Interested, not now, unsubscribe, away and referrals. Answers wait under Approve emails.")}
          {toggle("callBriefs", "Write call briefs", "The day before each booked call.")}
          {toggle("morningBrief", "Send me a morning brief", "One email after 8:00 Pakistan time.")}
        </div>
        <TextField name="briefTo" label="Send the brief to" optional type="email" icon={MailIcon} defaultValue={settings.briefTo} placeholder="you@example.com" />
        <SubmitButton pendingLabel="Saving" className="self-start">
          Save
        </SubmitButton>
        <FormMessage />
      </ZodForm>
      <RunButton run={sendBriefNow} label="Send today's brief now" working="Sending" />
    </div>
  );
}

/* -------------------------------------------------------------- Import */

export function ImportForm() {
  const [report, setReport] = useState<ImportResult["report"]>();
  return (
    <ZodForm schema={importSchema} action={importAction} onSuccess={(state: ImportResult) => setReport(state.report)} className="gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <FileField name="file" label="CSV file" accept=".csv,text/csv,.tsv,text/tab-separated-values" description="Up to 2 MB." />
        <div className="grid grid-cols-2 gap-4">
          <SelectField name="source" label="Where they came from" defaultValue="other" options={SOURCES.map(([value, label]) => ({ value, label }))} />
          <TextField name="kind" label="Type of business" optional placeholder="Dental clinic" maxLength={100} />
        </div>
      </div>
      <TextareaField
        name="pasted"
        label="Or paste the rows"
        optional
        counter={false}
        rows={5}
        className="[&_textarea]:font-mono [&_textarea]:text-sm"
        placeholder={"name,company,email,website,country\nSara Khan,Smile Dental,sara@example.com,smiledental.example,United Kingdom"}
      />
      <SubmitButton pendingLabel="Importing" className="self-start">
        Import
      </SubmitButton>
      <FormMessage />
      {report && (report.duplicates.length > 0 || report.problems.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2">
          {report.duplicates.length > 0 && (
            <div>
              <h3 className="font-bold">Already in the CRM ({report.duplicates.length})</h3>
              <ul className="mt-2 max-h-60 overflow-auto text-sm text-muted-foreground">
                {report.duplicates.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          )}
          {report.problems.length > 0 && (
            <div>
              <h3 className="font-bold text-destructive">Not added ({report.problems.length})</h3>
              <ul className="mt-2 max-h-60 overflow-auto text-sm">
                {report.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </ZodForm>
  );
}

/** The "Add to CRM" button for the bookmarks bar. */
export function Bookmarklet({ origin }: { origin: string }) {
  const code = `javascript:(()=>{const d=document,t=(d.querySelector('h1')||{}).innerText||d.title,s=(d.querySelector('meta[property="og:site_name"]')||{}).content||'',p=new URLSearchParams({name:t.trim().slice(0,200),business:s.slice(0,200),link:location.href.split('#')[0].slice(0,500)});window.open('${origin}/add-lead#'+p.toString(),'_blank')})()`;
  return (
    <div className="space-y-3">
      <p>
        Drag this button to your bookmarks bar:{" "}
        <Button asChild className="cursor-grab">
          <a href={code} onClick={(e) => e.preventDefault()} draggable>
            Add to CRM
          </a>
        </Button>
      </p>
      <p className="text-ink-soft">On a LinkedIn profile or a business website, click it. A new tab opens the Add a lead form with the name and link filled in. Nothing is saved until you press Add lead, and the page is read only in your own browser.</p>
    </div>
  );
}
