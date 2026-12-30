/**
 * Turns on the CRM's agents: `npm run admin:agents`.
 * Asks for an Anthropic API key (Claude Console → API keys), checks it with a
 * free call, saves it in .env.local and in Vercel, and redeploys.
 * Add --local to save for this computer only.
 */
import { askHidden, needTerminal, redeploy, saveHere, saveLive } from "./settings.mjs";

const SITE = "https://mehboobalam.vercel.app";
const localOnly = process.argv.includes("--local");
needTerminal("the key");

console.log("In the Claude Console (platform.claude.com), open API keys and create a key for this site.");
console.log("Set a monthly spend limit there too.");
const key = (await askHidden("Anthropic API key: ")).trim();
if (!/^sk-ant-[\w-]{20,}$/.test(key)) {
  console.error("That doesn't look like an Anthropic key (it starts with sk-ant-). Nothing was changed.");
  process.exit(1);
}
// Listing models costs nothing and proves the key works.
const check = await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } }).catch(() => null);
if (!check?.ok) {
  console.error(`Anthropic didn't accept the key (${check ? check.status : "no answer"}). Nothing was changed.`);
  process.exit(1);
}

saveHere({ ANTHROPIC_API_KEY: key });
if (!localOnly) {
  saveLive({ ANTHROPIC_API_KEY: key });
  redeploy();
}
console.log(`\nDone. Open ${SITE}/admin/crm/email: the ANTHROPIC_API_KEY line should say Ready.`);
