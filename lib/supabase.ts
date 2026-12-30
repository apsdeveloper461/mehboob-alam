import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The one Supabase project behind the site (mehboob-alam): CMS content, messages,
 * uploads and the CRM. Only ever used on the server, with the secret key set by
 * `npm run admin:crm`. The key never reaches the browser.
 */
const settings = () => ({ url: process.env.SUPABASE_URL ?? "", key: process.env.SUPABASE_SECRET_KEY ?? "" });

export const supabaseConnected = () => Boolean(settings().url && settings().key);

let client: SupabaseClient | null = null;

export function supabase() {
  if (!supabaseConnected()) throw new Error("Supabase isn't connected. Run npm run admin:crm.");
  client ??= createClient(settings().url, settings().key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Next.js would otherwise cache these reads; the CMS decides itself what to cache.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  return client;
}
