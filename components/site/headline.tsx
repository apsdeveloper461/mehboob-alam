import type { CSSProperties } from "react";

/** The name and headline, cut into letters that lift when the pointer is near. */
export function Headline({ name, line }: { name: string; line: string }) {
  const words = line.split(" ");
  const lines = [name, ...(words.length > 2 ? [words.slice(0, -1).join(" "), words.at(-1)!] : [line])];
  const before = lines.map((_, i) => lines.slice(0, i).join("").length);
  return (
    <h1 aria-label={`${name} ${line}`} data-letters className="display text-[clamp(2.6rem,11.6vw,4.6rem)] lg:text-[clamp(3.2rem,6.1vw,6.2rem)]">
      {lines.map((text, l) => (
        <span key={l} aria-hidden="true" className="headline-line">
          {[...text].map((letter, i) =>
            letter === " " ? (
              " "
            ) : (
              <span key={i} className="letter" style={{ "--i": before[l] + i } as CSSProperties}>
                {letter}
              </span>
            ),
          )}{" "}
        </span>
      ))}
    </h1>
  );
}
