"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { isPhoneShot } from "@/lib/projects";

type Shot = { src: string; alt: string };

const isPhone = (s: Shot) => isPhoneShot(s.src);

/** Screenshots, with a full-screen viewer that works by click, arrow keys or swipe. */
export function Gallery({ shots, lead = true }: { shots: Shot[]; /** Let the first picture run the full width. */ lead?: boolean }) {
  const wide = shots.filter((s) => !isPhone(s));
  const phones = shots.filter(isPhone);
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
      {wide.length > 0 && (
        <ul className="grid items-start gap-x-6 gap-y-9 sm:grid-cols-2 md:gap-x-10 md:gap-y-12">
          {wide.map((s, i) => {
            // One picture alone, or an odd one out, takes the full width.
            const full = wide.length === 1 || (lead && i === 0 && wide.length % 2 === 1);
            return (
              <li key={s.src} className={full && lead ? "sm:col-span-2" : ""} data-reveal={full ? "tip" : i % 2 ? "right" : "left"}>
                <button type="button" onClick={() => setOpen(shots.indexOf(s))} className="group block w-full text-left" data-cursor="View larger">
                  <span className="relative block aspect-[16/10] overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--color-line)]">
                    <span className="settle absolute inset-0">
                    <Image
                      src={s.src}
                      alt={s.alt}
                      fill
                      quality={90}
                      sizes={full && lead ? "(max-width: 1376px) 92vw, 1264px" : "(max-width: 640px) 92vw, 44vw"}
                      className="pan object-cover object-top"
                    />
                    </span>
                  </span>
                  <span aria-hidden="true" className="mt-3.5 block text-base text-ink-soft">{s.alt}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {phones.length > 0 && (
        <ul className={`flex gap-x-6 gap-y-10 max-sm:-mx-5 max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:px-[calc(50vw-7.5rem)] max-sm:pb-10 max-sm:pt-4 sm:flex-wrap sm:justify-center sm:gap-x-10 md:gap-x-16 ${wide.length ? "mt-14" : ""}`}>
          {phones.map((s, i) => (
            <li key={s.src} className="w-60 shrink-0 snap-center md:w-72" data-reveal="tip" style={{ "--i": i } as CSSProperties}>
              <button type="button" onClick={() => setOpen(shots.indexOf(s))} className="group block w-full" data-cursor="View larger">
                <span className="relative block aspect-[390/844] overflow-hidden rounded-[2.2rem] border-[7px] border-night bg-line shadow-[0_2rem_4rem_rgb(var(--shade)/0.28)] transition-transform duration-700 ease-glide group-hover:-translate-y-3 group-hover:rotate-[-1.5deg]">
                  <Image src={s.src} alt={s.alt} fill quality={90} sizes="18rem" className="object-cover object-top" />
                </span>
                <span aria-hidden="true" className="mt-4 block text-center text-base text-ink-soft">{s.alt}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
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
              <Image key={shot.src} src={shot.src} alt={shot.alt} fill quality={90} sizes="100vw" className="object-contain" draggable={false} />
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
                <button type="button" className="min-h-11 rounded-md bg-white px-4 font-semibold text-night" onClick={() => setOpen(null)}>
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
