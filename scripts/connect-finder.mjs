/**
 * Turns on the lead finder: `npm run admin:finder`.
 * Asks for a Google Maps Platform API key with "Places API (New)" turned on,
 * checks it with a free search (asking only for place IDs costs nothing),
 * saves it in .env.local and in Vercel, and redeploys.
 * Add --local to save for this computer only.
 */
import { askHidden, needTerminal, redeploy, saveHere, saveLive } from "./settings.mjs";

const SITE = "https://mehboobalam.vercel.app";
const localOnly = process.argv.includes("--local");
needTerminal("the key");

console.log("In the Google Cloud console: turn on billing, turn on Places API (New), then create an API key under Credentials.");
console.log("Restrict the key to Places API (New), and set a budget alert under Billing.");
const key = (await askHidden("Google API key: ")).trim();
if (!/^AIza[\w-]{30,}$/.test(key)) {
  console.error("That doesn't look like a Google API key (it starts with AIza). Nothing was changed.");
  process.exit(1);
}
// A search that asks only for place IDs is free, and proves the key and the API work.
const check = await fetch("https://places.googleapis.com/v1/places:searchText", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.id" },
  body: JSON.stringify({ textQuery: "cafe in London", pageSize: 1 }),
}).catch(() => null);
if (!check?.ok) {
  const said = check ? ((await check.json().catch(() => null))?.error?.message ?? "") : "";
  console.error(`Google didn't accept the key (${check ? check.status : "no answer"}). ${said}`.trim());
  console.error('Check that "Places API (New)" is turned on and billing is set up. Nothing was changed.');
  process.exit(1);
}

saveHere({ GOOGLE_PLACES_API_KEY: key });
if (!localOnly) {
  saveLive({ GOOGLE_PLACES_API_KEY: key });
  redeploy();
}
console.log(`\nDone. Open ${SITE}/admin/crm/finder to search.`);
