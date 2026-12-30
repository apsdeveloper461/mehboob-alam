import { z } from "zod";
import { checkbox, day, email, mustTick, newPassword, text, url, wholeNumber } from "@/lib/validation";

/**
 * The demo form on the component kit page. It only checks what was typed and
 * saves nothing, so it shows how a real action uses parseForm and the shared
 * Zod rules.
 */
export const kitDemoSchema = z.object({
  name: text("your name", 100),
  email,
  password: newPassword,
  website: url("your website"),
  budget: wholeNumber("the budget", { min: 100, max: 100_000 }),
  package: z.enum(["fix", "website", "app"], "Choose a package."),
  start: day(true),
  contact: z.enum(["email", "call"], "Choose how to get in touch."),
  newsletter: checkbox(),
  terms: mustTick("Tick the box to go on."),
  notes: z.string().trim().max(500, "Keep the notes under 500 characters.").default(""),
});
