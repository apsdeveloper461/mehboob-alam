"use client";

import { useState, useTransition } from "react";
import { deleteMessage, markMessage } from "@/app/admin/actions";
import type { InboxItem } from "@/lib/messages";
import { formatStamp } from "@/lib/site";

export function MessageList({ items }: { items: InboxItem[] }) {
  const [asking, setAsking] = useState("");
  const [busy, run] = useTransition();
  if (items.length === 0) return <p className="rounded-lg bg-paper p-8">No messages yet. When someone uses the contact form, it lands here.</p>;
  return (
    <ul className="space-y-4" aria-busy={busy}>
      {items.map((m) => (
        <li key={m.id} className={`rounded-lg bg-paper p-5 md:p-7 ${m.read ? "" : "shadow-[inset_6px_0_0_var(--color-saffron)]"}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 className="text-xl font-bold">
              {m.name}
              {!m.read && <span className="sr-only"> (unread)</span>}
            </h2>
            <time dateTime={m.receivedAt} className="text-base text-ink-soft">
              {formatStamp(m.receivedAt)}
            </time>
          </div>
          <p className="text-base text-ink-soft">
            {m.email}
            {m.service && `, about ${m.service}`}
          </p>
          <p className="mt-4 max-w-[75ch] whitespace-pre-wrap break-words">{m.message}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-base">
            <a className="btn btn-solid min-h-10 py-1.5" href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.service || "Your message"}`)}`}>
              Reply by email
            </a>
            <button type="button" className="link font-semibold" disabled={busy} onClick={() => run(() => markMessage(m.key, !m.read))}>
              {m.read ? "Mark as unread" : "Mark as read"}
            </button>
            {asking === m.id ? (
              <>
                <button type="button" className="link" onClick={() => setAsking("")}>
                  Keep
                </button>
                <button type="button" className="link font-semibold text-pomegranate" disabled={busy} onClick={() => run(() => deleteMessage(m.key))}>
                  Delete for good
                </button>
              </>
            ) : (
              <button type="button" className="link" onClick={() => setAsking(m.id)}>
                Delete
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
