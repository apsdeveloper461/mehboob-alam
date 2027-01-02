"use client";

import { useState } from "react";
import { UserIcon } from "lucide-react";
import { signContractAction, type SignState } from "@/app/actions/contract";
import { SignaturePad } from "@/components/documents/signature-pad";
import { CheckboxField, FormMessage, SubmitButton, TextField, ZodForm } from "@/components/form";
import { contractSignSchema } from "@/lib/schemas/public";

/** The signing form: a typed name, an optional drawn signature and the agreement box. */
export function SignContract({ token, fingerprint, ink, line, soft }: { token: string; fingerprint: string; ink: string; line: string; soft: string }) {
  const [signed, setSigned] = useState(false);
  if (signed) return <p role="status">Signed. Thank you. Your signed copy is on this page, and on its way by email.</p>;
  return (
    <ZodForm
      schema={contractSignSchema}
      action={signContractAction.bind(null, token)}
      feedback="none"
      onSuccess={(state: SignState) => setSigned(Boolean(state.signed))}
      className="max-w-xl gap-5 text-lg"
    >
      <TextField name="name" label="Your full name" icon={UserIcon} autoComplete="name" maxLength={200} />
      <div className="flex flex-col gap-2">
        <p id="signature-label" className="text-base font-semibold">
          Draw your signature{" "}
          <span className="font-normal" style={{ color: soft }}>
            (optional; your typed name is enough)
          </span>
        </p>
        <SignaturePad name="signature" ink={ink} line={line} labelledBy="signature-label" />
      </div>
      <input type="hidden" name="fingerprint" value={fingerprint} />
      <CheckboxField name="agree" label="I've read this agreement and agree to it. Typing my name and pressing Sign counts as my signature." />
      <div>
        <SubmitButton variant="tile" size="xl" pendingLabel="Signing">
          Sign the agreement
        </SubmitButton>
      </div>
      <FormMessage />
    </ZodForm>
  );
}
