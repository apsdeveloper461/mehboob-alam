"use server";

import { randomUUID } from "node:crypto";
import { messageSchema, type Message } from "@/lib/content/schema";
import { storageMode, writeJson } from "@/lib/content/storage";
import { crmConnected, leadFromForm } from "@/lib/crm/db";
import { echoValues, formError, parseForm, type FormState } from "@/lib/forms";
import { notifyFormSent } from "@/lib/notify";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { contactSchema } from "@/lib/schemas/public";

/**
 * A sent message comes back with what was sent. When the server could not email the thank-you
 * itself (email not set up yet), the browser sends the copies its own way.
 */
export type ContactState = FormState & { sent?: { name: string; email: string; phone: string; service: string; message: string; mailed: boolean } };

export async function sendMessage(_previous: ContactState, form: FormData): Promise<ContactState> {
  const parsed = parseForm(contactSchema, form);
  if (!parsed.success) return parsed.state;
  const { website, ...values } = parsed.data;
  // A bot filled in the hidden box: pretend it worked.
  if (website) return { ok: true, stamp: Date.now() };

  if (storageMode === "none") return formError("The form isn't connected right now. Please email me instead.", form);

  try {
    const wait = await minutesBlocked("contact", 5);
    if (wait > 0) return formError(`You've sent several messages already. Try again in ${wait} minutes, or email me.`, form);
    await countAttempt("contact", 60);
    const now = new Date();
    const message: Message = messageSchema.parse({ ...values, id: randomUUID(), receivedAt: now.toISOString(), read: false });
    await writeJson(`messages/new/${now.toISOString().replace(/[:.]/g, "-")}-${message.id}.json`, message);
    // The message is safe in the inbox already, so a CRM hiccup never fails the form.
    if (crmConnected()) {
      await leadFromForm(message).catch((error) => console.error("Adding the message to the CRM failed", error));
    }
    // Never fails the form: without email set up, or when Resend is down, it just returns false.
    const mailed = await notifyFormSent(message);
    return { ok: true, stamp: Date.now(), sent: { name: message.name, email: message.email, phone: message.phone, service: message.service, message: message.message, mailed } };
  } catch (error) {
    console.error("Saving a contact message failed", error);
    return { ...formError("Your message didn't go through. Try again, or email me directly."), values: echoValues(form) };
  }
}
