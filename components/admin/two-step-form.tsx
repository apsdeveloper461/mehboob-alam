"use client";

import { KeyRoundIcon } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { verifySecondStep } from "@/app/admin/actions";
import { CodeField, FormMessage, SubmitButton, TextField, ZodForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { secondStepSchema } from "@/lib/schemas/public";

/** The second step of signing in: the code from the app, or a recovery code when the phone isn't at hand. */
export function TwoStepForm() {
  const [recovery, setRecovery] = useState(false);
  return (
    <ZodForm key={String(recovery)} schema={secondStepSchema} action={verifySecondStep} feedback="none" className="fields-on-night mt-8 gap-5">
      {recovery ? (
        <TextField name="code" label="Recovery code" icon={KeyRoundIcon} autoComplete="off" autoFocus maxLength={20} placeholder="k7rp-2mxq" description="Each recovery code works once." />
      ) : (
        <CodeField name="code" label="Code from your authenticator app" autoFocus />
      )}
      <FormMessage />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton variant="tile-light" size="xl" pendingLabel="Checking">
          Sign in
        </SubmitButton>
        <Button type="button" variant="link" className="text-white" onClick={() => setRecovery(!recovery)}>
          {recovery ? "Use the app instead" : "Use a recovery code"}
        </Button>
      </div>
    </ZodForm>
  );
}

/** "Start again" under the code form: greyed out while the sign-in is being cleared. */
export function StartAgainButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending || undefined} className="text-base text-white/70 underline underline-offset-4 hover:text-white disabled:opacity-50">
      {pending ? "Starting again" : "Start again with your password"}
    </button>
  );
}
