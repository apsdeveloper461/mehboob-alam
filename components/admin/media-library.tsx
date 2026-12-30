"use client";

import { FileText, Images } from "lucide-react";
import { EmptyState } from "@/components/blocks/page";
import { useRouter } from "next/navigation";
import { deleteMedia } from "@/app/admin/actions";
import { ConfirmDialog } from "@/components/blocks/actions";
import { Button } from "@/components/ui/button";
import type { MediaItem } from "@/lib/uploads";
import { DropZone } from "./media";

const size = (bytes: number) => (bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

export function MediaLibrary({ items }: { items: MediaItem[] }) {
  const router = useRouter();
  return (
    <>
      <DropZone accept="image/*,application/pdf" multiple onDone={() => router.refresh()} className="mb-6 rounded-md bg-paper p-4" />
      {items.length === 0 ? (
        <EmptyState icon={Images} title="Nothing uploaded yet" description="Drop files above. Pictures you add to projects show up here too." />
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
                {m.usedIn.length === 0 && (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="sm" className="text-destructive" aria-label={`Delete ${m.src.slice(7)}`}>
                        Delete
                      </Button>
                    }
                    title={`Delete ${m.src.slice(7)}?`}
                    description="Nothing on the site uses it. It's removed for good."
                    confirmLabel="Delete file"
                    onConfirm={() => deleteMedia(m.src)}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
