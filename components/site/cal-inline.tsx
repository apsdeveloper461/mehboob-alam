"use client";

import Cal from "@calcom/embed-react";
import { useEffect, useState } from "react";
import { BOOKING_URL, CAL_LINK } from "@/lib/offer";
import { CAL_NS, calendar, pageTheme, watchTheme, type CalTheme } from "./cal";

/** The booking calendar inside the page, in the site's colours, following its light/dark switch. */
export function CalInline() {
  const [theme, setTheme] = useState<CalTheme | null>(null);

  useEffect(() => {
    const start = pageTheme();
    setTheme(start);
    calendar(start).catch(() => {});
    return watchTheme((next) => {
      setTheme(next);
      calendar(next).catch(() => {});
    });
  }, []);

  return (
    <div className="min-h-[38rem] overflow-hidden rounded-xl border border-line bg-paper">
      {theme ? (
        // Cal.com reads the theme only when its calendar starts, so a new theme draws a new calendar.
        <Cal key={theme} namespace={CAL_NS} calLink={CAL_LINK} config={{ layout: "month_view", theme }} style={{ width: "100%", height: "100%", overflow: "auto" }} />
      ) : (
        <p className="p-8 text-lg">
          Loading the calendar. If it doesn&apos;t appear,{" "}
          <a className="link" href={BOOKING_URL} target="_blank" rel="noopener">
            pick a time on Cal.com
          </a>
          .
        </p>
      )}
    </div>
  );
}
