"use client";

import { ErrorState } from "@/components/blocks/error-state";

/** An admin page that fails keeps the sidebar, so you can go elsewhere or try again. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorState
      error={error}
      retry={retry}
      description="It may be Supabase or Vercel not answering just now. Your saved work is safe. Try again, or go back to the overview."
      home={{ href: "/admin", label: "Back to the overview" }}
      className="min-h-96"
    />
  );
}
