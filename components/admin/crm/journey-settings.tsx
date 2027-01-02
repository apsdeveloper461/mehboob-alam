"use client";

import { useState, useTransition } from "react";
import { MailIcon, SendIcon } from "lucide-react";
import type { FormResult } from "@/app/admin/email-actions";
import { saveJourneySettingsAction, sendAttentionNow } from "@/app/admin/journey-actions";
import { FormMessage, SubmitButton, SwitchField, TextField, ZodForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { JourneySettings } from "@/lib/crm/journey-steps";
import { journeySettingsFormSchema } from "@/lib/schemas/crm";

type Switch = [name: Exclude<keyof JourneySettings, "alertTo">, label: string, description: string];

/** Each step in the order the journey reaches it. */
const STEPS: Switch[] = [
  ["contractOnAccept", "Proposal accepted: make the contract draft", "From your contract template, filled in from the proposal. It waits for you to check and send it."],
  ["invoiceOnSign", "Contract signed: email the first invoice", "With its PDF, in your invoice email's words. If email isn't set up, the lead's history says to send it yourself."],
  ["startOnDeposit", "First payment in: tell the team to start", "Each developer with a job not started yet gets an email with their jobs and a link to their portal."],
  ["receiptOnPaid", "Marked paid: email the receipt", 'Starts "Email them the receipt" ticked when you mark an invoice paid. You can still untick it each time.'],
  ["invoiceOnDelivery", "Delivered: email the final invoice", "Marking a project delivered always invoices what's left. This emails those invoices too."],
  ["asksAfterDelivery", "Delivered: plan the thank-you emails", "Drafts asking for a testimonial in 3 days, a referral in 14 and a check-in in 90. Each waits in Approve emails."],
];

/** The switches for the steps that run on their own, and the daily "Needs attention" email. */
export function JourneySettingsForm({ settings, alertFallback }: { settings: JourneySettings; alertFallback: string }) {
  const toggle = ([name, label, description]: Switch) => <SwitchField key={name} name={name} label={label} description={description} defaultChecked={settings[name]} />;
  return (
    <div className="flex flex-col gap-6">
      <ZodForm schema={journeySettingsFormSchema} action={saveJourneySettingsAction} className="gap-6">
        <FieldSet>
          <FieldLegend>Steps along the journey</FieldLegend>
          <FieldGroup className="gap-5">{STEPS.map(toggle)}</FieldGroup>
        </FieldSet>
        <FieldSet>
          <FieldLegend>Needs attention</FieldLegend>
          <FieldGroup className="gap-5">
            {toggle(["dailyAlert", "Email me the list each morning", "After 8:00 Pakistan time, only on days when something is on it."])}
            <TextField
              name="alertTo"
              label="Send it to"
              optional
              type="email"
              icon={MailIcon}
              defaultValue={settings.alertTo}
              placeholder={alertFallback || "you@example.com"}
              description={alertFallback ? `Leave it empty to use ${alertFallback}, the email on your profile.` : "Your profile has no email, so add one here."}
            />
          </FieldGroup>
        </FieldSet>
        <SubmitButton pendingLabel="Saving" className="self-start">
          Save
        </SubmitButton>
        <FormMessage />
      </ZodForm>
      <SendNow />
    </div>
  );
}

/** Sends today's list now, to check the email arrives. */
function SendNow() {
  const [state, setState] = useState<FormResult>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 border-t pt-5">
      <Button type="button" variant="outline" disabled={pending} onClick={() => start(async () => setState(await sendAttentionNow()))}>
        {pending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
        {pending ? "Sending" : "Send the list now"}
      </Button>
      <p role="status" aria-live="polite" className={state.ok === false ? "text-sm font-semibold text-destructive" : "text-sm text-muted-foreground"}>
        {pending ? "" : state.message}
      </p>
    </div>
  );
}
