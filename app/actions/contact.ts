"use server";

import { randomUUID } from "node:crypto";
import { messageSchema, type Message } from "@/lib/content/schema";
import { storageMode, writeJson } from "@/lib/content/storage";
import { crmConnected, leadFromForm } from "@/lib/crm/db";
import { countAttempt, minutesBlocked } from "@/lib/rate-limit";

export type ContactState = {
  status: "idle" | "sent" | "error";
  message?: string;
  errors?: Partial<Record<"name" | "email" | "message", string>>;
  values?: { name: string; email: string; service: string; message: string };
};

export async function sendMessage(_previous: ContactState, form: FormData): Promise<ContactState> {
  const field = (name: string) => String(form.get(name) ?? "");
  const values = { name: field("name"), email: field("email"), service: field("service"), message: field("message") };

  // People never see this field, so anything in it came from a bot.
  if (field("website")) return { status: "sent" };

  const now = new Date();
  const parsed = messageSchema.safeParse({ ...values, id: randomUUID(), receivedAt: now.toISOString(), read: false });
  if (!parsed.success) {
    const errors: ContactState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as "name" | "email" | "message";
      errors[key] ??= issue.message;
    }
    return { status: "error", message: "Check the highlighted fields.", errors, values };
  }

  if (storageMode === "none") {
    return { status: "error", message: "The form isn't connected right now. Please email me instead.", values };
  }

  try {
    const wait = await minutesBlocked("contact", 5);
    if (wait > 0) {
      return { status: "error", message: `You've sent several messages already. Try again in ${wait} minutes, or email me.`, values };
    }
    await countAttempt("contact", 60);
    const message: Message = parsed.data;
    await writeJson(`messages/new/${now.toISOString().replace(/[:.]/g, "-")}-${message.id}.json`, message);
    // The message is safe in the inbox already, so a CRM hiccup never fails the form.
    if (crmConnected()) {
      await leadFromForm(message).catch((error) => console.error("Adding the message to the CRM failed", error));
    }
    return { status: "sent", values: { name: message.name, email: message.email, service: message.service, message: message.message } };
  } catch (error) {
    console.error("Saving a contact message failed", error);
    return { status: "error", message: "Your message didn't go through. Try again, or email me directly.", values };
  }
}
