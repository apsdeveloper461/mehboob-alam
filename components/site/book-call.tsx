"use client";

import { BOOKING_URL, CAL_LINK, CALL_MINUTES } from "@/lib/offer";
import { calendar, pageTheme } from "./cal";
import { Roll } from "./roll";

/** How long to wait for Cal.com's script before sending the visitor to the booking page itself. */
const PATIENCE = 6000;

async function openCalendar() {
  const cal = await Promise.race([
    calendar(),
    new Promise<never>((_, fail) => setTimeout(() => fail(new Error("Cal.com did not load")), PATIENCE)),
  ]);
  cal("modal", { calLink: CAL_LINK, config: { layout: "month_view", theme: pageTheme() } });
}

/**
 * Opens the Cal.com calendar over the page. A link underneath, so a new tab, a blocked script
 * or no JavaScript still reaches the booking page.
 */
export function BookCall({
  className = "btn btn-solid",
  short = false,
  plain = false,
  onClick,
}: {
  className?: string;
  short?: boolean;
  /** Text only, for the menu, without the rolling label of the buttons. */
  plain?: boolean;
  onClick?: () => void;
}) {
  const label = short ? "Book a call" : `Book a free ${CALL_MINUTES}-minute call`;
  return (
    <a
      href={BOOKING_URL}
      target="_blank"
      rel="noopener"
      {...(!plain && { "data-magnet": true })}
      className={className}
      // Fetching the script while the pointer is on its way makes the calendar open at once.
      onPointerEnter={() => void calendar().catch(() => {})}
      onFocus={() => void calendar().catch(() => {})}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        onClick?.();
        openCalendar().catch(() => window.location.assign(BOOKING_URL));
      }}
    >
      {plain ? label : <Roll>{label}</Roll>}
    </a>
  );
}
