/**
 * Sets the email and password you sign in to the CMS with: `npm run admin:password`.
 * Only one scrypt hash of the two is stored, in .env.local for this computer and in
 * the Vercel project for the live site. Neither is written down anywhere.
 */
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { askHidden, needTerminal, redeploy, saveHere, saveLive } from "./settings.mjs";

const NAME = "ADMIN_PASSWORD_HASH";
const localOnly = process.argv.includes("--local");

needTerminal("the password");

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const email = (await prompt.question("Email to sign in with: ")).trim().toLowerCase();
prompt.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("That doesn't look like an email address. Nothing was changed.");
  process.exit(1);
}
const password = (await askHidden("New password (10 characters or more): ")).normalize("NFKC");
if ([...password].length < 10) {
  console.error("That's shorter than 10 characters. Nothing was changed.");
  process.exit(1);
}
if ((await askHidden("Type it again: ")).normalize("NFKC") !== password) {
  console.error("The two didn't match. Nothing was changed.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = `scrypt-login:${salt.toString("hex")}:${scryptSync(`${email}\n${password}`, salt, 64).toString("hex")}`;

saveHere({ [NAME]: hash });
if (localOnly) process.exit(0);
saveLive({ [NAME]: hash });
redeploy();
console.log("Done. In about two minutes you can sign in at https://mehboobalam.vercel.app/admin");
