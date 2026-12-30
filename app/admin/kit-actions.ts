"use server";

import { formSuccess, parseForm, type FormState } from "@/lib/forms";
import { kitDemoSchema } from "@/lib/kit-demo";

/** Checks the demo form on the component kit page. Saves nothing. */
export async function kitDemoAction(_previous: FormState, form: FormData): Promise<FormState> {
  const parsed = parseForm(kitDemoSchema, form);
  if (!parsed.success) return parsed.state;
  return formSuccess(`Looks good, ${parsed.data.name}. Nothing was saved: this is the demo form.`);
}
