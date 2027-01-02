"use client";

import { useState, useTransition } from "react";
import { CircleCheckIcon } from "lucide-react";
import { saysPaidAction } from "@/app/actions/invoice";

/** The client's "I've paid" button. It only tells me; the invoice says Paid once I've checked. */
export function SaysPaid({ token, ink, line, rounded }: { token: string; ink: string; line: string; rounded: boolean }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (done)
    return (
      <p role="status" className="font-semibold">
        Thank you. I&apos;ll check it arrived and send your receipt.
      </p>
    );
  return (
    <div className="flex flex-col items-start gap-3">
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() =>
          start(async () => {
            const result = await saysPaidAction(token);
            if (result.ok) setDone(true);
            else setError(result.message ?? "That didn't work. Please reply to my email instead.");
          })
        }
        className={`inline-flex min-h-12 items-center gap-2 border-2 px-6 text-lg font-bold disabled:opacity-60 ${rounded ? "rounded-xl" : "rounded-sm"}`}
        style={{ borderColor: ink, color: ink }}
      >
        <CircleCheckIcon className="size-5" aria-hidden="true" />
        {pending ? "Sending" : "I've paid"}
      </button>
      {error && (
        <p role="alert" className="border-l-4 pl-3" style={{ borderColor: line }}>
          {error}
        </p>
      )}
    </div>
  );
}
