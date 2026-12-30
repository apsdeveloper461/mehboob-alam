import type { z } from "zod";

/**
 * Shared form plumbing for Zod + server actions. Works on the server (to check
 * what arrived) and in the browser (to show errors before anything is sent),
 * so both sides use the same schema and the same messages.
 */

/** What every form action returns. `errors` is keyed by field name ("email", "address.city"). */
export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** What was typed, so the form can be filled in again after a server-side error. */
  values?: Record<string, string>;
  /** Changes on every answer, so the form can react to a repeat of the same message. */
  stamp?: number;
};

export const initialFormState: FormState = {};

/** The first message for each field, keyed by its dotted path. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_form";
    errors[key] ??= issue.message;
  }
  return errors;
}

/**
 * Turns FormData into a plain object for a schema. A name that appears more
 * than once becomes an array; dotted names ("address.city") become nested
 * objects. Checkboxes send "on" when ticked and nothing when not.
 */
export function formDataToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, raw] of form.entries()) {
    if (name.startsWith("$ACTION")) continue; // Next.js's own fields
    const value: unknown = raw;
    const path = name.split(".");
    let node = out;
    for (const key of path.slice(0, -1)) node = (node[key] ??= {}) as Record<string, unknown>;
    const last = path.at(-1)!;
    if (last in node) node[last] = ([] as unknown[]).concat(node[last], value);
    else node[last] = value;
  }
  return out;
}

/** The typed text of a form, to send back with an error (files and passwords left out). */
export function echoValues(form: FormData, keep?: (name: string) => boolean): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, raw] of form.entries()) {
    if (typeof raw !== "string" || name.startsWith("$ACTION") || /password|secret|token|code/i.test(name)) continue;
    if (keep && !keep(name)) continue;
    values[name] = raw.slice(0, 5000);
  }
  return values;
}

type Parsed<T> = { success: true; data: T } | { success: false; state: FormState };

/**
 * Checks a submitted form against a schema. On failure it returns a FormState
 * with an error for each field and the typed values, ready to hand straight
 * back to the form.
 *
 *   const parsed = parseForm(contactSchema, formData);
 *   if (!parsed.success) return parsed.state;
 */
export function parseForm<S extends z.ZodType>(schema: S, form: FormData, message = "Check the highlighted fields."): Parsed<z.infer<S>> {
  const result = schema.safeParse(formDataToObject(form));
  if (result.success) return { success: true, data: result.data };
  return { success: false, state: { ok: false, message, errors: fieldErrors(result.error), values: echoValues(form), stamp: Date.now() } };
}

/** A failed answer with one message and no field errors. */
export const formError = (message: string, form?: FormData): FormState => ({ ok: false, message, values: form ? echoValues(form) : undefined, stamp: Date.now() });

/** A successful answer. */
export const formSuccess = (message?: string): FormState => ({ ok: true, message, stamp: Date.now() });
