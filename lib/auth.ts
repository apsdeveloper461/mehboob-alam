import "server-only";
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE = "portfolio_admin";
const SESSION_DAYS = 14;

/** Set with `npm run admin:password`. Format: scrypt:<salt hex>:<hash hex> */
const passwordHash = () => process.env.ADMIN_PASSWORD_HASH ?? "";

export const passwordIsSet = () => /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/.test(passwordHash());

export function verifyPassword(password: string): boolean {
  if (!passwordIsSet()) return false;
  const [, salt, hash] = passwordHash().split(":");
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password.normalize("NFKC"), Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(actual, expected);
}

/** Sessions are signed with a key made from the password hash, so a new password signs out every device. */
function sign(value: string) {
  const key = createHmac("sha256", passwordHash()).update("portfolio-session-v1").digest();
  return createHmac("sha256", key).update(value).digest("hex");
}

export async function startSession() {
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  const value = String(expires);
  (await cookies()).set(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    expires: new Date(expires),
  });
}

export async function endSession() {
  (await cookies()).set(COOKIE, "", { path: "/admin", maxAge: 0 });
}

export async function isAdmin(): Promise<boolean> {
  if (!passwordIsSet()) return false;
  const raw = (await cookies()).get(COOKIE)?.value ?? "";
  const [value, signature] = raw.split(".");
  if (!value || !signature || !/^\d+$/.test(value) || !/^[0-9a-f]{64}$/.test(signature)) return false;
  if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(value), "hex"))) return false;
  return Number(value) > Date.now();
}

/** Call at the top of every admin page and action. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}
