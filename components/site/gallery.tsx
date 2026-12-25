"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type Shot = { src: string; alt: string };

const isPhone = (s: Shot) => /(^|[/-])mobile[^/]*$/.test(s.src);

/** Screenshots, with a full-screen viewer that works by click, arrow keys or swipe. */
export function Gallery({ shots }: { shots: Shot[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const startX = useRef(0);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);

  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + shots.length) % shots.length));
  const shot = open === null ? null : shots[open];

  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 md:gap-8">
        {shots.map((s, i) => (
          <li key={s.src} className={i === 0 || isPhone(s) ? "sm:col-span-2" : ""}>
            <button type="button" onClick={() => setOpen(i)} className="group block w-full text-left">
              <span
                className={`relative block overflow-hidden bg-line ${isPhone(s) ? "mx-auto aspect-[390/844] max-w-72 rounded-3xl" : "aspect-[16/10]"}`}
              >
                <Image
                  src={s.src}
                  alt={s.alt}
                  fill
                  sizes={isPhone(s) ? "18rem" : i === 0 ? "(max-width: 1376px) 92vw, 1200px" : "(max-width: 640px) 92vw, 44vw"}
                  className="object-cover object-left-top transition-transform duration-700 ease-glide group-hover:scale-[1.02]"
                />
              </span>
              <span className={`mt-3 block text-base text-ink-soft ${isPhone(s) ? "text-center" : ""}`}>{s.alt}</span>
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label="Screenshot viewer"
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        onPointerDown={(e) => (startX.current = e.clientX)}
        onPointerUp={(e) => {
          const moved = e.clientX - startX.current;
          if (Math.abs(moved) > 60) step(moved < 0 ? 1 : -1);
        }}
        className="m-auto h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-night/92"
      >
        {shot && (
          <div className="pointer-events-none flex h-full flex-col gap-4 p-4 text-white md:p-8">
            <div className="relative min-h-0 flex-1">
              <Image key={shot.src} src={shot.src} alt={shot.alt} fill sizes="100vw" className="object-contain" draggable={false} />
            </div>
            <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1">{shot.alt}</p>
              <div className="flex gap-2">
                {shots.length > 1 && (
                  <>
                    <button type="button" className="min-h-11 rounded-md bg-white/15 px-4 font-semibold hover:bg-white/25" onClick={() => step(-1)}>
                      Previous
                    </button>
                    <button type="button" className="min-h-11 rounded-md bg-white/15 px-4 font-semibold hover:bg-white/25" onClick={() => step(1)}>
                      Next
                    </button>
                  </>
                )}
                <button type="button" className="min-h-11 rounded-md bg-white px-4 font-semibold text-ink" onClick={() => setOpen(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
