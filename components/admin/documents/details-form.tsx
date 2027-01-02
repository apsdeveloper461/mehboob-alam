"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SaveIcon } from "lucide-react";
import { saveDetailsAction } from "@/app/admin/document-actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { DocDetails } from "@/lib/documents/look";

/** Who documents come from: shown beside the client's name at the top of every document. */
export function DetailsForm({ saved }: { saved: DocDetails }) {
  const router = useRouter();
  const [details, setDetails] = useState(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const changed = Object.keys(saved).some((key) => String(details[key as keyof DocDetails]) !== String(saved[key as keyof DocDetails]));
  const set = (key: keyof DocDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDetails((d) => ({ ...d, [key]: e.target.value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const result = await saveDetailsAction(details);
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });
  };

  const field = (key: keyof DocDetails, label: string, props: { description?: string; optional?: boolean; type?: string; placeholder?: string; rows?: number }) => (
    <Field data-invalid={!!errors[key] || undefined}>
      <FieldLabel htmlFor={`details-${key}`}>
        {label}
        {props.optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </FieldLabel>
      {props.rows ? (
        <Textarea id={`details-${key}`} rows={props.rows} value={details[key]} onChange={set(key)} placeholder={props.placeholder} aria-invalid={!!errors[key] || undefined} />
      ) : (
        <Input id={`details-${key}`} type={props.type ?? "text"} value={details[key]} onChange={set(key)} placeholder={props.placeholder} aria-invalid={!!errors[key] || undefined} />
      )}
      {props.description && <FieldDescription>{props.description}</FieldDescription>}
      {errors[key] && <FieldError>{errors[key]}</FieldError>}
    </Field>
  );

  return (
    <form onSubmit={save} className="max-w-2xl">
      <FieldGroup className="gap-5">
        {field("name", "Name on documents", { description: "Your name or your business name, as clients should see it." })}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("email", "Email for replies", { optional: true, type: "email", placeholder: "you@yourdomain.com" })}
          {field("phone", "Phone", { optional: true, type: "tel" })}
        </div>
        {field("website", "Website", { optional: true, type: "url", placeholder: "https://" })}
        {field("address", "Address", { optional: true, rows: 3, description: "Some clients need it on invoices. Leave it empty to keep it off." })}
        {field("note", "Small print", { optional: true, rows: 2, placeholder: "Registered in …", description: "Shown at the bottom of every page, under the footer from the look." })}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("invoicePrefix", "Invoice numbers start with", {
            placeholder: "INV",
            description: "Invoices are numbered like INV-2027-0001, counting up each year. A change applies to new invoices only.",
          })}
          {field("dueDays", "Days to pay", { type: "number", description: "New invoices are due this many days after they're made. 0 means on the day." })}
          {field("payoutPrefix", "Payout receipt numbers start with", {
            placeholder: "PAY",
            description: "Receipts for what you pay your team and partners are numbered like PAY-2027-0001.",
          })}
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending || !changed}>
            {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {changed ? "Save details" : "Saved"}
          </Button>
          <p className="text-sm text-muted-foreground">How clients pay is set on each payment method, in Money settings.</p>
        </div>
      </FieldGroup>
    </form>
  );
}
