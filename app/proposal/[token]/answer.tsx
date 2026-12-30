"use client";

import { useActionState } from "react";
import { answerProposal, type ProposalState } from "@/app/actions/proposal";

const field = "mt-1.5 w-full max-w-md rounded-md border-2 border-line bg-white px-4 py-3 text-night [color-scheme:light] focus:border-cobalt focus:outline-none";

export function AnswerProposal({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ProposalState, FormData>(answerProposal.bind(null, token), { status: "idle" });
  if (state.status === "accepted") return <p role="status" className="text-xl">Accepted. Thank you. The first invoice is on its way by email.</p>;
  if (state.status === "declined") return <p role="status" className="text-xl">Thanks for letting me know. If something should change, just reply to my email.</p>;
  return (
    <form action={action} className="space-y-5">
      <label className="block text-lg font-semibold">
        Your full name
        <input name="name" autoComplete="name" required maxLength={200} className={field} />
      </label>
      <label className="flex items-start gap-3 text-lg">
        <input type="checkbox" name="agree" className="mt-1.5 size-5 shrink-0 accent-cobalt" />
        I accept this proposal, its price and how it&apos;s paid.
      </label>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button name="choice" value="accept" disabled={pending} className="btn btn-solid disabled:opacity-70">
          {pending ? "Saving" : "Accept the proposal"}
        </button>
        <button name="choice" value="decline" formNoValidate disabled={pending} className="underline-grow text-lg font-semibold">
          Not this time
        </button>
      </div>
      {state.status === "error" && (
        <p role="alert" className="font-semibold text-pomegranate">
          {state.message}
        </p>
      )}
    </form>
  );
}
