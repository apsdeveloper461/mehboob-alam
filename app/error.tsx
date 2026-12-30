"use client";

import { ErrorState } from "@/components/blocks/error-state";

/** For pages outside the site and the admin panel: proposals, unsubscribe, sign-in. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl items-center px-5 py-16">
      <title>Something went wrong</title>
      <ErrorState error={error} retry={retry} description="Something went wrong on my side. Try again in a moment." home={{ href: "/", label: "Go to the home page" }} className="w-full bg-card" />
    </main>
  );
}
