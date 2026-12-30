"use client";

import { useActionState, useId } from "react";
import { saveLead, type LeadFormState } from "@/app/admin/crm-actions";
import { Field, inputClass } from "@/components/admin/form";
import { DEAL_PACKAGES, SOURCES, STAGES, type Lead, type LeadInput } from "@/lib/crm/schema";

type Values = Partial<Lead>;

function Input({ name, label, values, errors, type = "text", hint, placeholder, className }: { name: keyof LeadInput; label: string; values: Values; errors?: LeadFormState["errors"]; type?: string; hint?: string; placeholder?: string; className?: string }) {
  const id = useId();
  const error = errors?.[name];
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={values[name] == null ? "" : String(values[name])}
        placeholder={placeholder}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? 1 : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={inputClass}
      />
    </Field>
  );
}

function Select({ name, label, values, options, hint }: { name: keyof LeadInput; label: string; values: Values; options: readonly (readonly [string, string, ...string[]])[]; hint?: string }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint}>
      <select id={id} name={name} defaultValue={String(values[name] ?? options[0][0])} className={inputClass}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Adds a lead, or edits one when `lead` is given. */
export function LeadForm({ lead, prefill }: { lead?: Lead; prefill?: Values }) {
  const [state, action, pending] = useActionState(saveLead.bind(null, lead?.id ?? null), {});
  const values = (state.values ?? lead ?? { source: "linkedin", stage: "new", ...Object.fromEntries(Object.entries(prefill ?? {}).filter(([, v]) => v)) }) as Values & { note?: string };
  const e = state.errors;
  const noteId = useId();
  const packages: [string, string][] = [["", "Not decided"], ...DEAL_PACKAGES.map(([name, usd]): [string, string] => [name, usd ? `${name} ($${usd.toLocaleString("en-US")})` : name])];
  if (lead?.package && !packages.some(([p]) => p === lead.package)) packages.push([lead.package, lead.package]);

  return (
    <form key={state.stamp ?? 0} action={action} className="space-y-6" noValidate>
      <section className="rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Who</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Input name="name" label="Name" values={values} errors={e} />
          <Input name="business" label="Business" values={values} errors={e} />
          <Input name="kind" label="Type of business" values={values} errors={e} placeholder="Clinic, salon, startup" />
          <Input name="country" label="Country" values={values} errors={e} />
          <Input name="email" label="Email" type="email" values={values} errors={e} />
          <Input name="phone" label="Phone or WhatsApp" type="tel" values={values} errors={e} />
          <Input name="link" label="Website or profile link" type="url" values={values} errors={e} placeholder="https://" className="md:col-span-2" />
          <Input name="time_zone" label="Time zone" values={values} errors={e} placeholder="Europe/London" hint="Empty: guessed from the country. Emails go out in their office hours." />
          <label className="flex items-center gap-3 self-center font-semibold">
            <input type="checkbox" name="sole_trader" defaultChecked={Boolean(values.sole_trader)} className="size-5 accent-cobalt" /> Sole trader (UK: needs consent before automatic email)
          </label>
          <Input name="opener" label="Personal opening line" values={values} errors={e} placeholder="Saw your clinic just opened a second branch in Leeds." hint="Fills {{opener}} in templates. One true, specific sentence." className="md:col-span-2" />
        </div>
      </section>

      <section className="rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Deal</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Select name="source" label="Where they came from" values={values} options={SOURCES} />
          <Select name="stage" label="Stage" values={values} options={STAGES} />
          <Select name="package" label="Package" values={values} options={packages} />
          <Input name="value_usd" label="Deal value in dollars" type="number" values={values} errors={e} hint="Left at 0, it takes the package price." />
          <Input name="lost_reason" label="Why it was lost" values={values} errors={e} hint="Only for lost deals: price, timing, no reply." className="md:col-span-2" />
        </div>
      </section>

      <section className="rounded-lg bg-paper p-5 md:p-7">
        <h2 className="text-xl font-bold">Next step</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Input name="next_step" label="What to do next" values={values} errors={e} placeholder="Send portfolio link" />
          <Input name="next_step_on" label="By when" type="date" values={values} errors={e} />
          {!lead && (
            <Field id={noteId} label="First note" hint="Optional: how you found them, what they need." className="md:col-span-2">
              <textarea id={noteId} name="note" rows={3} defaultValue={values.note ?? ""} className={`${inputClass} resize-y`} />
            </Field>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-solid min-h-11 py-2 disabled:opacity-45" disabled={pending}>
          {lead ? "Save changes" : "Add lead"}
        </button>
        <p role="status" className={state.saved ? "text-ink-soft" : "font-semibold text-pomegranate"}>
          {pending ? "Saving" : state.message}
        </p>
      </div>
    </form>
  );
}
