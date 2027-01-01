"use client";

import { CheckIcon, LogOutIcon, MailCheckIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useState } from "react";
import { deliverJobAction, jobStatusAction, nextStepAction, partnerLeadAction, redeemLinkAction, requestLinkAction, salesNoteAction, signOutAction, stageMoveAction } from "@/app/portal/actions";
import { ActionButton } from "@/components/blocks/actions";
import { DateField, SelectField, SubmitButton, TextareaField, TextField, ZodForm } from "@/components/form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { initialFormState } from "@/lib/forms";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { STAGES } from "@/lib/crm/schema";
import { deliverSchema, nextStepSchema, partnerLeadSchema, portalEmailSchema, salesNoteSchema, stageMoveSchema } from "@/lib/schemas/portal";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- Sign in */

export function LoginForm({ minutes }: { minutes: number }) {
  const [sentTo, setSentTo] = useState("");
  if (sentTo) {
    return (
      <Alert>
        <MailCheckIcon />
        <AlertTitle>Check your email</AlertTitle>
        <AlertDescription>
          <p>
            If {sentTo} has a dashboard here, a sign-in link is on its way. It works once, in the next {minutes} minutes.
          </p>
          <Button variant="link" className="h-auto p-0" onClick={() => setSentTo("")}>
            Use another email
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <ZodForm
      schema={portalEmailSchema}
      action={requestLinkAction}
      feedback="inline"
      onSuccess={() => setSentTo((document.querySelector<HTMLInputElement>('form input[name="email"]')?.value ?? "").trim() || "that address")}
      className="gap-4"
    >
      <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" required />
      <SubmitButton pendingLabel="Sending">Email me a link</SubmitButton>
    </ZodForm>
  );
}

/** The button on the page a sign-in link opens. Signing in only on a click keeps mail scanners that open links from using it up. */
export function SignInButton({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(redeemLinkAction.bind(null, token), initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.ok === false && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Spinner data-icon="inline-start" />}
        Sign in as {email}
      </Button>
    </form>
  );
}

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <Button type="submit" variant="ghost" size="sm">
        <LogOutIcon data-icon="inline-start" />
        Sign out
      </Button>
    </form>
  );
}

/* -------------------------------------------------------------------- Nav */

export function PortalNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  if (items.length < 2) return null;
  return (
    <nav aria-label="Dashboards" className="-mb-px flex gap-1 overflow-x-auto">
      {items.map((item) => {
        const current = path === item.href || path.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium",
              current ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/* --------------------------------------------------------------- Partners */

export function PartnerLeadForm() {
  const [round, setRound] = useState(0);
  return (
    <ZodForm key={round} schema={partnerLeadSchema} action={partnerLeadAction} onSuccess={() => setRound((r) => r + 1)} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Their name" autoComplete="off" required />
        <TextField name="business" label="Business" optional autoComplete="off" />
        <TextField name="email" label="Email" type="email" optional autoComplete="off" />
        <TextField name="phone" label="Phone" type="tel" optional autoComplete="off" />
        <TextField name="link" label="Website" optional placeholder="example.com" autoComplete="off" />
        <TextField name="country" label="Country" optional autoComplete="off" />
      </div>
      <TextareaField
        name="note"
        label="What they need"
        optional
        maxLength={1000}
        rows={3}
        description="Anything that helps the first call: what they asked for, their budget, the best time to reach them."
      />
      <SubmitButton className="self-start" pendingLabel="Sending">
        Send lead
      </SubmitButton>
    </ZodForm>
  );
}

/* ------------------------------------------------------------ Salespeople */

export function SalesNoteForm({ leadId }: { leadId: number }) {
  const [round, setRound] = useState(0);
  return (
    <ZodForm key={round} schema={salesNoteSchema} action={salesNoteAction.bind(null, leadId)} onSuccess={() => setRound((r) => r + 1)} className="gap-3">
      <SelectField
        name="kind"
        label="What happened"
        defaultValue="call"
        options={[
          { value: "call", label: "A call" },
          { value: "message", label: "A message" },
          { value: "email", label: "An email" },
          { value: "note", label: "A note" },
        ]}
      />
      <TextareaField name="body" label="What was said" maxLength={2000} rows={3} />
      <SubmitButton size="sm" className="self-start">
        Save
      </SubmitButton>
    </ZodForm>
  );
}

export function NextStepForm({ leadId, step, on }: { leadId: number; step: string; on: string }) {
  return (
    <ZodForm schema={nextStepSchema} action={nextStepAction.bind(null, leadId)} className="gap-3">
      <TextField name="next_step" label="Next step" defaultValue={step} maxLength={300} placeholder="Call back about the price" />
      <DateField name="next_step_on" label="When" optional defaultValue={on} />
      <SubmitButton size="sm" variant="outline" className="self-start">
        Save next step
      </SubmitButton>
    </ZodForm>
  );
}

export function StageForm({ leadId, stage, lostReason }: { leadId: number; stage: string; lostReason: string }) {
  return (
    <ZodForm schema={stageMoveSchema} action={stageMoveAction.bind(null, leadId)} className="gap-3">
      <SelectField name="stage" label="Stage" defaultValue={stage} options={STAGES.map(([value, label, description]) => ({ value, label, description }))} />
      <TextField name="lost_reason" label="If lost, why" optional defaultValue={lostReason} maxLength={300} />
      <SubmitButton size="sm" variant="outline" className="self-start">
        Save stage
      </SubmitButton>
    </ZodForm>
  );
}

/* ------------------------------------------------------------- Developers */

export function JobActions({ shareId, status, title }: { shareId: number; status: "todo" | "in_progress" | "delivered"; title: string }) {
  const [open, setOpen] = useState(false);
  if (status === "todo") {
    return (
      <ActionButton size="sm" action={() => jobStatusAction(shareId, "in_progress")}>
        <PlayIcon data-icon="inline-start" />
        Start
      </ActionButton>
    );
  }
  if (status === "delivered") {
    return (
      <ActionButton size="sm" variant="ghost" action={() => jobStatusAction(shareId, "in_progress")}>
        <RotateCcwIcon data-icon="inline-start" />
        Reopen
      </ActionButton>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <CheckIcon data-icon="inline-start" />
          Mark delivered
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Deliver {title}</DialogTitle>
          <DialogDescription>Add a link to what you delivered, if there is one: a preview, a folder, a design file. The client sees it in their portal.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={deliverSchema} action={deliverJobAction.bind(null, shareId)} onSuccess={() => setOpen(false)} className="gap-4">
          <TextField name="label" label="What it is" optional placeholder="Preview of the site" maxLength={120} />
          <TextField name="url" label="Link" type="url" optional placeholder="https://" maxLength={1000} />
          <SubmitButton className="self-start">Mark delivered</SubmitButton>
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}
