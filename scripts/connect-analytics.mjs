/**
 * Lets the Analytics page in the CMS read this project's numbers: `npm run admin:analytics`.
 * It asks for a Vercel token, checks that it works, and saves it in .env.local for this
 * computer and in the Vercel project for the live site.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { askHidden, needTerminal, redeploy, root, saveHere, saveLive } from "./settings.mjs";

const localOnly = process.argv.includes("--local");
needTerminal("the token");

const linkFile = path.join(root, ".vercel", "project.json");
if (!existsSync(linkFile)) {
  console.error('This folder isn\'t linked to Vercel yet. Run "npx vercel link", then run this again.');
  process.exit(1);
}
const { projectId, orgId, projectName } = JSON.parse(readFileSync(linkFile, "utf8"));
const team = orgId.startsWith("team_") ? orgId : "";

console.log(`Make a token at https://vercel.com/account/settings/tokens
Under Scope, choose your team and then only the project "${projectName}".
`);
const token = (await askHidden("Paste the token (it stays hidden): ")).trim();
if (!/^[\w-]{20,}$/.test(token)) {
  console.error("That doesn't look like a Vercel token. Nothing was changed.");
  process.exit(1);
}

const now = Date.now();
const search = new URLSearchParams({ projectId, by: "day", since: new Date(now - 86_400_000).toISOString(), until: new Date(now).toISOString(), ...(team && { teamId: team }) });
const answer = await fetch(`https://api.vercel.com/v1/query/web-analytics/visits/aggregate?${search}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
if (!answer?.ok) {
  const reason = await answer?.json().catch(() => null);
  console.error(`Vercel didn't accept that token${reason?.error?.message ? `: ${reason.error.message}` : ". Check your connection and try again."}\nNothing was changed.`);
  process.exit(1);
}
console.log("The token works.");

const values = { ANALYTICS_TOKEN: token, ANALYTICS_PROJECT_ID: projectId, ...(team && { ANALYTICS_TEAM_ID: team }) };
saveHere(values);
if (localOnly) process.exit(0);
saveLive(values);
redeploy();
console.log("Done. In about two minutes your numbers are at https://mehboobalam.vercel.app/admin/analytics");
