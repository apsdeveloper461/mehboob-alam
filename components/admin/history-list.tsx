"use client";

import { useState, useTransition } from "react";
import { restoreVersion } from "@/app/admin/actions";
import { formatStamp } from "@/lib/site";

export function HistoryList({ versions }: { versions: { version: number; savedAt: string }[] }) {
  const [asking, setAsking] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, run] = useTransition();
  if (versions.length === 0) return <p className="rounded-lg bg-paper p-8">No earlier versions yet. They start with your first save.</p>;
  return (
    <>
      <p role="status" className="mb-4 font-semibold empty:hidden">
        {busy ? "Going back" : note}
      </p>
      <ul className="divide-y divide-line rounded-lg bg-paper px-5 md:px-7">
        {versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <span>
              As it was until{" "}
              <strong className="font-semibold">
                {formatStamp(v.savedAt)}
              </strong>
            </span>
            {asking === v.version ? (
              <span className="flex flex-wrap items-center gap-4">
                <button type="button" className="link" onClick={() => setAsking(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="btn btn-solid min-h-10 py-1.5"
                  onClick={() =>
                    run(async () => {
                      const result = await restoreVersion(v.version);
                      setNote(result.ok ? "Done. The site shows that version now." : result.message);
                      setAsking(null);
                    })
                  }
                >
                  Go back to this version
                </button>
              </span>
            ) : (
              <button type="button" className="link font-semibold" onClick={() => setAsking(v.version)}>
                Restore
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
