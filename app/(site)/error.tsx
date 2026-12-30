"use client";

import { ErrorState } from "@/components/blocks/error-state";

/** A public page that fails: the header and footer stay, with a way to try again. */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="shell py-20 md:py-28">
      <title>Something went wrong</title>
      <ErrorState
        error={error}
        retry={retry}
        title="This page didn't load"
        description="Something went wrong on my side. Try again, or have a look at the work while I fix it."
        home={{ href: "/work", label: "See all work" }}
        className="min-h-96 bg-card"
      />
    </div>
  );
}
