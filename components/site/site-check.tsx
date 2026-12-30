"use client";

import { useActionState, useEffect, useRef } from "react";
import { runSiteCheck, type SiteCheckState } from "@/app/actions/site-check";

const field =
  "mt-1.5 w-full rounded-md border-2 border-line bg-white px-4 py-3 text-night transition-[border-color,box-shadow] duration-300 [color-scheme:light] placeholder:text-night/55 focus:border-cobalt focus:shadow-[0_0_0_4px_rgb(35_71_201/0.2)] focus:outline-none aria-[invalid=true]:border-pomegranate";

/** The free website check on /hire: runs in about ten seconds and shows the result here. */
export function SiteCheck() {
  const [state, action, pending] = useActionState<SiteCheckState, FormData>(runSiteCheck, { status: "idle" });
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.status === "done") result.current?.focus();
  }, [state]);

  if (state.status === "done" && state.result) {
    const r = state.result;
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

  const error = (key: "url" | "name" | "email" | "consent") =>
    state.errors?.[key] ? (
      <span id={`check-${key}-error`} className="mt-1.5 block font-semibold text-pomegranate">
        {state.errors[key]}
      </span>
    ) : null;
  const invalid = (key: "url" | "name" | "email") => ({ "aria-invalid": Boolean(state.errors?.[key]), "aria-describedby": state.errors?.[key] ? `check-${key}-error` : undefined });

  return (
    <form action={action} noValidate className="grid max-w-3xl gap-5 sm:grid-cols-2">
      <label className="block font-semibold sm:col-span-2">
        Your website
        <input name="url" inputMode="url" autoComplete="url" required maxLength={300} placeholder="yourbusiness.com" defaultValue={state.values?.url} {...invalid("url")} className={field} />
        {error("url")}
      </label>
      <label className="block font-semibold">
        Your name
        <input name="name" autoComplete="name" required maxLength={100} defaultValue={state.values?.name} {...invalid("name")} className={field} />
        {error("name")}
      </label>
      <label className="block font-semibold">
        Email for the report
        <input name="email" type="email" autoComplete="email" required maxLength={200} defaultValue={state.values?.email} {...invalid("email")} className={field} />
        {error("email")}
      </label>
      <label className="block font-semibold sm:col-span-2">
        Business name <span className="font-normal text-ink-soft">(optional)</span>
        <input name="business" autoComplete="organization" maxLength={200} defaultValue={state.values?.business} className={field} />
      </label>
      <label className="flex items-start gap-3 sm:col-span-2">
        <input type="checkbox" name="consent" className="mt-1 size-5 shrink-0 accent-cobalt" aria-describedby={state.errors?.consent ? "check-consent-error" : undefined} />
        <span>
          Email me the report, and Mehboob may follow up about it once. No mailing list.
          {error("consent")}
        </span>
      </label>
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
        <button disabled={pending} data-magnet className="btn btn-solid disabled:opacity-70">
          {pending ? "Checking your site" : "Check my website"}
        </button>
        {state.status === "error" && !state.errors && (
          <p role="alert" className="font-semibold text-pomegranate">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
