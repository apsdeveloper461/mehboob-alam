"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLinkIcon, FileDownIcon, SaveIcon, SparklesIcon } from "lucide-react";
import { emailProposalAction, markProposalSentAction, proposalAgentAction, saveProposalDocAction, withdrawProposalDocAction } from "@/app/admin/document-actions";
import { FormatEditor } from "@/components/admin/documents/format-editor";
import { SendDocument } from "@/components/admin/documents/send-document";
import { ActionButton, ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { DatePicker } from "@/components/blocks/date-picker";
import { SelectBox } from "@/components/blocks/select-box";
import { DocumentSheet } from "@/components/documents/sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { TEMPLATES } from "@/lib/documents/kinds";
import type { DocDetails, DocLook } from "@/lib/documents/look";
import { PLAN_LABEL, proposalModel, type Client, type PaymentPlan, type ProposalDoc } from "@/lib/documents/model";

type Draft = { title: string; intro: string; scope: string; price_usd: string; timeline: string; payment_plan: PaymentPlan; valid_until: string; terms: string };

const toDraft = (p: ProposalDoc): Draft => ({
  title: p.title,
  intro: p.intro,
  scope: p.scope.join("\n"),
  price_usd: String(p.price_usd),
  timeline: p.timeline,
  payment_plan: p.payment_plan,
  valid_until: p.valid_until ?? "",
  terms: p.terms,
});

const PLANS = (Object.keys(PLAN_LABEL) as PaymentPlan[]).map((value) => ({ value, label: PLAN_LABEL[value] }));

/** Edit a proposal's words and numbers with the finished document beside it, then send it. */
export function ProposalEditor({
  id,
  proposal,
  client,
  look,
  details,
  today,
  url,
  mail,
  canSend,
  agents,
}: {
  id: number;
  proposal: ProposalDoc;
  client: Client;
  look: DocLook;
  details: DocDetails;
  today: string;
  url: string;
  /** The email that sends it, filled in from your template. */
  mail: { subject: string; body: string };
  /** Why it can't be emailed, or null when it can. */
  canSend: string | null;
  agents: boolean;
}) {
  const router = useRouter();
  const saved = useMemo(() => toDraft(proposal), [proposal]);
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
  const locked = proposal.status === "accepted" || proposal.status === "withdrawn" || proposal.status === "declined";
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const model = useMemo(() => {
    const price = Number(draft.price_usd.replace(/[^\d]/g, "")) || 0;
    const shown: ProposalDoc = {
      ...proposal,
      title: draft.title || "Untitled proposal",
      intro: draft.intro,
      scope: draft.scope
        .split("\n")
        .map((l) => l.replace(/^[-*•]\s*/, "").trim())
        .filter(Boolean),
      price_usd: price,
      timeline: draft.timeline,
      payment_plan: draft.payment_plan,
      valid_until: draft.valid_until || null,
      terms: draft.terms,
    };
    return proposalModel(shown, client, today);
  }, [draft, proposal, client, today]);

  const save = () =>
    start(async () => {
      const result = await saveProposalDocAction(id, draft);
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  const fields = TEMPLATES.proposal_intro.fields;
  const error = (key: keyof Draft) => errors[key] && <FieldError>{errors[key]}</FieldError>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {!locked && (
          <Button type="button" onClick={save} disabled={pending || !changed}>
            {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {changed ? "Save changes" : "Saved"}
          </Button>
        )}
        {!locked && (
          <SendDocument
            noun="proposal"
            description="It goes out in your email look, with the PDF attached and a button to their page. Change the words for this client if you like."
            mail={mail}
            mailOff={canSend === "mail-off"}
            blocked={changed ? "Save your changes first, so they see what the preview shows." : canSend === "mail-off" ? null : canSend}
            draft={proposal.status === "draft"}
            send={(m) => emailProposalAction(id, m)}
            markSent={() => markProposalSentAction(id)}
          />
        )}
        <Button variant="outline" asChild>
          <a href={`/admin/crm/proposals/${id}/pdf`} target="_blank" rel="noopener">
            <FileDownIcon data-icon="inline-start" />
            PDF
          </a>
        </Button>
        {proposal.status !== "draft" && proposal.status !== "withdrawn" && (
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
        {!locked && agents && (
          <ActionButton variant="ghost" action={() => proposalAgentAction(id)} disabled={changed}>
            <SparklesIcon data-icon="inline-start" />
            Rewrite with the agent
          </ActionButton>
        )}
        {(proposal.status === "sent" || proposal.status === "draft") && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" className="text-destructive">
                Withdraw
              </Button>
            }
            title={`Withdraw "${proposal.title}"?`}
            description="The link stops opening for them. This can't be undone; write a new proposal to offer it again."
            confirmLabel="Withdraw proposal"
            onConfirm={() => withdrawProposalDocAction(id)}
          />
        )}
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {locked ? (
          <Card className="2xl:self-start">
            <CardContent className="flex flex-col gap-2">
              <p className="font-semibold">
                {proposal.status === "accepted"
                  ? "Accepted proposals stay exactly as they were accepted."
                  : proposal.status === "declined"
                    ? "They declined this proposal, so it can't change."
                    : "Withdrawn: the link no longer opens."}
              </p>
              <p className="text-muted-foreground">To offer something different, start a new proposal from the lead&apos;s page.</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="2xl:self-start">
            <CardContent>
              <FieldGroup className="gap-5">
                <Field data-invalid={!!errors.title || undefined}>
                  <FieldLabel htmlFor="p-title">Title</FieldLabel>
                  <Input id="p-title" value={draft.title} maxLength={200} onChange={(e) => set("title", e.target.value)} aria-invalid={!!errors.title || undefined} />
                  {error("title")}
                </Field>
                <Field data-invalid={!!errors.intro || undefined}>
                  <FieldLabel htmlFor="p-intro">Opening</FieldLabel>
                  <FormatEditor id="p-intro" value={draft.intro} onChange={(v) => set("intro", v)} fields={fields} rows={6} invalid={!!errors.intro} />
                  {error("intro")}
                </Field>
                <Field data-invalid={!!errors.scope || undefined}>
                  <FieldLabel htmlFor="p-scope">What they get</FieldLabel>
                  <Textarea
                    id="p-scope"
                    value={draft.scope}
                    rows={Math.max(4, draft.scope.split("\n").length + 1)}
                    onChange={(e) => set("scope", e.target.value)}
                    aria-invalid={!!errors.scope || undefined}
                  />
                  <FieldDescription>One thing per line. Each gets a star in the document.</FieldDescription>
                  {error("scope")}
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field data-invalid={!!errors.price_usd || undefined}>
                    <FieldLabel htmlFor="p-price">Price</FieldLabel>
                    <InputGroup>
                      <InputGroupAddon>
                        <InputGroupText>$</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput id="p-price" inputMode="numeric" value={draft.price_usd} onChange={(e) => set("price_usd", e.target.value)} aria-invalid={!!errors.price_usd || undefined} />
                      <InputGroupAddon align="inline-end">
                        <InputGroupText>USD</InputGroupText>
                      </InputGroupAddon>
                    </InputGroup>
                    {error("price_usd")}
                  </Field>
                  <Field data-invalid={!!errors.timeline || undefined}>
                    <FieldLabel htmlFor="p-time">Ready in</FieldLabel>
                    <Input id="p-time" value={draft.timeline} maxLength={200} placeholder="3 weeks" onChange={(e) => set("timeline", e.target.value)} />
                    {error("timeline")}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="p-plan">Payments</FieldLabel>
                    <SelectBox id="p-plan" value={draft.payment_plan} onValueChange={(v) => set("payment_plan", v as PaymentPlan)} options={PLANS} />
                  </Field>
                  <Field data-invalid={!!errors.valid_until || undefined}>
                    <FieldLabel htmlFor="p-until">Open until</FieldLabel>
                    <DatePicker id="p-until" value={draft.valid_until || undefined} onValueChange={(v) => set("valid_until", v)} min={today} />
                    {error("valid_until")}
                  </Field>
                </div>
                <Field data-invalid={!!errors.terms || undefined}>
                  <FieldLabel htmlFor="p-terms">Terms</FieldLabel>
                  <FormatEditor id="p-terms" value={draft.terms} onChange={(v) => set("terms", v)} fields={fields} rows={8} invalid={!!errors.terms} />
                  <FieldDescription>Shown after the price. New proposals start from your terms template.</FieldDescription>
                  {error("terms")}
                </Field>
              </FieldGroup>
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
