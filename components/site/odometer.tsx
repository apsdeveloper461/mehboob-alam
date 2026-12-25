import type { CSSProperties } from "react";

/** A number whose digits roll into place when it scrolls into view. */
export function Odometer({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`odometer ${className}`} data-reveal="digits">
      <span className="sr-only">{value}</span>
      {[...String(value)].map((digit, i) => (
        <span key={i} className="odometer-slot" aria-hidden="true">
          <span className="odometer-strip" style={{ "--digit": Number(digit), "--i": i } as CSSProperties}>
            {/* Two turns of the wheel, so even a 1 has some way to go. */}
            {Array.from({ length: 20 }, (_, n) => (
              <span key={n}>{n % 10}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
