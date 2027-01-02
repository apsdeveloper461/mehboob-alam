"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { clientSaysPaid } from "@/lib/crm/invoices";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";

const tokenSchema = z.uuid();

export type PaidState = { ok?: boolean; message?: string };

/** "I've paid" on the invoice page: tells you, so you can check the money and send the receipt. */
export async function saysPaidAction(token: string): Promise<PaidState> {
  if (!tokenSchema.safeParse(token).success) return { ok: false, message: "This link isn't right." };
  if ((await minutesBlocked("invoice", 10)) > 0) return { ok: false, message: "Too many tries. Please reply to my email instead." };
  await countAttempt("invoice", 60);
  try {
    await clientSaysPaid(token);
    revalidatePath(`/invoice/${token}`);
    return { ok: true };
  } catch (error) {
    console.error('"I\'ve paid" failed', error);
    return { ok: false, message: error instanceof Error ? error.message : "That didn't work. Please reply to my email instead." };
  }
}
