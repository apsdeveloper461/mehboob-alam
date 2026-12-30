"use client";

import { Minus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { bumpOutreach } from "@/app/admin/crm-actions";
import { CHANNELS, type Channel } from "@/lib/crm/schema";

/** One click for each outreach message you send, per channel. The minus fixes a wrong click. */
export function OutreachButtons({ today }: { today: Partial<Record<Channel, number>> }) {
  const [counts, setCounts] = useState(today);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const bump = (channel: Channel, by: 1 | -1) => {
    if (by === -1 && !counts[channel]) return;
    setCounts((c) => ({ ...c, [channel]: Math.max((c[channel] ?? 0) + by, 0) }));
    setError("");
    start(async () => {
      const result = await bumpOutreach(channel, by);
      if (result.error) {
        setError(result.error);
        setCounts((c) => ({ ...c, [channel]: Math.max((c[channel] ?? 0) - by, 0) }));
      } else if (result.sent !== undefined) setCounts((c) => ({ ...c, [channel]: result.sent }));
    });
  };

  const total = Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
  return (
    <div>
      <p className="mb-4 text-base">
        <strong className="text-3xl">{total}</strong> sent today
      </p>
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {CHANNELS.map(([channel, label]) => (
          <li key={channel} className="flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-ink">
            <span className="flex-1 font-semibold">{label}</span>
            <button type="button" onClick={() => bump(channel, -1)} disabled={busy || !counts[channel]} aria-label={`One less on ${label}`} className="flex size-9 items-center justify-center rounded-md text-ink-soft hover:bg-glaze disabled:opacity-30">
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className="w-8 text-center font-bold tabular-nums" aria-live="polite" aria-label={`${counts[channel] ?? 0} on ${label} today`}>
              {counts[channel] ?? 0}
            </span>
            <button type="button" disabled={busy} onClick={() => bump(channel, 1)} aria-label={`One more sent on ${label}`} className="flex size-9 items-center justify-center rounded-md bg-cobalt text-white hover:opacity-90 disabled:opacity-50">
              <Plus size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-3 font-semibold text-pomegranate">
          {error}
        </p>
      )}
    </div>
  );
}
