"use client";

import Cal from "@calcom/embed-react";
import { useEffect, useState } from "react";
import { CalendarSkeleton } from "@/components/blocks/skeletons";
import { BOOKING_URL, CAL_LINK } from "@/lib/offer";
import { CAL_NS, calendar, pageTheme, watchTheme, type CalTheme } from "./cal";

/** How long to wait for Cal.com before offering its own page as well. */
const SLOW = 12_000;

/**
 * The booking calendar inside the page, in the site's colours, following its
 * light/dark switch. A calendar-shaped skeleton holds its place until Cal.com
 * says the calendar is ready, so the page doesn't jump when it arrives.
 */
export function CalInline() {
  const [theme, setTheme] = useState<CalTheme | null>(null);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let live = true;
    const start = pageTheme();
    setTheme(start);
    calendar(start)
      // Cal.com says "ready" a moment before it has drawn the days, so wait a beat before showing it.
      .then((cal) => cal("on", { action: "linkReady", callback: () => setTimeout(() => live && setReady(true), 600) }))
      .catch(() => live && setSlow(true));
    const timer = setTimeout(() => live && setSlow(true), SLOW);
    const stop = watchTheme((next) => {
      setTheme(next);
      calendar(next).catch(() => {});
    });
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, []);

  return (
    <div className="relative min-h-[38rem] overflow-hidden rounded-xl border border-line bg-paper">
      {theme && (
        // Cal.com reads the theme only when its calendar starts, so a new theme draws a new calendar.
        <Cal
          key={theme}
          namespace={CAL_NS}
          calLink={CAL_LINK}
          config={{ layout: "month_view", theme }}
          style={{ width: "100%", height: "100%", overflow: "auto" }}
          className={ready ? "opacity-100 transition-opacity duration-300 motion-reduce:transition-none" : "opacity-0"}
        />
      )}
      {!ready && (
        <div className="absolute inset-0 flex flex-col bg-paper">
          <CalendarSkeleton className="flex-1" />
          {slow && (
            <p className="px-6 pb-6 text-base text-ink-soft">
              Taking a while?{" "}
              <a className="link" href={BOOKING_URL} target="_blank" rel="noopener">
                Pick a time on Cal.com
              </a>
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
