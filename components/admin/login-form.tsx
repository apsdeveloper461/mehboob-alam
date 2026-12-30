"use client";

import { MailIcon } from "lucide-react";
import { login } from "@/app/admin/actions";
import { FormMessage, PasswordField, SubmitButton, TextField, ZodForm } from "@/components/form";
import { loginSchema } from "@/lib/schemas/public";

export function LoginForm() {
  return (
    <ZodForm schema={loginSchema} action={login} feedback="none" className="fields-on-night mt-8 gap-5">
      <TextField name="email" label="Email" type="email" icon={MailIcon} autoComplete="username" autoFocus maxLength={200} />
      <PasswordField name="password" label="Password" maxLength={200} />
      <FormMessage />
      <SubmitButton variant="tile-light" size="xl" pendingLabel="Signing in" className="self-start">
        Sign in
      </SubmitButton>
    </ZodForm>
  );
}
