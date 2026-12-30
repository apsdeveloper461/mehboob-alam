/**
 * Connects the sales CRM in the CMS to Supabase: `npm run admin:crm`.
 * Asks for the project's secret key, checks it reaches the CRM tables, and saves it in
 * .env.local for this computer and in the Vercel project for the live site. It also makes
 * the two secrets the Cal.com webhook and the daily keep-awake call are checked with.
 * Add --local to save for this computer only.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { askHidden, needTerminal, redeploy, root, saveHere, saveLive } from "./settings.mjs";

const SUPABASE_URL = "https://mpwiqqcublvukduaqyof.supabase.co";
const SITE = "https://mehboobalam.vercel.app";
const localOnly = process.argv.includes("--local");

needTerminal("the key");

console.log("In Supabase, open the project mehboob-alam, then Project Settings > API Keys,");
console.log("and copy a secret key. It starts with sb_secret_. It stays on the server only.\n");
const key = (await askHidden("Secret key: ")).trim();
if (key.startsWith("sb_publishable_")) {
  console.error("That's the publishable key. The CRM needs a secret key (sb_secret_...). Nothing was changed.");
  process.exit(1);
}
if (!/^sb_secret_[\w-]{10,}$/.test(key) && !/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) {
  console.error("That doesn't look like a Supabase secret key. Nothing was changed.");
  process.exit(1);
}

console.log("Checking the key reaches the CRM tables.");
const headers = { apikey: key, ...(key.startsWith("eyJ") && { Authorization: `Bearer ${key}` }) };
const check = await fetch(`${SUPABASE_URL}/rest/v1/crm_outreach?select=day&limit=1`, { headers }).catch(() => null);
if (!check?.ok) {
  console.error(`Supabase didn't accept it (${check ? check.status : "no answer"}). Check you copied the whole secret key of mehboob-alam. Nothing was changed.`);
  process.exit(1);
}

// Keeps secrets made before, so the Cal.com webhook doesn't need setting up again.
const saved = existsSync(path.join(root, ".env.local")) ? readFileSync(path.join(root, ".env.local"), "utf8") : "";
const kept = (name) => saved.match(new RegExp(`^${name}=(.+)$`, "m"))?.[1]?.trim();
const calSecret = kept("CAL_WEBHOOK_SECRET") ?? randomBytes(24).toString("hex");
const cronSecret = kept("CRON_SECRET") ?? randomBytes(24).toString("hex");

const values = { SUPABASE_URL, SUPABASE_SECRET_KEY: key, CAL_WEBHOOK_SECRET: calSecret, CRON_SECRET: cronSecret };
saveHere(values);
if (!localOnly) {
  saveLive(values);
  redeploy();
}

console.log(`
Done. Last step, in Cal.com (about a minute):
  1. Open https://app.cal.com/settings/developer/webhooks and choose New.
  2. Subscriber URL:  ${SITE}/hooks/cal
  3. Secret:          ${calSecret}
  4. Events: Booking created, Booking rescheduled, Booking cancelled. Leave the rest off.
  5. Save.
The secret is also kept in .env.local, so you can look it up later.`);
