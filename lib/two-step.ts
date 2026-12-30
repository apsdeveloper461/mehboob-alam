import "server-only";
import { supabase, supabaseConnected } from "./supabase";
import { hashRecoveryCode, matchCode, newRecoveryCodes, newSecret, seal, unseal } from "./totp";

/** Two-step sign-in, kept in the single row of admin_security. */

type Row = { totp_secret: string | null; totp_pending: string | null; totp_enabled_at: string | null; totp_last_step: number; recovery_codes: string[] };

async function read(): Promise<Row | null> {
  if (!supabaseConnected()) return null;
  const { data, error } = await supabase().from("admin_security").select("totp_secret, totp_pending, totp_enabled_at, totp_last_step, recovery_codes").eq("id", 1).maybeSingle<Row>();
  if (error) throw new Error(error.message);
  return data;
}

async function write(values: Partial<Row>) {
  const { error } = await supabase().from("admin_security").upsert({ id: 1, ...values, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export type TwoStepStatus = { on: boolean; since: string | null; recoveryLeft: number; readable: boolean };

export async function twoStepStatus(): Promise<TwoStepStatus> {
  const row = await read();
  const on = Boolean(row?.totp_enabled_at && row.totp_secret);
  return { on, since: on ? row!.totp_enabled_at : null, recoveryLeft: on ? row!.recovery_codes.length : 0, readable: on ? unseal(row!.totp_secret) !== null : true };
}

export const twoStepOn = async () => (await twoStepStatus()).on;

/** Step one of turning it on: a new secret, kept aside until a code from the app proves it was scanned. */
export async function beginEnrolment(): Promise<string> {
  const secret = newSecret();
  await write({ totp_pending: seal(secret) });
  return secret;
}

/** Step two: the first code from the app switches it on and returns ten recovery codes, shown once. */
export async function confirmEnrolment(code: string): Promise<string[] | null> {
  const row = await read();
  const secret = unseal(row?.totp_pending ?? null);
  if (!secret) return null;
  const step = matchCode(secret, code, 0);
  if (step === null) return null;
  const codes = newRecoveryCodes();
  await write({ totp_secret: seal(secret), totp_pending: null, totp_enabled_at: new Date().toISOString(), totp_last_step: step, recovery_codes: codes.map(hashRecoveryCode) });
  return codes;
}

/**
 * Checks a code from the app, or a recovery code (which is then used up).
 * Returns how it was accepted, or null.
 */
export async function checkSecondStep(input: string): Promise<"app" | "recovery" | null> {
  const row = await read();
  if (!row?.totp_enabled_at) return null;
  const typed = input.replace(/\s/g, "");
  if (/^\d{6}$/.test(typed)) {
    const secret = unseal(row.totp_secret);
    if (!secret) return null;
    const step = matchCode(secret, typed, row.totp_last_step);
    if (step === null) return null;
    await write({ totp_last_step: step });
    return "app";
  }
  const hash = hashRecoveryCode(typed);
  if (!row.recovery_codes.includes(hash)) return null;
  await write({ recovery_codes: row.recovery_codes.filter((h) => h !== hash) });
  return "recovery";
}

export async function newRecoverySet(): Promise<string[]> {
  const codes = newRecoveryCodes();
  await write({ recovery_codes: codes.map(hashRecoveryCode) });
  return codes;
}

export async function turnOff() {
  await write({ totp_secret: null, totp_pending: null, totp_enabled_at: null, totp_last_step: 0, recovery_codes: [] });
}
