"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLinkIcon, FileDownIcon, FileImageIcon, ReceiptTextIcon, SaveIcon } from "lucide-react";
import { cancelInvoiceAction, emailInvoiceAction, makeInvoiceAction, markInvoiceSentAction, saveInvoiceAction } from "@/app/admin/invoice-actions";
import { FormatEditor } from "@/components/admin/documents/format-editor";
import { MarkPaid } from "@/components/admin/documents/mark-paid";
import { SendDocument } from "@/components/admin/documents/send-document";
import { ActionButton, ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { DocumentSheet } from "@/components/documents/sheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { formatDay, formatWhen } from "@/lib/crm/schema";
import { fillDoc } from "@/lib/documents/fill";
import { invoiceValues, TEMPLATES } from "@/lib/documents/kinds";
import type { DocDetails, DocLook } from "@/lib/documents/look";
import { invoiceModel, usd, type Client, type InvoiceDoc, type PayMethod } from "@/lib/documents/model";

export type EditorInvoice = InvoiceDoc & {
  sent_at: string | null;
  viewed_at: string | null;
  client_says_paid_at: string | null;
  proof_path: string | null;
};

type Draft = { label: string; due_on: string; notes: string };

/** Edit an invoice with the finished document beside it, send it, and mark it paid once the money arrives. */
export function InvoiceEditor({
  id,
  invoice,
  client,
  myName,
  title,
  methods,
  notes,
  receiptNote,
  look,
  details,
  today,
  url,
  mail,
  canSend,
  tick = true,
}: {
  id: number;
  invoice: EditorInvoice;
  client: Client;
  myName: string;
  /** The project it's for. */
  title: string;
  methods: PayMethod[];
  /** Its notes as saved, or your template while it follows it. Placeholders fill in on the page. */
  notes: string;
  /** Your receipt note template. */
  receiptNote: string;
  look: DocLook;
  details: DocDetails;
  today: string;
  url: string;
  /** The email that sends it (the receipt email once paid), filled in from your template. */
  mail: { subject: string; body: string };
  /** Why it can't be emailed ("mail-off" when email isn't set up), or null when it can. */
  canSend: string | null;
  /** Whether "Email them the receipt" starts ticked (Automatic steps). */
  tick?: boolean;
}) {
  const router = useRouter();
  const saved = useMemo<Draft>(() => ({ label: invoice.label, due_on: invoice.due_on ?? "", notes }), [invoice.label, invoice.due_on, notes]);
  const [draft, setDraft] = useState<Draft>(saved);
  // When the saved copy changes (after a save, "Mark as sent" or a refresh), follow it
  // unless you have unsaved edits of your own.
  const [base, setBase] = useState(saved);
  if (base !== saved) {
    setBase(saved);
    if (JSON.stringify(draft) === JSON.stringify(base)) setDraft(saved);
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const editable = invoice.status === "planned" || invoice.status === "invoiced";
  const changed = editable && JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const name = invoice.invoice_no ?? "this payment";

  const model = useMemo(() => {
    const shown: InvoiceDoc = editable ? { ...invoice, label: draft.label || "Payment", due_on: draft.due_on || null } : invoice;
    const values = invoiceValues(shown, client, { myName, title, link: url });
    return invoiceModel(shown, client, { title, methods, notes: fillDoc(editable ? draft.notes : notes, values), receiptNote: fillDoc(receiptNote, values), today });
  }, [editable, invoice, draft, client, myName, title, url, methods, notes, receiptNote, today]);

  const save = () =>
    start(async () => {
      const result = await saveInvoiceAction(id, draft);
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  const blocked = changed ? "Save your changes first, so they get what the preview shows." : canSend === "mail-off" ? null : canSend;
  const receiptBlocked = canSend === "mail-off" ? "Email isn't set up yet, so no receipt can be emailed." : canSend;
  const error = (key: keyof Draft) => errors[key] && <FieldError>{errors[key]}</FieldError>;
  const open = invoice.status !== "planned" && invoice.invoice_no;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <Button type="button" onClick={save} disabled={pending || !changed}>
            {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {changed ? "Save changes" : "Saved"}
          </Button>
        )}
        {invoice.status === "planned" && (
          <ActionButton action={() => makeInvoiceAction(id)} disabled={changed} title={changed ? "Save your changes first." : undefined}>
            <ReceiptTextIcon data-icon="inline-start" />
            Make it an invoice
          </ActionButton>
        )}
        {invoice.status === "invoiced" && (
          <SendDocument
            noun="invoice"
            description="It goes out in your email look, with the PDF attached and a button to their invoice page, which shows how to pay. Change the words for this client if you like."
            mail={mail}
            mailOff={canSend === "mail-off"}
            blocked={blocked}
            draft={!invoice.sent_at}
            send={(m) => emailInvoiceAction(id, m)}
            markSent={() => markInvoiceSentAction(id)}
          />
        )}
        {invoice.status === "paid" && (
          <SendDocument
            noun="receipt"
            description="Their receipt, in your email look, with the receipt PDF attached."
            mail={mail}
            mailOff={canSend === "mail-off"}
            blocked={canSend === "mail-off" ? null : canSend}
            draft={false}
            send={(m) => emailInvoiceAction(id, m)}
            markSent={async () => ({ ok: true, message: "" })}
          />
        )}
        {invoice.status === "invoiced" && <MarkPaid id={id} what={name} amount={invoice.amount_usd} receipt={receiptBlocked} tick={tick} variant="outline" />}
        <Button variant="outline" asChild>
          <a href={`/admin/crm/invoices/${id}/pdf`} target="_blank" rel="noopener">
            <FileDownIcon data-icon="inline-start" />
            PDF
          </a>
        </Button>
        {open && (
          <>
            <Button variant="outline" asChild>
              <a href={url} target="_blank" rel="noopener">
                <ExternalLinkIcon data-icon="inline-start" />
                Their page
              </a>
            </Button>
            <CopyButton text={url} label="Copy their link" variant="outline" />
          </>
        )}
        {invoice.proof_path && (
          <Button variant="outline" asChild>
            <a href={`/admin/crm/invoices/${id}/proof`} target="_blank" rel="noopener">
              <FileImageIcon data-icon="inline-start" />
              The proof
            </a>
          </Button>
        )}
        {editable && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive">
                Cancel it
              </Button>
            }
            title={`Cancel ${name}?`}
            description={`Nothing is owed on it any more: it leaves the totals, gets no reminders, and ${open ? "their page says it was cancelled" : "it's never sent"}. ${open ? "It keeps its number. " : ""}This can't be undone; add a new payment on the lead's page if you need one.`}
            confirmLabel="Cancel the invoice"
            onConfirm={() => cancelInvoiceAction(id)}
          />
        )}
      </div>

      {invoice.client_says_paid_at && invoice.status === "invoiced" && (
        <Alert>
          <AlertTitle>They say they&apos;ve paid</AlertTitle>
          <AlertDescription>
            They pressed &ldquo;I&apos;ve paid&rdquo; {formatWhen(invoice.client_says_paid_at)}. Check {usd(invoice.amount_usd)} arrived, then mark it paid so they get their receipt.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {editable ? (
          <Card className="2xl:self-start">
            <CardContent>
              <FieldGroup className="gap-5">
                <p className="text-muted-foreground">
                  {invoice.status === "planned"
                    ? "A planned part of the price. Make it an invoice when it's time to ask for it: it gets its number and is due in your days to pay."
                    : invoice.sent_at
                      ? `Sent ${formatWhen(invoice.sent_at)}${invoice.viewed_at ? `, opened ${formatWhen(invoice.viewed_at)}` : ", not opened yet"}. If you change it, send it again so they have the new PDF.`
                      : "Not sent yet. Check it, then send it."}
                </p>
                <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <Field data-invalid={!!errors.label || undefined}>
                    <FieldLabel htmlFor="i-label">What it&apos;s for</FieldLabel>
                    <Input id="i-label" value={draft.label} maxLength={200} onChange={(e) => set("label", e.target.value)} aria-invalid={!!errors.label || undefined} />
                    {error("label")}
                  </Field>
                  <Field data-invalid={!!errors.due_on || undefined}>
                    <FieldLabel htmlFor="i-due">Due</FieldLabel>
                    <Input id="i-due" type="date" value={draft.due_on} onChange={(e) => set("due_on", e.target.value)} aria-invalid={!!errors.due_on || undefined} />
                    {error("due_on")}
                  </Field>
                </div>
                <Field data-invalid={!!errors.notes || undefined}>
                  <FieldLabel htmlFor="i-notes">Notes under the amount</FieldLabel>
                  <FormatEditor id="i-notes" value={draft.notes} onChange={(v) => set("notes", v)} fields={TEMPLATES.invoice_notes.fields} rows={8} invalid={!!errors.notes} />
                  <FieldDescription>New invoices start from your invoice notes template. How to pay comes from your payment methods, in Money settings.</FieldDescription>
                  {error("notes")}
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        ) : (
          <Card className="2xl:self-start">
            <CardContent className="flex flex-col gap-2">
              {invoice.status === "paid" ? (
                <>
                  <p className="font-semibold">Paid{invoice.paid_on ? ` on ${formatDay(invoice.paid_on)}` : ""}.</p>
                  <p className="text-muted-foreground">
                    Their invoice page and PDF are their receipt now, with your receipt note. {invoice.proof_path ? "The proof you attached opens only for you." : "No proof was attached."}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">Cancelled: nothing is owed on it.</p>
                  <p className="text-muted-foreground">It gets no reminders and leaves the totals. Add a new payment on the lead&apos;s page if you need one.</p>
                </>
              )}
            </CardContent>
          </Card>
        )}
        <div className="flex min-w-0 flex-col gap-2 2xl:sticky 2xl:top-20 2xl:self-start">
          <p className="text-sm text-muted-foreground">{changed ? "Preview of your changes. They're not saved yet." : "What they see, on the page and in the PDF."}</p>
          <div className="max-h-[85vh] overflow-auto rounded-lg border bg-muted/40 p-3 sm:p-5">
            <DocumentSheet model={model} look={look} details={details} />
          </div>
        </div>
      </div>
    </div>
  );
}
