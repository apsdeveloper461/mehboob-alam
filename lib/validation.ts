import { z } from "zod";

/**
 * Reusable Zod pieces with plain-language messages. Use them in every form
 * schema, so the same rule reads the same everywhere (site, admin, next app).
 */

/** Required text, trimmed. */
export const text = (label: string, max = 200) =>
  z.string().trim().min(1, `Add ${label}.`).max(max, `Keep ${label} under ${max} characters.`);

/** Optional text, trimmed; empty stays "". */
export const optionalText = (max = 200, label = "this") => z.string().trim().max(max, `Keep ${label} under ${max} characters.`).default("");

export const email = z.string().trim().min(1, "Add your email.").max(200, "That email is too long.").pipe(z.email("That email doesn't look right."));

/** A password for signing in: only checks that one was typed. */
export const password = z.string().min(1, "Type your password.").max(200, "That password is too long.");

/** A new password: long enough and not all one kind of character. */
export const newPassword = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(200, "That password is too long.")
  .refine((v) => /[a-z]/i.test(v) && /[^a-z]/i.test(v), "Mix letters with numbers or symbols.");

/** A whole number from a text box ("1,200" works). */
export const wholeNumber = (label: string, { min = 0, max = 1_000_000 } = {}) =>
  z.preprocess(
    // An empty box is "missing", not zero.
    (v) => (typeof v === "string" ? (v.replace(/[,\s$]/g, "") || undefined) : v),
    z.coerce.number(`Add ${label} as a number.`).int("Use a whole number.").min(min, `${label[0].toUpperCase()}${label.slice(1)} can't be below ${min}.`).max(max, `That's more than ${max.toLocaleString("en-US")}.`),
  );

/** A tick box: "on" when ticked, missing when not. */
export const checkbox = () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** A tick box that must be ticked. */
export const mustTick = (message: string) => z.preprocess((v) => v === "on" || v === "true" || v === true, z.literal(true, message));

/** A day as YYYY-MM-DD; empty allowed unless `required`. */
export const day = (required = false) =>
  required ? z.iso.date("Pick a date.") : z.union([z.literal(""), z.iso.date("Pick a date.")]).default("");

/** A web address; "example.com" is accepted and gets https:// added. */
export const url = (label = "the address") =>
  z
    .string()
    .trim()
    .min(1, `Add ${label}.`)
    .max(300, "That address is too long.")
    .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
    .pipe(z.url(`That doesn't look like a web address.`));

/** One of a fixed set of choices. */
export const choice = <const T extends readonly [string, ...string[]]>(values: T, message = "Choose one.") => z.enum(values, message);

/** A six-digit code from an authenticator app. */
export const otp = z.string().regex(/^\d{6}$/, "Type the 6-digit code.");
