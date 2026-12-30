"use client";

import Link from "next/link";
import { useActionState, useId, useState, useTransition } from "react";
import { approveAction, briefAction, draftAction, importAction, rejectAction, researchAction, saveAgentSettingsAction, sendBriefNow, type ImportResult } from "@/app/admin/agent-actions";
import type { FormResult } from "@/app/admin/email-actions";
import { inputClass } from "@/components/admin/form";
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
      <button type="button" disabled={pending} onClick={() => start(async () => setState(await run()))} className={`btn ${solid ? "btn-solid" : ""} min-h-10 py-1.5`}>
        {label}
      </button>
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
  const [state, action, pending] = useActionState(draftAction.bind(null, leadId), {} as FormResult);
  const id = useId();
  if (!ready) return <AgentsOff />;
  if (!hasEmail) return <p className="text-ink-soft">Add their email address to draft one.</p>;
  return (
    <form action={action} className="space-y-3">
      <label htmlFor={id} className="block font-semibold">
        What should the email do?
      </label>
      <input id={id} name="purpose" defaultValue={firstContact ? "First email: mention one thing I noticed and ask if a short call makes sense" : "Follow up on my last email in two or three lines"} className={inputClass} />
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn min-h-10 py-1.5">
          Draft it
        </button>
        <Status state={state} pending={pending} working="Writing" />
        {state.ok && (
          <Link href="/admin/crm/inbox" className="link font-semibold">
            Open the inbox
          </Link>
        )}
      </div>
    </form>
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
  return <p className="text-ink-soft">Agents are off until ANTHROPIC_API_KEY is set. See Sales → Email.</p>;
}

/* --------------------------------------------------------------- Inbox */

export function DraftCard({ draft }: { draft: Email & { lead_name: string; lead_business: string } }) {
  const [state, action, pending] = useActionState(approveAction.bind(null, draft.id), {} as FormResult);
  const [rejected, setRejected] = useState<FormResult>({});
  const [rejecting, startReject] = useTransition();
  const subjectId = useId();
  const bodyId = useId();
  if (state.ok || rejected.ok) return <p className="rounded-lg bg-paper p-5 text-ink-soft">{state.ok ? `Sent to ${draft.lead_name}.` : `Draft for ${draft.lead_name} removed.`}</p>;
  return (
    <article className="rounded-lg bg-paper p-5 md:p-7">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-xl font-bold">
          <Link href={`/admin/crm/leads/${draft.lead_id}`} className="hover:underline">
            {draft.lead_name}
          </Link>
          {draft.lead_business && <span className="font-semibold text-ink-soft">, {draft.lead_business}</span>}
        </h2>
        <span className="text-sm text-ink-soft">
          {ORIGIN[draft.origin] ?? draft.origin}, {formatWhen(draft.created_at)} · to {draft.to_email}
        </span>
      </header>
      {draft.agent_note && (
        <p className="mb-4 rounded-md bg-glaze/60 px-4 py-3">
          {draft.reply_category && <span className="font-semibold">{draft.reply_category.replace(/_/g, " ")}: </span>}
          {draft.agent_note}
        </p>
      )}
      <form action={action} className="space-y-3">
        <label htmlFor={subjectId} className="block font-semibold">
          Subject
        </label>
        <input id={subjectId} name="subject" defaultValue={draft.subject} className={inputClass} />
        <label htmlFor={bodyId} className="block font-semibold">
          Email
        </label>
        <textarea id={bodyId} name="body" rows={Math.min(18, Math.max(7, draft.body.split("\n").length + 2))} defaultValue={draft.body} className={`${inputClass} resize-y`} />
        <p className="text-sm text-ink-soft">Your footer and unsubscribe line are added when it sends.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={pending || rejecting} className="btn btn-solid min-h-10 py-1.5">
            Approve and send
          </button>
          <button type="button" disabled={pending || rejecting} onClick={() => startReject(async () => setRejected(await rejectAction(draft.id)))} className="btn min-h-10 py-1.5">
            Reject
          </button>
          <Status state={rejected.message ? rejected : state} pending={pending || rejecting} working={rejecting ? "Removing" : "Sending"} />
        </div>
      </form>
    </article>
  );
}

/* ------------------------------------------------------------ Settings */

type AgentSettings = { autoResearch: boolean; callBriefs: boolean; replyAgent: boolean; morningBrief: boolean; briefTo: string };

export function AgentSettingsForm({ settings }: { settings: AgentSettings }) {
  const [state, action, pending] = useActionState(saveAgentSettingsAction, {} as FormResult);
  const briefId = useId();
  const box = (name: keyof AgentSettings, label: string, hint: string) => (
    <label className="flex items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={Boolean(settings[name])} className="mt-1 size-5 accent-cobalt" />
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block text-sm text-ink-soft">{hint}</span>
      </span>
    </label>
  );
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        {box("autoResearch", "Research new leads by itself", "Up to three leads with a website each hour.")}
        {box("replyAgent", "Sort replies and draft answers", "Interested, not now, unsubscribe, away and referrals. Answers wait in the inbox.")}
        {box("callBriefs", "Write call briefs", "The day before each booked call.")}
        {box("morningBrief", "Send me a morning brief", "One email after 8:00 Pakistan time.")}
      </div>
      <label htmlFor={briefId} className="block">
        <span className="mb-1.5 block font-semibold">Send the brief to</span>
        <input id={briefId} name="briefTo" type="email" defaultValue={settings.briefTo} className={inputClass} placeholder="you@example.com" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn btn-solid min-h-10 py-1.5">
          Save
        </button>
        <Status state={state} pending={pending} />
      </div>
      <RunButton run={sendBriefNow} label="Send today's brief now" working="Sending" />
    </form>
  );
}

/* -------------------------------------------------------------- Import */

export function ImportForm() {
  const [state, action, pending] = useActionState(importAction, {} as ImportResult);
  const fileId = useId();
  const pasteId = useId();
  const sourceId = useId();
  const kindId = useId();
  const report = state.report;
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <label htmlFor={fileId} className="block">
          <span className="mb-1.5 block font-semibold">CSV file</span>
          <input id={fileId} name="file" type="file" accept=".csv,text/csv,.tsv,text/tab-separated-values" className={inputClass} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label htmlFor={sourceId} className="block">
            <span className="mb-1.5 block font-semibold">Where they came from</span>
            <select id={sourceId} name="source" defaultValue="other" className={inputClass}>
              {SOURCES.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor={kindId} className="block">
            <span className="mb-1.5 block font-semibold">Type of business</span>
            <input id={kindId} name="kind" placeholder="Dental clinic" className={inputClass} />
          </label>
        </div>
      </div>
      <label htmlFor={pasteId} className="block">
        <span className="mb-1.5 block font-semibold">Or paste the rows</span>
        <textarea id={pasteId} name="pasted" rows={5} className={`${inputClass} resize-y font-mono text-sm`} placeholder={"name,company,email,website,country\nSara Khan,Smile Dental,sara@example.com,smiledental.example,United Kingdom"} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn btn-solid min-h-10 py-1.5">
          Import
        </button>
        <Status state={state} pending={pending} working="Importing" />
      </div>
      {report && (report.duplicates.length > 0 || report.problems.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2">
          {report.duplicates.length > 0 && (
            <div>
              <h3 className="font-bold">Already in the CRM ({report.duplicates.length})</h3>
              <ul className="mt-2 max-h-60 overflow-auto text-sm text-ink-soft">
                {report.duplicates.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          )}
          {report.problems.length > 0 && (
            <div>
              <h3 className="font-bold text-pomegranate">Not added ({report.problems.length})</h3>
              <ul className="mt-2 max-h-60 overflow-auto text-sm">
                {report.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

/** The "Add to CRM" button for the bookmarks bar. */
export function Bookmarklet({ origin }: { origin: string }) {
  const code = `javascript:(()=>{const d=document,t=(d.querySelector('h1')||{}).innerText||d.title,s=(d.querySelector('meta[property="og:site_name"]')||{}).content||'',p=new URLSearchParams({name:t.trim().slice(0,200),business:s.slice(0,200),link:location.href.split('#')[0].slice(0,500)});window.open('${origin}/add-lead#'+p.toString(),'_blank')})()`;
  return (
    <div className="space-y-3">
      <p>
        Drag this button to your bookmarks bar:{" "}
        <a href={code} onClick={(e) => e.preventDefault()} className="btn btn-solid min-h-10 cursor-grab py-1.5" draggable>
          Add to CRM
        </a>
      </p>
      <p className="text-ink-soft">On a LinkedIn profile or a business website, click it. A new tab opens the Add a lead form with the name and link filled in. Nothing is saved until you press Add lead, and the page is read only in your own browser.</p>
    </div>
  );
}
