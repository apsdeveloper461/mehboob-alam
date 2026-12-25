import { Fragment, type CSSProperties } from "react";

/** A heading whose words swing up into place when it scrolls into view. */
export function Heading({ as: Tag = "h2", className = "", children }: { as?: "h1" | "h2" | "h3"; className?: string; children: string }) {
  const words = children.split(/\s+/).filter(Boolean);
  return (
    <Tag className={className} data-reveal="words">
      {words.map((word, i) => (
        <Fragment key={i}>
          <span className="word">
            <span style={{ "--i": i } as CSSProperties}>{word}</span>
          </span>{" "}
        </Fragment>
      ))}
    </Tag>
  );
}
