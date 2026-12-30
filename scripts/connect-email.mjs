/**
 * Connects CRM email to Resend: `npm run admin:email`.
 * Asks for the Resend API key, the address mail goes out from, and the webhook's
 * signing secret; checks the key works; saves them in .env.local and in Vercel;
 * gives GitHub the CRON_SECRET the hourly automation is checked with; redeploys.
 * Add --local to save for this computer only.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { askHidden, needTerminal, redeploy, root, saveHere, saveLive } from "./settings.mjs";

const SITE = "https://mehboobalam.vercel.app";
const REPO = "apsdeveloper461/mehboob-alam";
const localOnly = process.argv.includes("--local");
needTerminal("the keys");

console.log("1. In Resend, open API Keys and create a key with Sending access (it starts with re_).");
const apiKey = (await askHidden("Resend API key: ")).trim();
if (!/^re_[\w-]{10,}$/.test(apiKey)) {
  console.error("That doesn't look like a Resend key. Nothing was changed.");
  process.exit(1);
}

const check = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${apiKey}` } }).catch(() => null);
let domains = [];
if (check?.ok) domains = (await check.json()).data ?? [];
else if (check?.status !== 401 || !(await check.text()).includes("restricted")) {
  console.error(`Resend didn't accept the key (${check ? check.status : "no answer"}). Nothing was changed.`);
  process.exit(1);
}
const verified = domains.filter((d) => d.status === "verified").map((d) => d.name);
if (domains.length) console.log(`Domains on this account: ${domains.map((d) => `${d.name} (${d.status})`).join(", ")}`);

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log("\n2. Who the mail is from. Use your outreach subdomain, e.g. Mehboob Alam <mehboob@hello.yourdomain.dev>");
const from = (await rl.question("From: ")).trim();
rl.close();
const address = (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(address)) {
  console.error("That address doesn't look right. Nothing was changed.");
  process.exit(1);
}
const domain = address.split("@")[1];
if (domains.length && !verified.includes(domain)) console.log(`Note: ${domain} isn't verified in Resend yet. Mail won't send until it is.`);

console.log(`\n3. In Resend, open Webhooks, add ${SITE}/hooks/resend with the events`);
console.log("   email.received, email.delivered, email.bounced, email.complained, email.failed,");
console.log("   then copy its signing secret (it starts with whsec_). Press Enter to skip for now.");
const webhookSecret = (await askHidden("Signing secret: ")).trim();
if (webhookSecret && !/^whsec_[A-Za-z0-9+/=]{10,}$/.test(webhookSecret)) {
  console.error("That doesn't look like a signing secret. Nothing was changed.");
  process.exit(1);
}

const values = { RESEND_API_KEY: apiKey, MAIL_FROM: from.includes("<") ? from : address, ...(webhookSecret && { RESEND_WEBHOOK_SECRET: webhookSecret }) };
saveHere(values);
if (!localOnly) {
  saveLive(values);
  // GitHub runs the hourly pass and has to send the same CRON_SECRET the site checks.
  const saved = existsSync(path.join(root, ".env.local")) ? readFileSync(path.join(root, ".env.local"), "utf8") : "";
  const cron = saved.match(/^CRON_SECRET=(.+)$/m)?.[1]?.trim();
  if (cron) {
    const gh = spawnSync("gh", ["secret", "set", "CRON_SECRET", "--repo", REPO], { input: cron, stdio: ["pipe", "inherit", "inherit"], shell: process.platform === "win32" });
    console.log(gh.status === 0 ? "GitHub has the CRON_SECRET for the hourly automation." : "Couldn't give GitHub the CRON_SECRET. Run: gh secret set CRON_SECRET --repo " + REPO);
  } else console.log("No CRON_SECRET in .env.local yet. Run npm run admin:crm first, then this again.");
  redeploy();
}
console.log(`\nDone. Open ${SITE}/admin/crm/email to check the set-up and the domain records.`);
