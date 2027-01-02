"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { acceptProposal, declineProposal } from "@/lib/crm/after-sale";
import { afterAccept } from "@/lib/crm/journey-steps";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { proposalAnswerSchema } from "@/lib/schemas/public";

export type ProposalState = FormState & { answer?: "accepted" | "declined" };

const tokenSchema = z.uuid();

export async function answerProposal(token: string, _previous: ProposalState, form: FormData): Promise<ProposalState> {
  if (!tokenSchema.safeParse(token).success) return formError("This link isn't right.");
  const parsed = parseForm(proposalAnswerSchema, form);
  if (!parsed.success) return parsed.state;
  if ((await minutesBlocked("proposal", 10)) > 0) return formError("Too many tries. Please email me instead.");
  await countAttempt("proposal", 60);
  try {
    if (parsed.data.choice === "decline") await declineProposal(token);
    else {
      const proposal = await acceptProposal(token, parsed.data.name);
      // The contract draft (unless switched off) waits for you to check and send it. A problem here never undoes the acceptance.
      await afterAccept(proposal).catch((error) => console.error("Could not make the contract draft", error));
    }
    revalidatePath(`/proposal/${token}`);
    return { ok: true, stamp: Date.now(), answer: parsed.data.choice === "decline" ? "declined" : "accepted" };
  } catch (error) {
    console.error("Answering a proposal failed", error);
    return formError(error instanceof Error ? error.message : "That didn't work. Please email me instead.", form);
  }
}
