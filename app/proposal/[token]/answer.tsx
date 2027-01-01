"use client";

import { useState } from "react";
import { UserIcon } from "lucide-react";
import { answerProposal, type ProposalState } from "@/app/actions/proposal";
import { CheckboxField, FormMessage, SubmitButton, TextField, ZodForm } from "@/components/form";
import { proposalAnswerSchema } from "@/lib/schemas/public";

export function AnswerProposal({ token }: { token: string }) {
  const [answer, setAnswer] = useState<ProposalState["answer"]>();
  if (answer === "accepted")
    return (
      <p role="status" className="text-xl">
        Accepted. Thank you. The agreement to sign and the first invoice come next, by email.
      </p>
    );
  if (answer === "declined")
    return (
      <p role="status" className="text-xl">
        Thanks for letting me know. If something should change, just reply to my email.
      </p>
    );
  return (
    <ZodForm schema={proposalAnswerSchema} action={answerProposal.bind(null, token)} feedback="none" onSuccess={(state: ProposalState) => setAnswer(state.answer)} className="max-w-md gap-5 text-lg">
      <TextField name="name" label="Your full name" icon={UserIcon} autoComplete="name" maxLength={200} />
      <CheckboxField name="agree" label="I accept this proposal, its price and how it's paid." />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SubmitButton name="choice" value="accept" variant="tile" size="xl" pendingLabel="Saving">
          Accept the proposal
        </SubmitButton>
        <SubmitButton name="choice" value="decline" variant="link" className="text-lg">
          Not this time
        </SubmitButton>
      </div>
      <FormMessage />
    </ZodForm>
  );
}
