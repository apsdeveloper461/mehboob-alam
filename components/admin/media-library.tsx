"use client";

import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteMedia } from "@/app/admin/actions";
import type { MediaItem } from "@/lib/uploads";
import { DropZone } from "./media";

const size = (bytes: number) => (bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

export function MediaLibrary({ items }: { items: MediaItem[] }) {
  const router = useRouter();
  const [asking, setAsking] = useState("");
  const [note, setNote] = useState("");
  return (
    <>
      <DropZone accept="image/*,application/pdf" multiple onDone={() => router.refresh()} className="mb-6 rounded-md bg-paper p-4" />
      <p role="status" className="mb-4 font-semibold text-pomegranate empty:hidden">
        {note}
      </p>
      {items.length === 0 ? (
        <p className="rounded-lg bg-paper p-8">Nothing uploaded yet. Pictures you add to projects show up here too.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map((m) => (
            <li key={m.src} className="flex flex-col bg-paper">
              <a href={m.src} target="_blank" className="block">
                {m.src.endsWith(".pdf") ? (
                  <span className="flex aspect-[16/10] items-center justify-center bg-line">
                    <FileText aria-hidden="true" />
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.src} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
                )}
                <span className="block truncate px-3 pt-3 text-sm font-semibold">{m.src.slice(7)}</span>
              </a>
              <div className="flex flex-1 flex-wrap items-end justify-between gap-2 px-3 pb-3 text-sm text-ink-soft">
                <span>
                  {size(m.size)}. {m.usedIn.length ? `Used in ${m.usedIn.join(", ")}` : "Not used"}
                </span>
                {m.usedIn.length === 0 &&
                  (asking === m.src ? (
                    <span className="flex gap-3">
                      <button type="button" className="link" onClick={() => setAsking("")}>
                        Keep
                      </button>
                      <button
                        type="button"
                        className="link font-semibold text-pomegranate"
                        onClick={async () => {
                          const result = await deleteMedia(m.src);
                          setNote(result.ok ? "" : result.message);
                          setAsking("");
                        }}
                      >
                        Delete for good
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="link" onClick={() => setAsking(m.src)} aria-label={`Delete ${m.src.slice(7)}`}>
                      Delete
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
