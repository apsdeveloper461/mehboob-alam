"use client";

import { ExternalLinkIcon, InboxIcon, LinkIcon, MailIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  addProjectLinkAction,
  copyPortalLinkAction,
  deleteProjectLinkAction,
  dropLeadKeyAction,
  emailPortalLinkAction,
  makeLeadKeyAction,
  setPortalAccessAction,
  signOutPortalAction,
} from "@/app/admin/portal-actions";
import { ActionButton, ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { SubmitButton, TextField, ZodForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { formatWhen } from "@/lib/crm/schema";
import { projectLinkSchema } from "@/lib/schemas/portal";

type Kind = "person" | "lead";

/**
 * Portal access on a person's or client's page: the switch, a sign-in link by
 * email or to copy, and how many devices they're signed in on.
 */
export function PortalAccess({
  kind,
  id,
  email,
  on,
  devices,
  lastSignIn,
  canEmail,
}: {
  kind: Kind;
  id: number;
  email: string;
  on: boolean;
  devices: number;
  lastSignIn: string | null;
  canEmail: boolean;
}) {
  const [pending, start] = useTransition();
  const [copying, startCopy] = useTransition();
  const [link, setLink] = useState("");
  const switchId = `portal-${kind}-${id}`;

  const toggle = (next: boolean) =>
    start(async () => {
      const result = await setPortalAccessAction(kind, id, next);
      if (result.ok === false) toast.error(result.message);
      else toast.success(result.message);
    });

  const copy = () =>
    startCopy(async () => {
      const result = await copyPortalLinkAction(kind, id);
      if (result.ok) setLink(result.url);
      else toast.error(result.message);
    });

  return (
    <div className="flex flex-col gap-4">
      <Field orientation="horizontal">
        <Switch id={switchId} checked={on} onCheckedChange={toggle} disabled={pending || !email} />
        <FieldContent>
          <FieldLabel htmlFor={switchId}>Can sign in to the portal {pending && <Spinner className="size-3.5" />}</FieldLabel>
          <FieldDescription>
            {!email
              ? "Add their email address first."
              : kind === "person"
                ? `With ${email}, by a link sent to that address. They see only their own leads, work and money.`
                : `With ${email}, by a link sent to that address. They see their project, payments and links, never your notes.`}
          </FieldDescription>
        </FieldContent>
      </Field>

      {on && email && (
        <>
          <div className="flex flex-wrap gap-2">
            <ActionButton variant="outline" size="sm" action={() => emailPortalLinkAction(kind, id)} disabled={!canEmail} title={canEmail ? undefined : "Set up email sending first"}>
              <MailIcon data-icon="inline-start" />
              Email a sign-in link
            </ActionButton>
            <Button variant="outline" size="sm" onClick={copy} disabled={copying}>
              {copying ? <Spinner data-icon="inline-start" /> : <LinkIcon data-icon="inline-start" />}
              Copy a sign-in link
            </Button>
            {devices > 0 && (
              <ActionButton variant="ghost" size="sm" action={() => signOutPortalAction(kind, id)}>
                Sign them out everywhere
              </ActionButton>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {devices > 0 ? `Signed in on ${devices} device${devices === 1 ? "" : "s"}.` : "Not signed in now."} {lastSignIn ? `Last sign-in ${formatWhen(lastSignIn)}.` : "Never signed in yet."}
          </p>
        </>
      )}

      <Dialog open={Boolean(link)} onOpenChange={(open) => !open && setLink("")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sign-in link for {email}</DialogTitle>
            <DialogDescription>Send it yourself, on WhatsApp or anywhere. It works once, in the next 24 hours, and is shown only now.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={link} aria-label="Sign-in link" onFocus={(e) => e.currentTarget.select()} />
            <CopyButton text={link} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export type AdminProjectLink = { id: number; label: string; url: string; byDeveloper: string | null };

/** Links a client sees on their project. */
export function ProjectLinks({ leadId, links }: { leadId: number; links: AdminProjectLink[] }) {
  const [round, setRound] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      {links.length > 0 && (
        <ItemGroup>
          {links.map((link) => (
            <Item key={link.id} size="sm" variant="outline">
              <ItemContent>
                <ItemTitle>
                  <a href={link.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    {link.label}
                  </a>
                  <ExternalLinkIcon aria-hidden className="size-3.5 text-muted-foreground" />
                </ItemTitle>
                <ItemDescription className="truncate">
                  {link.url.replace(/^https?:\/\/(www\.)?/, "")}
                  {link.byDeveloper ? `, added by ${link.byDeveloper}` : ""}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <ActionButton variant="ghost" size="icon" aria-label={`Remove ${link.label}`} action={() => deleteProjectLinkAction(link.id)}>
                  <Trash2Icon />
                </ActionButton>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
      <ZodForm key={round} schema={projectLinkSchema} action={addProjectLinkAction.bind(null, leadId)} onSuccess={() => setRound((r) => r + 1)} className="gap-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <TextField name="label" label="What it is" placeholder="Live site" maxLength={120} />
          <TextField name="url" label="Link" type="url" placeholder="https://" maxLength={1000} />
        </div>
        <SubmitButton size="sm" variant="outline" className="self-start">
          Add link
        </SubmitButton>
      </ZodForm>
    </div>
  );
}

/**
 * A partner's private lead address: their CRM, Zapier or Make posts leads to
 * it. The address is shown once, when it's made.
 */
export function LeadAddress({ personId, name, madeAt }: { personId: number; name: string; madeAt: string | null }) {
  const [url, setUrl] = useState("");
  const [pending, start] = useTransition();
  const make = () =>
    new Promise<{ ok: boolean; message: string }>((resolve) =>
      start(async () => {
        const result = await makeLeadKeyAction(personId);
        if (result.ok) {
          setUrl(result.url);
          resolve({ ok: true, message: "New lead address made." });
        } else {
          toast.error(result.message);
          resolve({ ok: false, message: result.message });
        }
      }),
    );
  const example = `curl -X POST "${url || "<the address>"}" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Jane Smith","company":"Smith Dental","email":"jane@smithdental.com","phone":"+44 7700 900123","website":"smithdental.com","note":"Wants online booking"}'`;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {madeAt
          ? `On since ${formatWhen(madeAt)}. Leads sent to it come in as brought by ${name}. Leads you already have are not added again.`
          : `Give ${name} an address their own CRM, Zapier or Make can send leads to. Each lead comes in as brought by them.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {madeAt ? (
          <>
            <ConfirmDialog
              trigger={
                <Button variant="outline" size="sm" disabled={pending}>
                  {pending ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
                  Make a new address
                </Button>
              }
              title="Make a new lead address?"
              description={`The address ${name} has now stops working at once. Send them the new one.`}
              confirmLabel="Make a new one"
              onConfirm={make}
            />
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm">
                  Turn off
                </Button>
              }
              title="Turn off the lead address?"
              description="Leads sent to it will be turned away. You can make a new address any time."
              confirmLabel="Turn off"
              onConfirm={() => dropLeadKeyAction(personId)}
            />
          </>
        ) : (
          <Button variant="outline" size="sm" onClick={() => void make()} disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : <InboxIcon data-icon="inline-start" />}
            Make a lead address
          </Button>
        )}
      </div>

      <Dialog open={Boolean(url)} onOpenChange={(open) => !open && setUrl("")}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Lead address for {name}</DialogTitle>
            <DialogDescription>Shown only now. Copy it and send it to {name}. Anyone with it can send you leads, so they should keep it private.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={url} aria-label="Lead address" onFocus={(e) => e.currentTarget.select()} />
            <CopyButton text={url} />
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <p>
              Their tool sends one lead at a time with POST, as JSON or a form. It needs a name and an email, phone or website. Other fields it can send: company, country, note. The reply says whether
              the lead was added or was already known.
            </p>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{example}</pre>
            <CopyButton text={example} label="Copy the example" />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
