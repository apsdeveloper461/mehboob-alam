"use client";

import { usePathname } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { sendMessage, type ContactState } from "@/app/actions/contact";

/** EmailJS settings carried over from the previous site. These identifiers are public by design. */
const EMAILJS = {
  service: "service_o9vjtyi",
  toOwner: "template_puz0k3a",
  toVisitor: "template_6b1wfbe",
  key: "7hwZANHfCJoqa-yiN",
};

function notify(values: NonNullable<ContactState["values"]>) {
  const [first_name, ...rest] = values.name.trim().split(/\s+/);
  const service_name = values.service || "General question";
  const send = (template_id: string, template_params: Record<string, string>) =>
    fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_id: EMAILJS.service, template_id, user_id: EMAILJS.key, template_params }),
    });
  // The message is already saved in the CMS inbox, so a failed email loses nothing.
  send(EMAILJS.toOwner, {
    first_name,
    last_name: rest.join(" "),
    from_email: values.email,
    phone: "",
    service_name,
    description: values.message,
  })
    .then(() => send(EMAILJS.toVisitor, { email: values.email, first_name, service_name, description: values.message }))
    .catch(() => {});
}

const field =
  "mt-1.5 w-full rounded-md border-2 border-transparent bg-white px-4 py-3 text-night transition-[border-color,box-shadow] duration-300 [color-scheme:light] placeholder:text-night/60 focus:border-saffron focus:shadow-[0_0_0_4px_rgb(244_178_35/0.3)] focus:outline-none aria-[invalid=true]:border-pomegranate";

/**
 * On the prices page the list offers the packages sold there, so a client never meets two menus;
 * everywhere else it offers the services from the CMS.
 */
export function ContactForm({ services, packages, email, thanks }: { services: string[]; packages: string[]; email: string; thanks: string }) {
  const onPrices = usePathname() === "/hire";
  const choices = onPrices ? [...packages, "Not sure yet"] : [...services, "A full-time role", "Something else"];
  const [state, action, pending] = useActionState<ContactState, FormData>(sendMessage, { status: "idle" });
  const done = useRef<HTMLDivElement>(null);
  const notified = useRef<ContactState | null>(null);

  useEffect(() => {
    if (state.status !== "sent" || notified.current === state) return;
    notified.current = state;
    done.current?.focus();
    if (state.values && process.env.NODE_ENV === "production") notify(state.values);
  }, [state]);

  if (state.status === "sent") {
    return (
      <div ref={done} tabIndex={-1} role="status" className="rounded-xl bg-white/10 p-8 outline-none">
        <p className="display-sm text-2xl">Message sent</p>
        <p className="mt-2 text-white/85">{thanks}</p>
      </div>
    );
  }

  const error = (key: "name" | "email" | "message") =>
    state.errors?.[key] ? (
      <span id={`${key}-error`} className="mt-1.5 block font-semibold text-[#ffc6d0]">
        {state.errors[key]}
      </span>
    ) : null;

  return (
    <form action={action} noValidate className="grid gap-5 sm:grid-cols-2">
      <label className="block font-semibold">
        Your name
        <input name="name" autoComplete="name" required maxLength={100} defaultValue={state.values?.name} aria-invalid={Boolean(state.errors?.name)} aria-describedby={state.errors?.name ? "name-error" : undefined} className={field} />
        {error("name")}
      </label>
      <label className="block font-semibold">
        Email
        <input name="email" type="email" autoComplete="email" required maxLength={200} defaultValue={state.values?.email} aria-invalid={Boolean(state.errors?.email)} aria-describedby={state.errors?.email ? "email-error" : undefined} className={field} />
        {error("email")}
      </label>
      <label className="block font-semibold sm:col-span-2">
        What do you need?
        <select key={state.values?.service} name="service" defaultValue={state.values?.service ?? ""} className={field}>
          <option value="">Choose one, if it fits</option>
          {choices.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="block font-semibold sm:col-span-2">
        Message
        <textarea name="message" rows={5} required maxLength={4000} defaultValue={state.values?.message} aria-invalid={Boolean(state.errors?.message)} aria-describedby={state.errors?.message ? "message-error" : undefined} className={`${field} resize-y`} />
        {error("message")}
      </label>
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
        <button disabled={pending} data-magnet className="btn btn-light disabled:opacity-70">
          {pending ? "Sending" : "Send message"}
        </button>
        {state.status === "error" && (
          <p role="alert" className="font-semibold text-[#ffc6d0]">
            {state.message}{" "}
            {!state.errors && email && (
              <a className="underline" href={`mailto:${email}`}>
                {email}
              </a>
            )}
          </p>
        )}
      </div>
    </form>
  );
}
