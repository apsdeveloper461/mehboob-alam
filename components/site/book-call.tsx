import Link from "next/link";
import { BOOKING_URL, CALL_MINUTES } from "@/lib/offer";
import { Roll } from "./roll";

/** Where "book a call" leads: the booking page once there is one, until then the contact form on this page. */
export const BOOKING_HREF = BOOKING_URL || "#contact";

/** Opens the booking page in a new tab, or scrolls to the contact form while there is no booking page. */
export function BookCall({ className = "btn btn-solid", short = false, onClick }: { className?: string; short?: boolean; onClick?: () => void }) {
  const label = short ? "Book a call" : `Book a free ${CALL_MINUTES}-minute call`;
  return BOOKING_URL ? (
    <a href={BOOKING_URL} target="_blank" rel="noopener" data-magnet className={className} onClick={onClick}>
      <Roll>{label}</Roll>
    </a>
  ) : (
    <Link href="#contact" data-magnet className={className} onClick={onClick}>
      <Roll>{label}</Roll>
    </Link>
  );
}
