"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { formError, parseForm, type FormState } from "@/lib/forms";
import { endPortalSession, personAs, requestLink, requirePortal, redeemLink } from "@/lib/portal/auth";
import { partnerAddLead } from "@/lib/portal/data";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { partnerLeadSchema, portalEmailSchema } from "@/lib/schemas/portal";

/**
 * Everything a portal page can ask the server to do. Each action checks the
 * signed-in account and its role itself, as pages can be called from anywhere.
 */

/** Sends a sign-in link. The answer is the same whether or not the address has access. */
export async function requestLinkAction(_previous: FormState, form: FormData): Promise<FormState> {
  const parsed = parseForm(portalEmailSchema, form);
  if (!parsed.success) return parsed.state;
  const wait = await minutesBlocked("portal-link", 10);
  if (wait) return formError(`Too many tries. Wait ${wait} minute${wait === 1 ? "" : "s"} and try again.`, form);
  await countAttempt("portal-link", 30);
  // Sent after the answer, so how long it takes says nothing about the address.
  after(() => requestLink(parsed.data.email).catch((error) => console.error("Portal link failed", error)));
  return { ok: true, message: "sent", stamp: Date.now() };
}

/** Uses a sign-in link, then opens the dashboard. */
export async function redeemLinkAction(token: string): Promise<FormState> {
  let signedIn = false;
  try {
    signedIn = await redeemLink(token);
  } catch (error) {
    console.error("Portal sign-in failed", error);
    return formError("Signing in didn't work. Try again.");
  }
  if (!signedIn) return formError("This link has been used or has run out. Ask for a new one.");
  redirect("/portal");
}

export async function signOutAction() {
  await endPortalSession();
  redirect("/portal/login");
}

/** A partner sends a lead. */
export async function partnerLeadAction(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requirePortal("partner");
  const partner = personAs(user, "partner");
  if (!partner) return formError("Only partners can send leads.");
  const parsed = parseForm(partnerLeadSchema, form);
  if (!parsed.success) return parsed.state;
  try {
    const result = await partnerAddLead(partner, parsed.data, "portal");
    revalidatePath("/portal/partner");
    return result === "added"
      ? { ok: true, message: `Thank you. ${parsed.data.name} is added, and you'll see their progress below.`, stamp: Date.now() }
      : { ok: false, message: `${parsed.data.name} is already known to us, so they weren't added again.`, stamp: Date.now() };
  } catch (error) {
    console.error("Partner lead failed", error);
    return formError("That didn't save. Try again.", form);
  }
}
