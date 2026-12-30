import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { crmConnected } from "@/lib/crm/db";
import { unsubscribe } from "@/lib/crm/email";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

async function confirm(form: FormData) {
  "use server";
  const token = String(form.get("token") ?? "");
  const done = crmConnected() && (await unsubscribe(token));
  redirect(`/unsubscribe/${encodeURIComponent(token)}?${done ? "done=1" : "missing=1"}`);
}

export default async function UnsubscribePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string; missing?: string }> }) {
  const { token } = await params;
  const { done, missing } = await searchParams;
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center px-6 py-16">
      <h1 className="display-sm text-4xl">{done ? "You're unsubscribed" : "Unsubscribe"}</h1>
      {done ? (
        <p className="mt-4 text-lg">You won&rsquo;t get any more emails from Mehboob Alam. Sorry for the bother.</p>
      ) : missing ? (
        <p className="mt-4 text-lg">This link isn&rsquo;t valid any more. Reply to the email with &ldquo;unsubscribe&rdquo; and you&rsquo;ll be taken off the list by hand.</p>
      ) : (
        <>
          <p className="mt-4 text-lg">Stop all emails from Mehboob Alam to this address?</p>
          <form action={confirm} className="mt-8">
            <input type="hidden" name="token" value={token} />
            <button className="btn btn-solid min-h-11">Unsubscribe</button>
          </form>
        </>
      )}
    </main>
  );
}
