"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { signContract } from "@/lib/crm/contracts";
import { afterSign } from "@/lib/crm/journey-steps";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { contractSignSchema } from "@/lib/schemas/public";

export type SignState = FormState & { signed?: boolean };

const tokenSchema = z.uuid();

/** Signing on the contract page. The time, IP address and browser are kept with the signature. */
export async function signContractAction(token: string, _previous: SignState, form: FormData): Promise<SignState> {
  if (!tokenSchema.safeParse(token).success) return formError("This link isn't right.");
  const parsed = parseForm(contractSignSchema, form);
  if (!parsed.success) return parsed.state;
  if ((await minutesBlocked("contract", 10)) > 0) return formError("Too many tries. Please email me instead.");
  await countAttempt("contract", 60);
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  try {
    const signed = await signContract(token, { name: parsed.data.name, signature: parsed.data.signature, fingerprint: parsed.data.fingerprint, ip, agent: h.get("user-agent") ?? "" });
    // The first invoice (unless switched off). A problem here never undoes the signature.
    if ("fresh" in signed) await afterSign(signed).catch((error) => console.error("The step after signing failed", error));
    revalidatePath(`/contract/${token}`);
    return { ok: true, stamp: Date.now(), signed: true };
  } catch (error) {
    console.error("Signing a contract failed", error);
    return formError(error instanceof Error ? error.message : "That didn't work. Please email me instead.", form);
  }
}
