"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { MailIcon, PhoneIcon, UserIcon } from "lucide-react";
import { sendMessage, type ContactState } from "@/app/actions/contact";
import { FormMessage, SelectField, SubmitButton, TextareaField, TextField, useZodForm, ZodForm } from "@/components/form";
import { contactSchema } from "@/lib/schemas/public";
import { BOOKING_URL, CALL_MINUTES } from "@/lib/offer";
import { CHOOSE_PACKAGE } from "./choose-package";
import { Roll } from "./roll";
import { useUnfinished } from "./use-unfinished";

/** EmailJS settings carried over from the previous site. These identifiers are public by design. */
const EMAILJS = {
  service: "service_o9vjtyi",
  toOwner: "template_puz0k3a",
  toVisitor: "template_6b1wfbe",
  key: "7hwZANHfCJoqa-yiN",
};

function notify(values: NonNullable<ContactState["sent"]>) {
  const [first_name, ...rest] = values.name.trim().split(/\s+/);
  const service_name = values.service || "General question";
  const send = (template_id: string, template_params: Record<string, string>) =>
    fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ service_id: EMAILJS.service, template_id, user_id: EMAILJS.key, template_params }),
    });
  // The message is already saved in the CMS inbox, so a failed email loses nothing.
  send(EMAILJS.toOwner, { first_name, last_name: rest.join(" "), from_email: values.email, phone: values.phone, service_name, description: values.message })
    .then(() => send(EMAILJS.toVisitor, { email: values.email, first_name, service_name, description: values.message }))
    .catch(() => {});
}

/**
 * On the prices page the list offers the packages sold there, so a client never meets two menus;
 * everywhere else it offers the services from the CMS.
 */
export function ContactForm({ services, packages, email, thanks }: { services: string[]; packages: string[]; email: string; thanks: string }) {
  const onPrices = usePathname() === "/hire";
  const choices = useMemo(() => (onPrices ? [...packages, "Not sure yet"] : [...services, "A full-time role", "Something else"]), [onPrices, packages, services]);
  const [sent, setSent] = useState<ContactState | null>(null);
  const [choice, setChoice] = useState("");
  const done = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useUnfinished("contact form", wrapper);

  // A package button on /hire picks its package here, then the visitor only has to write.
  useEffect(() => {
    const pick = (event: Event) => {
      const name = (event as CustomEvent<string>).detail;
      if (!choices.includes(name)) return;
      setChoice(name);
      document.querySelector<HTMLTextAreaElement>("#contact textarea[name=\"message\"]")?.focus({ preventScroll: true });
    };
    window.addEventListener(CHOOSE_PACKAGE, pick);
    return () => window.removeEventListener(CHOOSE_PACKAGE, pick);
  }, [choices]);

  useEffect(() => {
    if (!sent) return;
    done.current?.focus();
    // The server emails the copies once Resend is set up; until then the browser does.
    if (sent.sent && !sent.sent.mailed && process.env.NODE_ENV === "production") notify(sent.sent);
  }, [sent]);

  if (sent) {
    return (
      <div ref={done} tabIndex={-1} role="status" className="rounded-xl bg-white/10 p-8 outline-none">
        <p className="display-sm text-2xl">Message sent</p>
        <p className="mt-2 text-white/85">{thanks}</p>
        <p className="mt-6 text-lg">Want to talk sooner? Pick a time for a free {CALL_MINUTES}-minute call.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          {/* On /hire the calendar is further up the page; elsewhere it opens there. */}
          <a href={onPrices ? "#book" : "/hire#book"} data-magnet className="btn btn-solid">
            <Roll>Book a free call</Roll>
          </a>
          <a href={BOOKING_URL} target="_blank" rel="noopener" className="underline-grow font-semibold">
            Or open Cal.com
          </a>
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapper}>
    <ZodForm schema={contactSchema} action={sendMessage} feedback="none" onSuccess={setSent} size="lg" className="fields-on-night grid gap-5 sm:grid-cols-2">
      <TextField name="name" label="Your name" icon={UserIcon} autoComplete="name" maxLength={100} />
      <TextField name="email" label="Email" type="email" icon={MailIcon} autoComplete="email" maxLength={200} />
      <TextField name="phone" label="Phone or WhatsApp" optional type="tel" icon={PhoneIcon} autoComplete="tel" inputMode="tel" maxLength={50} className="sm:col-span-2" />
      <SelectField
        name="service"
        label="What do you need?"
        optional
        placeholder="Choose one, if it fits"
        value={choice}
        onValueChange={setChoice}
        options={choices.map((choice) => ({ value: choice, label: choice }))}
        className="sm:col-span-2"
      />
      <TextareaField name="message" label="Message" rows={5} maxLength={4000} counter={false} className="sm:col-span-2" />
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-col gap-4 sm:col-span-2">
        <SubmitButton variant="tile-light" size="xl" pendingLabel="Sending" data-magnet className="self-start">
          Send message
        </SubmitButton>
        <FormMessage />
        {/* The form's own errors already say to email instead; this gives the address. */}
        {email && <EmailFallback email={email} />}
        <p className="text-sm text-white/70">If you get cut off before sending, I may follow up once using the email or phone you typed.</p>
      </div>
    </ZodForm>
    </div>
  );
}

/** The email address, shown only after the form itself failed (not for a wrong field). */
function EmailFallback({ email }: { email: string }) {
  const form = useZodForm();
  const state = form?.state;
  if (!state || state.ok || !state.message || (state.errors && Object.keys(state.errors).length)) return null;
  return (
    <a className="font-semibold text-[#ffc6d0] underline" href={`mailto:${email}`}>
      {email}
    </a>
  );
}
