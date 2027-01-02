"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLinkIcon, FileDownIcon, FileImageIcon, SaveIcon } from "lucide-react";
import { deletePayoutAction, emailPayoutAction, savePayoutNotesAction } from "@/app/admin/people-actions";
import { FormatEditor } from "@/components/admin/documents/format-editor";
import { SendDocument } from "@/components/admin/documents/send-document";
import { ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { DocumentSheet } from "@/components/documents/sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { money } from "@/lib/crm/money";
import { formatWhen } from "@/lib/crm/schema";
import { fillDoc } from "@/lib/documents/fill";
import { payoutValues, TEMPLATES } from "@/lib/documents/kinds";
import type { DocDetails, DocLook } from "@/lib/documents/look";
import { payoutModel, type Payee, type PayoutDoc } from "@/lib/documents/model";

export type EditorPayout = PayoutDoc & { sent_at: string | null; viewed_at: string | null; proof_path: string | null };

/** One payout's receipt beside the words under it: change them, email it, or open their page. */
export function PayoutEditor({
  id,
  personId,
  payout,
  payee,
  myName,
  notes,
  look,
  details,
  url,
  mail,
  canSend,
}: {
  id: number;
  personId: number;
  payout: EditorPayout;
  payee: Payee;
  myName: string;
  /** Its words as saved, or your template while it follows it. Placeholders fill in on the page. */
  notes: string;
  look: DocLook;
  details: DocDetails;
  url: string;
  /** The email that sends it, filled in from your template. */
  mail: { subject: string; body: string };
  /** Why it can't be emailed ("mail-off" when email isn't set up), or null when it can. */
  canSend: string | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(notes);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const changed = draft !== notes;
  const name = payout.receipt_no ?? "this payout";

  const model = useMemo(() => payoutModel(payout, payee, { note: fillDoc(draft, payoutValues(payout, payee, { myName, link: url })) }), [payout, payee, draft, myName, url]);

  const save = () =>
    start(async () => {
      const result = await savePayoutNotesAction(id, { notes: draft });
      setError(result.errors?.notes ?? "");
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  const blocked = changed ? "Save your changes first, so they get what the preview shows." : canSend;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={save} disabled={pending || !changed}>
          {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
          {changed ? "Save changes" : "Saved"}
        </Button>
        {canSend !== "mail-off" && (
          <SendDocument
            noun="receipt"
            description="Their receipt, in your email look, with the receipt PDF attached, and your proof of payment if you added one. Change the words for this payout if you like."
            mail={mail}
            mailOff={false}
            blocked={blocked}
            draft={!payout.sent_at}
            send={(m) => emailPayoutAction(id, m)}
            // Only used with email off, which this never is: their link works as soon as it's recorded.
            markSent={async () => ({ ok: true, message: "" })}
          />
        )}
        <Button variant="outline" asChild>
          <a href={`/admin/crm/payouts/${id}/pdf`} target="_blank" rel="noopener">
            <FileDownIcon data-icon="inline-start" />
            PDF
          </a>
        </Button>
        <Button variant="outline" asChild>
          <a href={url} target="_blank" rel="noopener">
            <ExternalLinkIcon data-icon="inline-start" />
            Their page
          </a>
        </Button>
        <CopyButton text={url} label="Copy their link" variant="outline" />
        {payout.proof_path && (
          <Button variant="outline" asChild>
            <a href={`/admin/crm/payouts/${id}/proof`} target="_blank" rel="noopener">
              <FileImageIcon data-icon="inline-start" />
              The proof
            </a>
          </Button>
        )}
        <ConfirmDialog
          trigger={
            <Button type="button" variant="ghost" className="text-destructive">
              Remove it
            </Button>
          }
          title={`Remove ${name}?`}
          description={`Only if it was recorded by mistake. What you owe ${payee.name} goes back up by ${money(payout.amount_cents)}, their receipt link stops working${payout.receipt_no ? `, and ${payout.receipt_no} isn't used again` : ""}. This can't be undone.`}
          confirmLabel="Remove the payout"
          destructive
          onConfirm={async () => {
            const result = await deletePayoutAction(id);
            if (result.ok) router.push(`/admin/crm/people/${personId}`);
            return result;
          }}
        />
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card className="2xl:self-start">
          <CardContent>
            <FieldGroup className="gap-5">
              <p className="text-muted-foreground">
                {payout.sent_at
                  ? `Emailed ${formatWhen(payout.sent_at)}${payout.viewed_at ? `, opened ${formatWhen(payout.viewed_at)}` : ", not opened yet"}. If you change the words, send it again so they have the new PDF.`
                  : canSend === "mail-off"
                    ? "Email isn't set up yet. Copy their link and send it yourself; the page has the PDF."
                    : `Not emailed yet.${payout.viewed_at ? ` They opened it ${formatWhen(payout.viewed_at)}.` : ""}`}{" "}
                {payout.proof_path ? "The proof you attached opens only for you and them." : "No proof was attached."}
              </p>
              <Field data-invalid={!!error || undefined}>
                <FieldLabel htmlFor="p-notes">Words under the amount</FieldLabel>
                <FormatEditor id="p-notes" value={draft} onChange={setDraft} fields={TEMPLATES.payout_note.fields} rows={6} invalid={!!error} />
                <FieldDescription>New receipts start from your payout receipt template. The amount, their balance and what it pays for are kept as they were when you paid.</FieldDescription>
                {error && <FieldError>{error}</FieldError>}
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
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
