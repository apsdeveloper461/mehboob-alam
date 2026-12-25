import { LAYERS } from "@/lib/content/schema";

/** The four layers lift off the page, once per visit. The script in the head decides whether they do. */
export function Curtain() {
  return (
    <div className="curtain" aria-hidden="true">
      {[...LAYERS].reverse().map((l) => (
        <span key={l} data-layer={l} />
      ))}
    </div>
  );
}
