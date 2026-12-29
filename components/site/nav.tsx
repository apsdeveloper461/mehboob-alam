"use client";

import { motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookCall } from "./book-call";
import { Roll } from "./roll";
import { StarMark } from "./star-mark";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/work", label: "Work" },
  { href: "/#skills", label: "Skills" },
  { href: "/#experience", label: "Experience" },
  { href: "/#services", label: "Services" },
  { href: "/#about", label: "About" },
  { href: "/hire", label: "Prices" },
];

const MENU_ITEM = "display block border-b border-line py-[clamp(0.7rem,2.2vh,1.1rem)] text-[clamp(1.6rem,5vh,2.4rem)]";

export function Nav({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const [away, setAway] = useState(false);
  const [section, setSection] = useState("");
  const [hovered, setHovered] = useState<string | null>(null);
  const pathname = usePathname();
  const header = useRef<HTMLElement>(null);
  const { scrollY } = useScroll();

  // Out of the way while reading down, back as soon as the page moves up.
  useMotionValueEvent(scrollY, "change", (y) => {
    const by = y - (scrollY.getPrevious() ?? 0);
    if (y < 240) setAway(false);
    else if (Math.abs(by) > 3) setAway(by > 0);
  });

  useEffect(() => {
    if (pathname !== "/") return;
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const href = `/#${e.target.id}`;
          if (e.isIntersecting) setSection(href);
          else setSection((s) => (s === href ? "" : s));
        }
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    document.querySelectorAll("main section[id]").forEach((s) => watcher.observe(s));
    return () => watcher.disconnect();
  }, [pathname]);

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

  const here = pathname.startsWith("/work") ? "/work" : pathname === "/hire" ? "/hire" : pathname === "/" ? (section === "/#work" ? "/work" : section) : "";
  const marked = hovered ?? here;

  return (
    <header
      ref={header}
      className={`site-header sticky top-0 z-50 bg-glaze/90 backdrop-blur-md transition-transform duration-500 ease-glide focus-within:translate-y-0 ${away && !open ? "-translate-y-full" : ""}`}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-10 focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-invert"
      >
        Skip to content
      </a>
      <div className="shell flex h-16 items-center justify-between gap-4 lg:h-18 lg:gap-6">
        <Link href="/" className="group flex min-h-11 items-center gap-2.5 whitespace-nowrap text-lg font-bold" onClick={() => setOpen(false)}>
          <StarMark className="size-7 text-cobalt transition-transform duration-700 ease-glide group-hover:rotate-180" />
          {name}
        </Link>
        <div className="flex items-center gap-1.5">
          <nav aria-label="Main" className="hidden items-center lg:flex" onPointerLeave={() => setHovered(null)}>
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={here === l.href ? (l.href.includes("#") ? "location" : "page") : undefined}
                onPointerEnter={() => setHovered(l.href)}
                className="roll-host relative px-3.5 py-2 font-medium xl:px-4"
              >
                {marked === l.href && (
                  <motion.span
                    layoutId="nav-mark"
                    className="absolute inset-0 -z-10 rounded-full bg-line/60"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Roll>{l.label}</Roll>
              </Link>
            ))}
          </nav>
          <ThemeToggle />
          <Link href="/#contact" data-magnet className="btn btn-line ml-2 hidden min-h-11 py-2 xl:inline-flex">
            <Roll>Contact me</Roll>
          </Link>
          <BookCall short className="btn btn-solid ml-2 hidden min-h-11 whitespace-nowrap py-2 sm:inline-flex" />

          <button
            type="button"
            className="-mr-2 flex size-11 items-center justify-center lg:hidden"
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
      </div>
      <nav id="mobile-menu" aria-label="Main" hidden={!open} className="shell h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain bg-glaze pb-8 pt-2 lg:hidden">
        {[...LINKS, { href: "/#contact", label: "Contact me" }].map((l, i) => (
          <Link
            key={l.href}
            href={l.href}
            onClick={() => setOpen(false)}
            className={`menu-link ${MENU_ITEM}`}
            style={{ "--i": i } as React.CSSProperties}
          >
            {l.label}
          </Link>
        ))}
        <div className="menu-link" style={{ "--i": LINKS.length + 1 } as React.CSSProperties}>
          <BookCall plain className={MENU_ITEM} onClick={() => setOpen(false)} />
        </div>
      </nav>
    </header>
  );
}
