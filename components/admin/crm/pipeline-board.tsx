"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { moveLead } from "@/app/admin/crm-actions";
import { STAGES, formatWhen, usd, type Lead, type Stage } from "@/lib/crm/schema";
import { DueText } from "./bits";

/** Cards in columns. Drag a card to another column, or use its menu, to move it. */
export function PipelineBoard({ leads }: { leads: Lead[] }) {
  const [shown, move] = useOptimistic(leads, (list, { id, stage }: { id: number; stage: Stage }) => list.map((l) => (l.id === id ? { ...l, stage } : l)));
  const [, start] = useTransition();
  const [over, setOver] = useState<Stage | null>(null);
  const [error, setError] = useState("");

  const send = (id: number, stage: Stage) => {
    const lead = shown.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    setError("");
    start(async () => {
      move({ id, stage });
      const result = await moveLead(id, stage);
      if (result.error) setError(result.error);
    });
  };

  return (
    <>
      {error && (
        <p role="alert" className="mb-4 font-semibold text-pomegranate">
          {error}
        </p>
      )}
      <div className="-mx-5 overflow-x-auto px-5 pb-4 md:-mx-10 md:px-10">
        <div className="grid min-w-max grid-flow-col auto-cols-[17rem] gap-4">
          {STAGES.map(([stage, label, hint]) => {
            const cards = shown.filter((l) => l.stage === stage);
            const total = cards.reduce((sum, l) => sum + l.value_usd, 0);
            return (
              <section
                key={stage}
                aria-label={label}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(stage);
                }}
                onDragLeave={() => setOver((s) => (s === stage ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  send(Number(e.dataTransfer.getData("text/plain")), stage);
                }}
                className={`flex min-h-[24rem] flex-col rounded-lg p-3 transition-colors ${over === stage ? "bg-glaze outline-2 outline-cobalt" : "bg-paper"}`}
              >
                <header className="px-1 pb-3">
                  <h2 className="flex items-baseline justify-between gap-2 font-bold">
                    {label} <span className="text-sm font-semibold text-ink-soft">{cards.length}</span>
                  </h2>
                  <p className="text-sm text-ink-soft">{total ? usd(total) : hint}</p>
                </header>
                <ul className="flex flex-1 flex-col gap-2.5">
                  {cards.map((lead) => (
                    <li
                      key={lead.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", String(lead.id));
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className="cursor-grab rounded-md border border-line bg-white p-3 text-ink shadow-sm active:cursor-grabbing"
                    >
                      <Link href={`/admin/crm/leads/${lead.id}`} className="block font-semibold hover:underline">
                        {lead.name}
                      </Link>
                      {(lead.business || lead.value_usd > 0) && (
                        <p className="flex justify-between gap-2 text-sm text-ink-soft">
                          <span className="truncate">{lead.business}</span>
                          {lead.value_usd > 0 && <span className="font-semibold text-ink">{usd(lead.value_usd)}</span>}
                        </p>
                      )}
                      <p className="mt-1.5 text-sm">{lead.call_at && new Date(lead.call_at) > new Date() ? <span className="font-semibold">Call {formatWhen(lead.call_at)}</span> : <DueText lead={lead} />}</p>
                      <label className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
                        <span className="sr-only">Move {lead.name} to</span>
                        <select
                          value={lead.stage}
                          onChange={(e) => send(lead.id, e.target.value as Stage)}
                          className="w-full rounded border border-line bg-white px-2 py-1 text-sm text-ink"
                        >
                          {STAGES.map(([value, text]) => (
                            <option key={value} value={value}>
                              {value === lead.stage ? text : `Move to ${text}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
