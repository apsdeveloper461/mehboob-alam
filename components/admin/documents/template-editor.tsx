"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcwIcon, SaveIcon } from "lucide-react";
import { resetTemplateAction, saveTemplateAction } from "@/app/admin/document-actions";
import { WrittenPreview } from "@/components/admin/email-studio";
import { FormatEditor } from "@/components/admin/documents/format-editor";
import { ConfirmDialog } from "@/components/blocks/actions";
import { DocumentSheet } from "@/components/documents/sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { todayHere } from "@/lib/crm/schema";
import { fillDoc } from "@/lib/documents/fill";
import {
  SAMPLE_CLIENT,
  SAMPLE_METHODS,
  SAMPLE_PAYEE,
  SAMPLE_TITLE,
  sampleContract,
  sampleContractValues,
  sampleInvoice,
  sampleInvoiceValues,
  samplePayout,
  samplePayoutValues,
  sampleProposal,
  sampleValues,
  TEMPLATES,
  type Template,
  type TemplateKey,
} from "@/lib/documents/kinds";
import type { DocDetails, DocLook } from "@/lib/documents/look";
import { contractModel, invoiceModel, payoutModel, proposalModel, type PayMethod } from "@/lib/documents/model";
import type { Look } from "@/lib/email-look";

/** One template: the words on the left, the result in your design on the right. */
export function TemplateCard({
  templateKey,
  saved,
  all,
  look,
  emailLook,
  details,
  custom,
  methods = [],
}: {
  templateKey: TemplateKey;
  saved: Template;
  all: Record<TemplateKey, Template>;
  look: DocLook;
  emailLook: Look;
  details: DocDetails;
  /** Whether it was changed from the starting text. */
  custom: boolean;
  /** Your payment methods' words, for the invoice previews. */
  methods?: PayMethod[];
}) {
  const kind = TEMPLATES[templateKey];
  const router = useRouter();
  const [draft, setDraft] = useState<Template>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const changed = draft.body !== saved.body || draft.subject !== saved.subject;
  // A receipt is an invoice once it's paid: its previews show a paid sample.
  const receipt = templateKey.startsWith("receipt_");
  const noun = receipt ? "receipt" : kind.doc === "payout" ? "payout receipt" : kind.doc;
  const values = useMemo(
    () =>
      kind.doc === "contract"
        ? sampleContractValues(details.name)
        : kind.doc === "invoice"
          ? sampleInvoiceValues(details.name, receipt)
          : kind.doc === "payout"
            ? samplePayoutValues(details.name)
            : sampleValues(details.name),
    [kind.doc, details.name, receipt],
  );

  const model = useMemo(() => {
    if (kind.email) return null;
    const words = (key: TemplateKey) => fillDoc(key === templateKey ? draft.body : all[key].body, values);
    if (kind.doc === "contract") return contractModel(sampleContract(words("contract_body")), SAMPLE_CLIENT, details.name, todayHere());
    if (kind.doc === "payout") return payoutModel(samplePayout(), SAMPLE_PAYEE, { note: words("payout_note") });
    if (kind.doc === "invoice")
      return invoiceModel(sampleInvoice(receipt), SAMPLE_CLIENT, {
        title: SAMPLE_TITLE,
        methods: methods.length ? methods : SAMPLE_METHODS,
        notes: words("invoice_notes"),
        receiptNote: words("receipt_note"),
        today: todayHere(),
      });
    return proposalModel(sampleProposal(words("proposal_intro"), words("proposal_terms")), SAMPLE_CLIENT, todayHere());
  }, [kind.email, kind.doc, templateKey, draft.body, all, values, details.name, receipt, methods]);

  const save = () =>
    start(async () => {
      const result = await saveTemplateAction({ key: templateKey, ...draft });
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  const id = `template-${templateKey}`;
  return (
    <Card id={templateKey} className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="text-lg">{kind.label}</CardTitle>
        <CardDescription>{kind.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {kind.email && (
            <Field data-invalid={!!errors.subject || undefined}>
              <FieldLabel htmlFor={`${id}-subject`}>Subject</FieldLabel>
              <Input id={`${id}-subject`} value={draft.subject} maxLength={300} onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))} aria-invalid={!!errors.subject || undefined} />
              {errors.subject && <FieldError>{errors.subject}</FieldError>}
            </Field>
          )}
          <Field data-invalid={!!errors.body || undefined}>
            <FieldLabel htmlFor={id}>{kind.email ? "Email" : "Words"}</FieldLabel>
            <FormatEditor
              id={id}
              value={draft.body}
              onChange={(body) => setDraft((d) => ({ ...d, body }))}
              fields={kind.fields}
              rows={kind.email ? 10 : 9}
              invalid={!!errors.body}
              describedBy={`${id}-help`}
            />
            <FieldDescription id={`${id}-help`}>
              {kind.help ??
                (kind.email
                  ? `It goes out in your email look, with the ${noun}'s PDF attached.${kind.automatic ? " It's sent on its own, so it can't be changed each time." : " You can change it before each send."}`
                  : `Each new ${noun} starts with these words. You can change them on each ${noun} before sending.`)}
            </FieldDescription>
            {errors.body && <FieldError>{errors.body}</FieldError>}
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={save} disabled={pending || !changed}>
              {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
              {changed ? "Save template" : "Saved"}
            </Button>
            {custom && (
              <ConfirmDialog
                trigger={
                  <Button type="button" variant="ghost">
                    <RotateCcwIcon data-icon="inline-start" />
                    Start again
                  </Button>
                }
                title={`Go back to the starting text for "${kind.label}"?`}
                description="Your saved words for this template are replaced by the starting text. Documents already made keep their words."
                confirmLabel="Use the starting text"
                onConfirm={async () => {
                  const result = await resetTemplateAction(templateKey);
                  if (result.ok) {
                    setDraft(kind.start);
                    router.refresh();
                  }
                  return result;
                }}
              />
            )}
            {changed && <span className="text-sm text-muted-foreground">Not saved yet.</span>}
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-sm text-muted-foreground">Preview with made-up {kind.doc === "payout" ? "details" : "client details"}</p>
          {model ? (
            <div className="max-h-[640px] overflow-auto rounded-lg border bg-muted/40 p-3">
              <DocumentSheet model={model} look={look} details={details} showBreaks />
            </div>
          ) : (
            <WrittenPreview subject={fillDoc(draft.subject, values)} body={fillDoc(draft.body, values)} look={emailLook} values={{}} className="h-[560px]" />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
