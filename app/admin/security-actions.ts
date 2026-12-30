"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, revokeSessions } from "@/lib/auth";
import { formError, formSuccess, parseForm, type FormState } from "@/lib/forms";
import { clearAttempts, countAttempt, minutesBlocked } from "@/lib/rate-limit";
import { appCodeSchema, secondStepSchema } from "@/lib/schemas/public";
import { otpauthUri } from "@/lib/totp";
import { beginEnrolment, checkSecondStep, confirmEnrolment, newRecoverySet, turnOff, twoStepOn } from "@/lib/two-step";
import QRCode from "qrcode";

const done = () => revalidatePath("/admin/security");

/* ----------------------------------------------------------- Signed-in devices */

export async function signOutDevice(id: string): Promise<FormState> {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/.test(id)) return formError("Unknown device.");
  await revokeSessions({ id });
  done();
  return formSuccess("That device is signed out.");
}

export async function signOutOthers(): Promise<FormState> {
  await requireAdmin();
  await revokeSessions("others");
  done();
  return formSuccess("Every other device is signed out.");
}

export async function signOutEverywhere(): Promise<FormState> {
  await requireAdmin();
  await revokeSessions("all");
  redirect("/admin/login");
}

/* -------------------------------------------------------- Two-step sign-in */

export type Enrolment = { secret: string; uri: string; qr: string };

/** Starts turning on two-step sign-in: a new secret, as a QR code to scan and as text to type. */
export async function startEnrolment(): Promise<Enrolment | { error: string }> {
  await requireAdmin();
  if (await twoStepOn()) return { error: "Two-step sign-in is already on." };
  const secret = await beginEnrolment();
  const uri = otpauthUri(secret, "admin");
  const qr = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0d1a57", light: "#ffffff" } });
  return { secret: secret.match(/.{1,4}/g)!.join(" "), uri, qr };
}

/** Checks a code against the app. Five wrong codes in 15 minutes pause it, like the sign-in page. */
async function guarded(form: FormData, check: (code: string) => Promise<boolean>, schema: typeof appCodeSchema | typeof secondStepSchema = appCodeSchema): Promise<FormState | true> {
  const parsed = parseForm(schema, form);
  if (!parsed.success) return parsed.state;
  const wait = await minutesBlocked("two-step-settings", 5);
  if (wait > 0) return formError(`Too many tries. Wait ${wait} ${wait === 1 ? "minute" : "minutes"} and try again.`);
  if (!(await check(parsed.data.code))) {
    await countAttempt("two-step-settings", 15);
    return { ok: false, errors: { code: "That code didn\u2019t work. Use the newest one in the app." }, stamp: Date.now() };
  }
  await clearAttempts("two-step-settings");
  return true;
}

/** The first code from the app turns it on. The answer carries the recovery codes, shown once. */
export async function finishEnrolment(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  let codes: string[] | null = null;
  const result = await guarded(form, async (code) => (codes = await confirmEnrolment(code)) !== null);
  if (result !== true) return result;
  // No revalidate here: the page refreshes itself once the codes are on screen, or they would vanish with the form.
  return { ok: true, message: "Two-step sign-in is on.", values: { recovery: codes!.join(" ") }, stamp: Date.now() };
}

export async function makeRecoveryCodes(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const result = await guarded(form, async (code) => (await checkSecondStep(code)) === "app");
  if (result !== true) return result;
  const codes = await newRecoverySet();
  return { ok: true, message: "New recovery codes are ready. The old ones no longer work.", values: { recovery: codes.join(" ") }, stamp: Date.now() };
}

export async function disableTwoStep(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  // A recovery code works here too, so a lost phone can be replaced: sign in with one, turn this off, set it up again.
  const result = await guarded(form, async (code) => (await checkSecondStep(code)) !== null, secondStepSchema);
  if (result !== true) return result;
  await turnOff();
  done();
  return formSuccess("Two-step sign-in is off.");
}
