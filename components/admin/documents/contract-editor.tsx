"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLinkIcon, FileDownIcon, SaveIcon } from "lucide-react";
import { emailContractAction, markContractSentAction, saveContractDocAction, voidContractAction } from "@/app/admin/document-actions";
import { FormatEditor } from "@/components/admin/documents/format-editor";
import { SendDocument } from "@/components/admin/documents/send-document";
import { ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { SelectBox } from "@/components/blocks/select-box";
import { DocumentSheet } from "@/components/documents/sheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatWhen } from "@/lib/crm/schema";
import { TEMPLATES } from "@/lib/documents/kinds";
import type { DocDetails, DocLook } from "@/lib/documents/look";
import { contractModel, PLAN_LABEL, unfilledParts, type Client, type ContractDoc, type PaymentPlan } from "@/lib/documents/model";

type Draft = { title: string; scope: string; price_usd: string; timeline: string; payment_plan: PaymentPlan; body: string };

const toDraft = (c: ContractDoc): Draft => ({ title: c.title, scope: c.scope.join("\n"), price_usd: String(c.price_usd), timeline: c.timeline, payment_plan: c.payment_plan, body: c.body });
const PLANS = (Object.keys(PLAN_LABEL) as PaymentPlan[]).map((value) => ({ value, label: PLAN_LABEL[value] }));

/** Edit a contract with the finished document beside it, then send it to sign. */
export function ContractEditor({
  id,
  contract,
  client,
  look,
  details,
  today,
  url,
  mail,
  canSend,
}: {
  id: number;
  contract: ContractDoc;
  client: Client;
  look: DocLook;
  details: DocDetails;
  today: string;
  url: string;
  /** The email that sends it, filled in from your template. */
  mail: { subject: string; body: string };
  /** Why it can't be emailed ("mail-off" when email isn't set up), or null when it can. */
  canSend: string | null;
}) {
  const router = useRouter();
  const saved = useMemo(() => toDraft(contract), [contract]);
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
  const editable = contract.status === "draft";
  const changed = editable && JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const missing = unfilledParts(draft.body);

  const model = useMemo(() => {
    const shown: ContractDoc = editable
      ? {
          ...contract,
          title: draft.title || "Untitled contract",
          scope: draft.scope
            .split("\n")
            .map((l) => l.replace(/^[-*•]\s*/, "").trim())
            .filter(Boolean),
          price_usd: Number(draft.price_usd.replace(/[^\d]/g, "")) || 0,
          timeline: draft.timeline,
          payment_plan: draft.payment_plan,
          body: draft.body,
        }
      : contract;
    return contractModel(shown, client, details.name, today);
  }, [editable, draft, contract, client, details.name, today]);

  const save = () =>
    start(async () => {
      const result = await saveContractDocAction(id, draft);
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  const blocked = changed ? "Save your changes first, so they sign what the preview shows." : missing.length ? `Fill in ${missing.join(", ")} first.` : canSend === "mail-off" ? null : canSend;
  const fields = TEMPLATES.contract_body.fields;
  const error = (key: keyof Draft) => errors[key] && <FieldError>{errors[key]}</FieldError>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <Button type="button" onClick={save} disabled={pending || !changed}>
            {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {changed ? "Save changes" : "Saved"}
          </Button>
        )}
        {(contract.status === "draft" || contract.status === "sent") && (
          <SendDocument
            noun="contract"
            description="It goes out in your email look, with the PDF attached and a button to the page where they sign. Change the words for this client if you like."
            mail={mail}
            mailOff={canSend === "mail-off"}
            blocked={blocked}
            draft={contract.status === "draft"}
            send={(m) => emailContractAction(id, m)}
            markSent={() => markContractSentAction(id)}
          />
        )}
        <Button variant="outline" asChild>
          <a href={`/admin/crm/contracts/${id}/pdf`} target="_blank" rel="noopener">
            <FileDownIcon data-icon="inline-start" />
            PDF
          </a>
        </Button>
        {(contract.status === "sent" || contract.status === "signed") && (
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
        {(contract.status === "draft" || contract.status === "sent") && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive">
                Void
              </Button>
            }
            title={`Void "${contract.title}"?`}
            description="It can't be signed any more, and their link says so. This can't be undone; start a new contract from the lead's page to send different terms."
            confirmLabel="Void contract"
            onConfirm={() => voidContractAction(id)}
          />
        )}
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {editable ? (
          <Card className="2xl:self-start">
            <CardContent>
              <FieldGroup className="gap-5">
                {missing.length > 0 && (
                  <Alert>
                    <AlertTitle>Fill in the parts in square brackets</AlertTitle>
                    <AlertDescription>{missing.join(", ")} is still in the agreement. Change it here, or once in Document templates so every new contract has it.</AlertDescription>
                  </Alert>
                )}
                <Field data-invalid={!!errors.title || undefined}>
                  <FieldLabel htmlFor="c-title">Title</FieldLabel>
                  <Input id="c-title" value={draft.title} maxLength={200} onChange={(e) => set("title", e.target.value)} aria-invalid={!!errors.title || undefined} />
                  {error("title")}
                </Field>
                <Field data-invalid={!!errors.scope || undefined}>
                  <FieldLabel htmlFor="c-scope">The work</FieldLabel>
                  <Textarea
                    id="c-scope"
                    value={draft.scope}
                    rows={Math.max(4, draft.scope.split("\n").length + 1)}
                    onChange={(e) => set("scope", e.target.value)}
                    aria-invalid={!!errors.scope || undefined}
                  />
                  <FieldDescription>One thing per line, as in the proposal they accepted.</FieldDescription>
                  {error("scope")}
                </Field>
                <div className="grid gap-5 sm:grid-cols-3">
                  <Field data-invalid={!!errors.price_usd || undefined}>
                    <FieldLabel htmlFor="c-price">Price</FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <InputGroupText>$</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput id="c-price" inputMode="numeric" value={draft.price_usd} onChange={(e) => set("price_usd", e.target.value)} aria-invalid={!!errors.price_usd || undefined} />
                    </InputGroup>
                    {error("price_usd")}
                  </Field>
                  <Field data-invalid={!!errors.timeline || undefined}>
                    <FieldLabel htmlFor="c-time">Ready in</FieldLabel>
                    <Input id="c-time" value={draft.timeline} maxLength={200} placeholder="3 weeks" onChange={(e) => set("timeline", e.target.value)} />
                    {error("timeline")}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="c-plan">Payments</FieldLabel>
                    <SelectBox id="c-plan" value={draft.payment_plan} onValueChange={(v) => set("payment_plan", v as PaymentPlan)} options={PLANS} />
                  </Field>
                </div>
                <Field data-invalid={!!errors.body || undefined}>
                  <FieldLabel htmlFor="c-body">The agreement</FieldLabel>
                  <FormatEditor id="c-body" value={draft.body} onChange={(v) => set("body", v)} fields={fields} rows={18} invalid={!!errors.body} />
                  <FieldDescription>New contracts start from your contract template. Once it&apos;s sent, the words are fixed, so they sign exactly what you sent.</FieldDescription>
                  {error("body")}
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        ) : (
          <Card className="2xl:self-start">
            <CardContent className="flex flex-col gap-2">
              {contract.status === "signed" ? (
                <>
                  <p className="font-semibold">
                    Signed by {contract.signer_name}
                    {contract.signed_at ? `, ${formatWhen(contract.signed_at)}` : ""}.
                  </p>
                  <p className="text-muted-foreground">
                    The signature record is at the end of the document: the time, their IP address and browser, and the fingerprint of the exact words they signed. Both of you were emailed the signed
                    PDF if email is set up.
                  </p>
                </>
              ) : contract.status === "sent" ? (
                <>
                  <p className="font-semibold">Sent{contract.sent_at ? ` ${formatWhen(contract.sent_at)}` : ""}: waiting for their signature.</p>
                  <p className="text-muted-foreground">
                    The words are fixed now, so they sign exactly what you sent. To change anything, void it and start a new contract from the lead&apos;s page. If it isn&apos;t signed in 3 days, a
                    reminder waits for you in Approve emails.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">Void: it can&apos;t be signed.</p>
                  <p className="text-muted-foreground">To send different terms, start a new contract from the lead&apos;s page.</p>
                </>
              )}
            </CardContent>
          </Card>
        )}
        <div className="flex min-w-0 flex-col gap-2 2xl:sticky 2xl:top-20 2xl:self-start">
          <p className="text-sm text-muted-foreground">{changed ? "Preview of your changes. They're not saved yet." : "What they see, on the page and in the PDF."}</p>
          <div className="max-h-[85vh] overflow-auto rounded-lg border bg-muted/40 p-3 sm:p-5">
            <DocumentSheet model={model} look={look} details={details} showBreaks />
          </div>
        </div>
      </div>
    </div>
  );
}
