"use client";

import { useEffect, useRef, useState } from "react";
import { BuildingIcon, GlobeIcon, MailIcon, UserIcon } from "lucide-react";
import { runSiteCheck, type SiteCheckState } from "@/app/actions/site-check";
import { CheckboxField, FormMessage, SubmitButton, TextField, ZodForm } from "@/components/form";
import { siteCheckSchema } from "@/lib/schemas/public";
import { useUnfinished } from "./use-unfinished";

/** The free website check on /hire: runs in about ten seconds and shows the result here. */
export function SiteCheck() {
  const [done, setDone] = useState<SiteCheckState | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useUnfinished("website check", wrapper);
  useEffect(() => {
    if (done) result.current?.focus();
  }, [done]);

  if (done?.result) {
    const r = done.result;
    return (
      <div ref={result} tabIndex={-1} role="status" className="outline-none">
        <p className="flex flex-wrap items-baseline gap-x-4">
          <span className="display text-7xl tabular-nums md:text-8xl">{r.score}</span>
          <span className="text-xl text-ink-soft">out of 100 for {r.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
        </p>
        {r.problems.length ? (
          <ul className="mt-8 max-w-3xl border-b border-line">
            {r.problems.map((p) => (
              <li key={p.title} className="border-t border-line py-5">
                <p className="text-xl font-bold">{p.title}</p>
                <p className="mt-1 text-lg text-ink-soft">{p.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-xl">Nothing obvious to fix. The page is quick, works on phones and is easy to get in touch through.</p>
        )}
        <p className="mt-6 max-w-[56ch] text-lg text-ink-soft">
          {r.emailed ? "A copy is on its way to your inbox. " : ""}If you want any of this fixed, book the free call below and I&apos;ll tell you what it would take.
        </p>
        <a href="#book" data-magnet className="btn btn-solid mt-6">
          Book the free call
        </a>
      </div>
    );
  }

  return (
    <div ref={wrapper}>
    <ZodForm schema={siteCheckSchema} action={runSiteCheck} feedback="none" onSuccess={setDone} size="lg" className="grid max-w-3xl gap-5 sm:grid-cols-2">
      <TextField name="url" label="Your website" icon={GlobeIcon} inputMode="url" autoComplete="url" maxLength={300} placeholder="yourbusiness.com" className="sm:col-span-2" />
      <TextField name="name" label="Your name" icon={UserIcon} autoComplete="name" maxLength={100} />
      <TextField name="email" label="Email for the report" type="email" icon={MailIcon} autoComplete="email" maxLength={200} />
      <TextField name="business" label="Business name" optional icon={BuildingIcon} autoComplete="organization" maxLength={200} className="sm:col-span-2" />
      <CheckboxField name="consent" label="Email me the report, and Mehboob may follow up about it once. No mailing list." className="sm:col-span-2" />
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-col gap-4 sm:col-span-2">
        <SubmitButton variant="tile" size="xl" pendingLabel="Checking your site" data-magnet className="self-start">
          Check my website
        </SubmitButton>
        <FormMessage />
      </div>
    </ZodForm>
    </div>
  );
}
