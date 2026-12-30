"use client";

import { useState, useTransition } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/forms";

/**
 * Small interactive blocks for any page: an action button that reports back
 * with a toast, a confirm step for anything that can't be undone, and copy.
 */

type Result = FormState | void;

/** Runs a server action on click, shows a spinner, and reports the result as a toast. */
export function ActionButton({ action, children, success, ...props }: Omit<React.ComponentProps<typeof Button>, "onClick" | "action"> & { action: () => Promise<Result>; /** Shown when the action returns no message. */ success?: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      aria-busy={pending || undefined}
      onClick={() =>
        start(async () => {
          try {
            const result = await action();
            if (result && result.ok === false) toast.error(result.message ?? "That didn't work. Try again.");
            else if (result?.message || success) toast.success(result?.message ?? success);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "That didn't work. Try again.");
          }
        })
      }
    >
      {pending && <Spinner data-icon="inline-start" />}
      {children}
    </Button>
  );
}

/**
 * Asks before doing something that can't be undone. The trigger is any button;
 * the confirm button says exactly what will happen ("Delete lead", not "OK").
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel = "Keep it",
  destructive = true,
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<Result>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              start(async () => {
                try {
                  const result = await onConfirm();
                  if (result && result.ok === false) {
                    toast.error(result.message ?? "That didn't work. Try again.");
                    return;
                  }
                  if (result?.message) toast.success(result.message);
                  setOpen(false);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "That didn't work. Try again.");
                }
              });
            }}
          >
            {pending && <Spinner data-icon="inline-start" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Copies text and says so. */
export function CopyButton({ text, label = "Copy", copiedLabel = "Copied", ...props }: Omit<React.ComponentProps<typeof Button>, "onClick"> & { text: string; label?: string; copiedLabel?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      {...props}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Copying is blocked here. Select the text and copy it instead.");
        }
      }}
    >
      {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </Button>
  );
}
