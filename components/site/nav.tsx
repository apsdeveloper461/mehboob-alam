"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StarMark } from "./star-mark";

const LINKS = [
  { href: "/work", label: "Work" },
  { href: "/#experience", label: "Experience" },
  { href: "/#skills", label: "Skills" },
  { href: "/#about", label: "About" },
];

export function Nav({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const outside = (e: PointerEvent) => !header.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  return (
    <header ref={header} className="sticky top-0 z-50 bg-glaze/92 backdrop-blur-md">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-10 focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <div className="shell flex h-18 items-center justify-between gap-6">
        <Link href="/" className="group flex items-center gap-2.5 text-lg font-bold" onClick={() => setOpen(false)}>
          <StarMark className="size-7 text-cobalt transition-transform duration-700 ease-glide group-hover:rotate-90" />
          {name}
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname.startsWith(l.href) ? "page" : undefined}
              className="border-b-2 border-transparent py-1 font-medium transition-colors hover:border-line aria-[current]:border-cobalt"
            >
              {l.label}
            </Link>
          ))}
          <Link href="/#contact" className="btn btn-solid min-h-11 py-2">
            Contact me
          </Link>
        </nav>
        <button
          type="button"
          className="-mr-2 flex size-11 items-center justify-center md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          <span className="relative block h-3.5 w-6" aria-hidden="true">
            <span className={`absolute inset-x-0 h-[3px] bg-ink transition-all duration-300 ${open ? "top-1.5 rotate-45" : "top-0"}`} />
            <span className={`absolute inset-x-0 h-[3px] bg-ink transition-all duration-300 ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
          </span>
        </button>
      </div>
      <nav id="mobile-menu" aria-label="Main" hidden={!open} className="shell border-t border-line pb-6 md:hidden">
        {[...LINKS, { href: "/#contact", label: "Contact me" }].map((l) => (
          <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="display-sm block border-b border-line py-4 text-2xl">
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
