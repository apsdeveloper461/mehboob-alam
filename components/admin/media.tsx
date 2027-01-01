"use client";

import { FileText, ImagePlus, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getMedia, upload } from "@/app/admin/actions";
import type { MediaItem } from "@/lib/uploads";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Field, useField } from "./form";

const MAX_EDGE = 2000;

/** Shrinks big photos and saves them as WebP before they leave the browser. */
async function prepare(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.type === "image/webp" && file.size < 600_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.86));
  // Browsers that can't write WebP hand back a PNG; the server turns that into WebP too.
  return blob ? new File([blob], file.name, { type: blob.type }) : file;
}

export async function sendFile(file: File): Promise<{ src: string } | { error: string }> {
  try {
    const ready = await prepare(file);
    if (ready.size > 4 * 1024 * 1024) return { error: `${file.name} is over 4 MB. Choose a smaller file.` };
    const form = new FormData();
    form.set("file", ready);
    return await upload(form);
  } catch {
    return { error: `${file.name} couldn't be read or uploaded. Try a JPG, PNG, WebP or PDF.` };
  }
}

/** A button and drop area that uploads one or more files. */
export function DropZone({ accept, multiple, onDone, children, className = "" }: { accept: string; multiple?: boolean; onDone: (srcs: string[]) => void; children?: React.ReactNode; className?: string }) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function take(list: FileList | null) {
    const files = [...(list ?? [])].slice(0, multiple ? 20 : 1);
    if (!files.length) return;
    setError("");
    setBusy(files.length);
    const done: string[] = [];
    for (const file of files) {
      const result = await sendFile(file);
      if ("src" in result) done.push(result.src);
      else setError(result.error);
      setBusy((n) => n - 1);
    }
    setBusy(0);
    if (done.length) onDone(done);
    if (input.current) input.current.value = "";
  }

  return (
    <div className={className}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files);
        }}
        className={`flex flex-wrap items-center gap-3 rounded-md border-2 border-dashed px-4 py-3 transition-colors ${over ? "border-cobalt bg-cobalt/5" : "border-[#a9b8d0]"}`}
      >
        <Button type="button" disabled={busy > 0} onClick={() => input.current?.click()} variant="outline">
          <Upload size={17} aria-hidden="true" />
          {busy > 0 ? `Uploading ${busy}` : multiple ? "Upload files" : "Upload a file"}
        </Button>
        <span className="text-sm text-ink-soft">or drop {multiple ? "them" : "it"} here</span>
        {children}
        <input ref={input} type="file" accept={accept} multiple={multiple} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => take(e.target.files)} />
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-sm font-semibold text-pomegranate">
          {error}
        </p>
      )}
    </div>
  );
}

function Library({ kind, onPick, onClose }: { kind: "image" | "pdf"; onPick: (src: string) => void; onClose: () => void }) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getMedia().then(
      (all) => setItems(all.filter((m) => m.src.endsWith(".pdf") === (kind === "pdf"))),
      () => setFailed(true),
    );
  }, [kind]);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>Uploaded files</DialogTitle>
        <DialogDescription>Choose one to use it here.</DialogDescription>
      </DialogHeader>
      {failed ? (
        <p>The files couldn&rsquo;t be loaded. Close this and try again.</p>
      ) : !items ? (
        <ul aria-busy="true" aria-label="Loading the files" className="grid grid-cols-2 gap-3 p-1 sm:grid-cols-3 md:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="flex flex-col gap-2">
              <Skeleton className="aspect-[16/10] w-full" />
              <Skeleton className="h-4 w-3/4" />
            </li>
          ))}
        </ul>
      ) : items.length === 0 ? (
        <p>Nothing uploaded yet. Close this and upload a file first.</p>
      ) : (
        <ul className="grid max-h-[65vh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3 md:grid-cols-4">
          {items.map((m) => (
            <li key={m.src}>
              <button type="button" onClick={() => onPick(m.src)} className="block w-full overflow-hidden rounded-md border bg-muted text-left text-sm hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                {kind === "pdf" ? (
                  <span className="flex aspect-[16/10] items-center justify-center">
                    <FileText />
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.src} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
                )}
                <span className="block truncate p-2">{m.src.slice(7)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      </DialogContent>
    </Dialog>
  );
}

/** One image or PDF: upload it, pick an earlier upload, or type an address. */
export function FileField({ path, label, hint, kind = "image", preview = "aspect-[16/10] w-64" }: { path: string; label: string; hint?: string; kind?: "image" | "pdf"; preview?: string }) {
  const [value, set, error] = useField(path);
  const [picking, setPicking] = useState(false);
  return (
    <Field label={label} hint={hint} error={error}>
      <div className="flex flex-wrap items-start gap-5">
        {kind === "image" &&
          (value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className={`${preview} max-w-full bg-line object-cover object-top`} />
          ) : (
            <span className={`${preview} flex max-w-full items-center justify-center bg-glaze text-ink-soft`}>
              <ImagePlus aria-hidden="true" />
            </span>
          ))}
        <div className="min-w-64 flex-1 space-y-2.5">
          <DropZone accept={kind === "pdf" ? "application/pdf" : "image/*"} onDone={([src]) => set(src)}>
            <Button type="button" variant="link" className="h-auto px-0" onClick={() => setPicking(true)}>
              Choose an earlier upload
            </Button>
            {value && (
              <Button type="button" variant="link" className="h-auto px-0" onClick={() => set("")}>
                Remove
              </Button>
            )}
          </DropZone>
          <Input aria-label={`${label} address`} value={value} onChange={(e) => set(e.target.value)} aria-invalid={Boolean(error) || undefined} placeholder="or paste an address" />
        </div>
      </div>
      {picking && (
        <Library
          kind={kind}
          onClose={() => setPicking(false)}
          onPick={(src) => {
            set(src);
            setPicking(false);
          }}
        />
      )}
    </Field>
  );
}
