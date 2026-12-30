"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { acceptProposal, declineProposal } from "@/lib/crm/after-sale";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";

export type ProposalState = { status: "idle" | "accepted" | "declined" | "error"; message?: string };

const tokenSchema = z.uuid();

export async function answerProposal(token: string, _previous: ProposalState, form: FormData): Promise<ProposalState> {
  if (!tokenSchema.safeParse(token).success) return { status: "error", message: "This link isn't right." };
  const choice = form.get("choice");
  if ((await minutesBlocked("proposal", 10)) > 0) return { status: "error", message: "Too many tries. Please email me instead." };
  await countAttempt("proposal", 60);
  try {
    if (choice === "decline") {
      await declineProposal(token);
      revalidatePath(`/proposal/${token}`);
      return { status: "declined" };
    }
    const parsed = z.object({ name: z.string().trim().min(2, "Type your full name to accept.").max(200), agree: z.literal("on", "Tick the box to accept.") }).safeParse({ name: form.get("name"), agree: form.get("agree") });
    if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };
    await acceptProposal(token, parsed.data.name);
    revalidatePath(`/proposal/${token}`);
    return { status: "accepted" };
  } catch (error) {
    console.error("Answering a proposal failed", error);
    return { status: "error", message: error instanceof Error ? error.message : "That didn't work. Please email me instead." };
  }
}
