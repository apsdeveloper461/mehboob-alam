"use client";

import { useActionState, useId, useState, useTransition } from "react";
import { addNote, completeStep, removeActivity, removeLead, type NoteState } from "@/app/admin/crm-actions";
import { inputClass } from "@/components/admin/form";
import { ACTIVITY_KINDS, activityLabel, formatWhen, type Activity, type Lead } from "@/lib/crm/schema";

/** Write down what happened: a note, a message sent, a call, an email. */
export function NoteForm({ leadId }: { leadId: number }) {
  const [state, action, pending] = useActionState<NoteState, FormData>(addNote.bind(null, leadId), {});
  const id = useId();
  return (
    <form key={state.added ?? 0} action={action} className="space-y-3">
      <div className="flex flex-wrap gap-x-5 gap-y-2" role="radiogroup" aria-label="What happened">
        {ACTIVITY_KINDS.map(([kind, label], i) => (
          <label key={kind} className="flex items-center gap-2 font-semibold">
            <input type="radio" name="kind" value={kind} defaultChecked={i === 0} className="size-4 accent-cobalt" /> {label}
          </label>
        ))}
      </div>
      <label htmlFor={id} className="sr-only">
        What happened
      </label>
      <textarea id={id} name="body" rows={3} required placeholder="They asked for a price for 3 pages…" className={`${inputClass} resize-y`} />
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-solid min-h-10 py-1.5 disabled:opacity-45" disabled={pending}>
          Add to history
        </button>
        {state.message && (
          <p role="alert" className="font-semibold text-pomegranate">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}

export function Timeline({ items }: { items: Activity[] }) {
  const [busy, start] = useTransition();
  if (!items.length) return <p className="text-ink-soft">Nothing yet.</p>;
  return (
    <ol className="space-y-4" aria-busy={busy}>
      {items.map((a) => (
        <li key={a.id} className="border-l-4 border-line pl-4">
          <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-ink-soft">
            <span className="font-semibold text-ink">{activityLabel[a.kind] ?? a.kind}</span>
            <time dateTime={a.created_at}>{formatWhen(a.created_at)}</time>
            {a.kind !== "stage" && (
              <button type="button" className="link ml-auto" disabled={busy} onClick={() => start(() => removeActivity(a.id))}>
                Remove
              </button>
            )}
          </p>
          <p className="mt-1 max-w-[70ch] whitespace-pre-wrap break-words">{a.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function StepDone({ lead }: { lead: Lead }) {
  const [busy, start] = useTransition();
  if (!lead.next_step && !lead.next_step_on) return null;
  return (
    <button type="button" className="btn btn-line min-h-10 py-1.5" disabled={busy} onClick={() => start(() => completeStep(lead.id))}>
      Mark next step done
    </button>
  );
}

export function DeleteLead({ lead }: { lead: Lead }) {
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  if (!asking)
    return (
      <button type="button" className="link text-pomegranate" onClick={() => setAsking(true)}>
        Delete this lead
      </button>
    );
  return (
    <p className="flex flex-wrap items-center gap-4">
      <span>Delete {lead.name} and all their history? This can&rsquo;t be undone.</span>
      <button type="button" className="link" onClick={() => setAsking(false)}>
        Keep
      </button>
      <button type="button" className="link font-semibold text-pomegranate" disabled={busy} onClick={() => start(() => removeLead(lead.id))}>
        Delete for good
      </button>
    </p>
  );
}
