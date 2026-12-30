"use client";

import { createContext, Fragment, useActionState, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { z } from "zod";
import { CircleAlertIcon } from "lucide-react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { fieldErrors, formDataToObject, initialFormState, type FormState } from "@/lib/forms";

/**
 * ZodForm: one wrapper for every form, on the site and in the admin.
 *
 * - The same Zod schema runs in the browser before sending and on the server
 *   after (see parseForm in lib/forms.ts), so messages match on both sides.
 * - Each field shows its own error under it; the first wrong field gets focus.
 * - After the first try, a field is checked again as soon as you leave it.
 * - What was typed comes back after a server error, so nothing is lost.
 *
 *   <ZodForm schema={loginSchema} action={login}>
 *     <TextField name="email" label="Email" type="email" />
 *     <PasswordField name="password" label="Password" />
 *     <SubmitButton>Sign in</SubmitButton>
 *   </ZodForm>
 */

type FormContextValue = {
  errors: Record<string, string>;
  values: Record<string, string>;
  pending: boolean;
  state: FormState;
  /** Check one field again (on blur or change, once the form has been tried). */
  validate: (name: string) => void;
  /** "lg" makes every field taller with bigger text, for forms on the public site. */
  size: "default" | "lg";
};

const FormContext = createContext<FormContextValue | null>(null);

/** The form a field sits in, or null when a field is used on its own. */
export const useZodForm = () => useContext(FormContext);

type Action = (previous: FormState, form: FormData) => Promise<FormState>;

type ZodFormProps = Omit<React.ComponentProps<"form">, "action" | "onSubmit"> & {
  schema: z.ZodType;
  action: Action;
  initialState?: FormState;
  /** Show the action's message as a toast (default) or only inline under the form. */
  feedback?: "toast" | "inline" | "none";
  /** Called after an answer with ok: true. */
  onSuccess?: (state: FormState) => void;
  /** Asks "are you sure?" once the form is valid, before sending (e.g. before an email goes out). */
  confirmMessage?: string;
  /** "lg": taller fields with bigger text, for the public site. The admin keeps the compact default. */
  size?: "default" | "lg";
};

export function ZodForm({ schema, action, initialState = initialFormState, feedback = "toast", onSuccess, confirmMessage, size = "default", className, children, noValidate = true, ...props }: ZodFormProps) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const [errors, setErrors] = useState<Record<string, string>>(initialState.errors ?? {});
  const tried = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const seen = useRef(state.stamp);
  const submitter = useRef<HTMLButtonElement | HTMLInputElement | null>(null);

  const focusFirstError = () =>
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]:not([type=hidden])")?.focus());

  // A new answer from the server replaces the browser's errors with the server's.
  useEffect(() => {
    if (!state.stamp || state.stamp === seen.current) return;
    seen.current = state.stamp;
    setErrors(state.errors ?? {});
    if (state.errors && Object.keys(state.errors).length) focusFirstError();
    if (state.message && feedback === "toast") (state.ok ? toast.success : toast.error)(state.message);
    if (state.ok) {
      tried.current = false;
      onSuccess?.(state);
    }
  }, [state, feedback, onSuccess]);

  const check = useCallback(() => {
    if (!form.current) return null;
    // The last-clicked button may have been replaced since (a re-render, a field swap); FormData refuses one outside the form.
    const button = submitter.current?.form === form.current ? submitter.current : null;
    const result = schema.safeParse(formDataToObject(new FormData(form.current, button)));
    return result.success ? {} : fieldErrors(result.error);
  }, [schema]);

  const validate = useCallback(
    (name: string) => {
      if (!tried.current) return;
      const all = check();
      if (!all) return;
      setErrors((current) => {
        const next = { ...current };
        if (all[name]) next[name] = all[name];
        else delete next[name];
        return next;
      });
    },
    [check],
  );

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    tried.current = true;
    // The button pressed counts as a field (e.g. name="choice" value="decline").
    const pressed = (event.nativeEvent as SubmitEvent).submitter;
    submitter.current = pressed instanceof HTMLButtonElement || pressed instanceof HTMLInputElement ? pressed : null;
    const all = check();
    if (all && Object.keys(all).length) {
      event.preventDefault();
      setErrors(all);
      focusFirstError();
    } else if (confirmMessage && !window.confirm(confirmMessage)) {
      event.preventDefault();
    } else {
      setErrors({});
    }
  };

  const value = useMemo<FormContextValue>(() => ({ errors, values: state.values ?? {}, pending, state, validate, size }), [errors, state, pending, validate, size]);

  return (
    <FormContext.Provider value={value}>
      <form ref={form} action={formAction} onSubmit={onSubmit} noValidate={noValidate} data-size={size} className={cn("flex flex-col gap-6", className)} {...props}>
        {/* Each server answer redraws the fields, so they show what came back: the typed values
            after an error, or the saved values (and an empty form for "add") after a success. */}
        <Fragment key={state.stamp ?? 0}>{children}</Fragment>
        {feedback === "inline" && <FormMessage />}
      </form>
    </FormContext.Provider>
  );
}

/** The form's own message (not tied to one field), shown as an alert. Errors only, unless `success` is set. */
export function FormMessage({ success = false, className }: { success?: boolean; className?: string }) {
  const form = useZodForm();
  const state = form?.state;
  if (!state?.message || (state.ok && !success)) return null;
  return (
    <Alert variant={state.ok ? "default" : "destructive"} className={className} aria-live="polite">
      {!state.ok && <CircleAlertIcon />}
      <AlertDescription>{state.message}</AlertDescription>
    </Alert>
  );
}

/**
 * A submit button that shows a spinner and blocks double sends while the form
 * is saving. Inside a ZodForm it follows that form; inside a plain
 * <form action> it follows the browser form's own status.
 */
export function SubmitButton({ children, pendingLabel, disabled, ...props }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const form = useZodForm();
  const status = useFormStatus();
  const pending = form ? form.pending : status.pending;
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending || undefined} {...props}>
      {pending && <Spinner data-icon="inline-start" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
