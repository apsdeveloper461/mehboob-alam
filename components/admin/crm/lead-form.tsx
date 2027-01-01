"use client";

import { GlobeIcon, MailIcon, PhoneIcon } from "lucide-react";
import { saveLead } from "@/app/admin/crm-actions";
import { CheckboxField, DateField, FormMessage, SelectField, SubmitButton, TextareaField, TextField, ZodForm, type Option } from "@/components/form";
import { Section } from "@/components/blocks/page";
import { SOURCES, STAGES, type Lead } from "@/lib/crm/schema";
import { leadFormSchema, NONE } from "@/lib/schemas/crm";

type Values = Partial<Lead>;

const options = (list: readonly (readonly [string, string, ...string[]])[]): Option[] => list.map(([value, label]) => ({ value, label }));
const text = (value: unknown) => (value == null ? "" : String(value));

/** Someone who can bring or work a lead, for the two dropdowns. */
export type LeadPerson = { id: number; name: string; role: string; active: boolean };

function peopleOptions(people: LeadPerson[], roles: string[], current: number | null | undefined, none: string): Option[] {
  const label = (p: LeadPerson) => (p.role === "platform" ? `${p.name} (platform)` : p.name);
  return [{ value: NONE, label: none }, ...people.filter((p) => roles.includes(p.role) && (p.active || p.id === current)).map((p) => ({ value: String(p.id), label: label(p) }))];
}

/** Adds a lead, or edits one when `lead` is given. */
export function LeadForm({ lead, prefill, packages: deals, people = [] }: { lead?: Lead; prefill?: Values; packages: [name: string, usd: number][]; people?: LeadPerson[] }) {
  const values: Values = lead ?? { source: "linkedin", stage: "new", ...Object.fromEntries(Object.entries(prefill ?? {}).filter(([, v]) => v)) };
  const packages: Option[] = [{ value: NONE, label: "Not decided" }, ...deals.map(([name, usd]) => ({ value: name, label: usd ? `${name} ($${usd.toLocaleString("en-US")})` : name }))];
  if (lead?.package && !packages.some((p) => p.value === lead.package)) packages.push({ value: lead.package, label: lead.package });

  return (
    <ZodForm schema={leadFormSchema} action={saveLead.bind(null, lead?.id ?? null)} className="gap-6">
      <Section title="Who">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField name="name" label="Name" defaultValue={text(values.name)} maxLength={200} />
          <TextField name="business" label="Business" optional defaultValue={text(values.business)} maxLength={200} />
          <TextField name="kind" label="Type of business" optional defaultValue={text(values.kind)} placeholder="Clinic, salon, startup" maxLength={100} />
          <TextField name="country" label="Country" optional defaultValue={text(values.country)} maxLength={80} />
          <TextField name="email" label="Email" optional type="email" icon={MailIcon} defaultValue={text(values.email)} maxLength={200} />
          <TextField name="phone" label="Phone or WhatsApp" optional type="tel" icon={PhoneIcon} defaultValue={text(values.phone)} maxLength={50} />
          <TextField name="link" label="Website or profile link" optional type="url" icon={GlobeIcon} defaultValue={text(values.link)} placeholder="https://" maxLength={500} className="md:col-span-2" />
          <TextField name="time_zone" label="Time zone" optional defaultValue={text(values.time_zone)} placeholder="Europe/London" maxLength={60} description="Empty: guessed from the country. Emails go out in their office hours." />
          <CheckboxField name="sole_trader" label="Sole trader" description="UK: needs consent before automatic email." defaultChecked={Boolean(values.sole_trader)} className="self-center" />
          <TextField
            name="opener"
            label="Personal opening line"
            optional
            defaultValue={text(values.opener)}
            placeholder="Saw your clinic just opened a second branch in Leeds."
            maxLength={500}
            description="Fills {{opener}} in templates. One true, specific sentence."
            className="md:col-span-2"
          />
        </div>
      </Section>

      <Section title="Deal">
        <div className="grid gap-5 md:grid-cols-2">
          <SelectField name="source" label="Where they came from" options={options(SOURCES)} defaultValue={text(values.source) || SOURCES[0][0]} />
          <SelectField name="stage" label="Stage" options={options(STAGES)} defaultValue={text(values.stage) || STAGES[0][0]} />
          <SelectField name="package" label="Package" options={packages} defaultValue={text(values.package) || NONE} />
          <TextField name="value_usd" label="Deal value" prefix="$" inputMode="numeric" defaultValue={text(values.value_usd ?? 0)} description="Left at 0, it takes the package price." />
          <TextField name="lost_reason" label="Why it was lost" optional defaultValue={text(values.lost_reason)} maxLength={300} description="Only for lost deals: price, timing, no reply." className="md:col-span-2" />
        </div>
      </Section>

      <Section title="People" description="Their sales start with these people on them, paid by their rules. Add people under Team and partners.">
        <div className="grid gap-5 md:grid-cols-2">
          <SelectField
            name="brought_by"
            label="Brought by"
            options={peopleOptions(people, ["partner", "platform"], values.brought_by, "Nobody, you found them")}
            defaultValue={values.brought_by ? String(values.brought_by) : NONE}
            description="A partner earns commission on their sales. A platform takes its fee."
          />
          <SelectField
            name="assigned_to"
            label="Salesperson"
            options={peopleOptions(people, ["salesperson"], values.assigned_to, "You")}
            defaultValue={values.assigned_to ? String(values.assigned_to) : NONE}
            description="Who works this lead and closes the sale."
          />
        </div>
      </Section>

      <Section title="Next step">
        <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <TextField name="next_step" label="What to do next" optional defaultValue={text(values.next_step)} placeholder="Send portfolio link" maxLength={300} />
          <DateField name="next_step_on" label="By when" optional defaultValue={text(values.next_step_on)} />
          {!lead && <TextareaField name="note" label="First note" optional rows={3} maxLength={5000} description="How you found them, what they need." className="md:col-span-2" />}
        </div>
      </Section>

      <div className="flex flex-col gap-4">
        <SubmitButton size="lg" pendingLabel="Saving" className="self-start">
          {lead ? "Save changes" : "Add lead"}
        </SubmitButton>
        <FormMessage />
      </div>
    </ZodForm>
  );
}
