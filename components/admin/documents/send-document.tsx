"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SendIcon } from "lucide-react";
import { FormatEditor } from "@/components/admin/documents/format-editor";
import { ActionButton } from "@/components/blocks/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

type Result = { ok: boolean; message: string; errors?: Record<string, string> };

/**
 * Sends a document by email with its PDF attached, or, with email not set up, marks it sent so
 * you can share the link yourself. `blocked` says why it can't go yet (shown on the button).
 */
export function SendDocument({
  noun,
  mail,
  blocked,
  mailOff,
  draft,
  send,
  markSent,
  description,
}: {
  noun: string;
  mail: { subject: string; body: string };
  blocked: string | null;
  mailOff: boolean;
  draft: boolean;
  send: (mail: { subject: string; body: string }) => Promise<Result>;
  markSent: () => Promise<Result>;
  description: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState(mail.subject);
  const [body, setBody] = useState(mail.body);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  if (mailOff)
    return draft ? (
      <ActionButton variant="outline" action={markSent} disabled={Boolean(blocked)} title={blocked ?? undefined}>
        <SendIcon data-icon="inline-start" />
        Mark as sent
      </ActionButton>
    ) : null;

  const go = () =>
    start(async () => {
      const result = await send({ subject, body });
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) {
        setOpen(false);
        router.refresh();
      }
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" disabled={Boolean(blocked)} title={blocked ?? undefined}>
          <SendIcon data-icon="inline-start" />
          {draft ? "Send" : "Send again"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Send the {noun}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-4">
          <Field data-invalid={!!errors.subject || undefined}>
            <FieldLabel htmlFor="send-subject">Subject</FieldLabel>
            <Input id="send-subject" value={subject} maxLength={300} onChange={(e) => setSubject(e.target.value)} aria-invalid={!!errors.subject || undefined} />
            {errors.subject && <FieldError>{errors.subject}</FieldError>}
          </Field>
          <Field data-invalid={!!errors.body || undefined}>
            <FieldLabel htmlFor="send-body">Email</FieldLabel>
            <FormatEditor id="send-body" value={body} onChange={setBody} rows={10} invalid={!!errors.body} />
            {errors.body && <FieldError>{errors.body}</FieldError>}
          </Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" onClick={go} disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
            Send with the PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
