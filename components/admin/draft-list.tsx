"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setProjectFlags } from "@/app/admin/actions";

type Draft = { slug: string; title: string; tagline: string; picture: string };

/** Projects that aren't on the site yet, each with a button that puts it there. */
export function DraftList({ drafts }: { drafts: Draft[] }) {
  const [going, setGoing] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, run] = useTransition();

  const publish = ({ slug, title }: Draft) => {
    setGoing(slug);
    run(async () => {
      const result = await setProjectFlags(slug, { published: true });
      setStatus(result.ok ? `${title} is live.` : result.message);
      setGoing(null);
    });
  };

  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {drafts.map((d) => (
          <li key={d.slug} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.picture} alt="" loading="lazy" className="h-14 w-22 shrink-0 rounded bg-line object-cover" />
            <span className="min-w-0 flex-[1_1_12rem]">
              <span className="block font-bold">{d.title}</span>
              <span className="block text-sm text-ink-soft">{d.tagline}</span>
            </span>
            <span className="flex gap-2">
              <Link href={`/admin/projects/${d.slug}`} aria-label={`Edit ${d.title}`} className="inline-flex min-h-11 items-center rounded-md px-4 font-semibold shadow-[inset_0_0_0_1.5px_var(--color-line)] hover:text-cobalt">
                Edit
              </Link>
              <button type="button" disabled={busy} aria-label={`Publish ${d.title}`} onClick={() => publish(d)} className="min-h-11 rounded-md bg-night px-5 font-semibold text-white hover:bg-cobalt disabled:opacity-60">
                {going === d.slug ? "Publishing" : "Publish"}
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-3 min-h-6 text-base text-ink-soft">
        {status}
      </p>
    </>
  );
}
