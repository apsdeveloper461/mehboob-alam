"use client";

import { useState } from "react";
import { BadgeCheckIcon } from "lucide-react";
import { markInvoicePaidAction } from "@/app/admin/invoice-actions";
import { CheckboxField, DateField, FileField, FormMessage, SubmitButton, ZodForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { todayHere } from "@/lib/crm/schema";
import { usd } from "@/lib/documents/model";
import { markPaidSchema } from "@/lib/schemas/crm";

/**
 * "The money arrived": the day, an optional proof (a screenshot or PDF of the transfer), and the
 * receipt email. Used on an invoice's page and in the payment lists.
 */
export function MarkPaid({
  id,
  what,
  amount,
  receipt,
  tick = true,
  size = "default",
  variant = "default",
}: {
  id: number;
  /** The invoice number, or what the payment is for. */
  what: string;
  amount: number;
  /** Why no receipt can be emailed (no address, email not set up), or null when it can. */
  receipt: string | null;
  /** Whether "Email them the receipt" starts ticked (Automatic steps). */
  tick?: boolean;
  size?: "default" | "sm";
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={size} variant={variant}>
          <BadgeCheckIcon data-icon="inline-start" />
          Mark paid
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark {what} paid</DialogTitle>
          <DialogDescription>Only once {usd(amount)} has arrived. The invoice becomes their receipt, on its page and in the PDF.</DialogDescription>
        </DialogHeader>
        <ZodForm schema={markPaidSchema} action={markInvoicePaidAction.bind(null, id)} onSuccess={() => setOpen(false)} className="gap-5">
          <DateField name="paid_on" label="The day it arrived" defaultValue={todayHere()} />
          <FileField
            name="proof"
            label="Proof of payment"
            optional
            accept="image/jpeg,image/png,image/webp,application/pdf"
            description="A screenshot or PDF of the transfer, up to 4 MB. Crop or blur any account numbers first. Only you can open it."
          />
          <CheckboxField
            name="email_receipt"
            label="Email them the receipt"
            defaultChecked={!receipt && tick}
            disabled={Boolean(receipt)}
            description={receipt ?? "In your receipt email's words, with the receipt PDF attached."}
          />
          <SubmitButton pendingLabel="Saving" className="self-start">
            Mark paid
          </SubmitButton>
          <FormMessage />
        </ZodForm>
      </DialogContent>
    </Dialog>
  );
}
