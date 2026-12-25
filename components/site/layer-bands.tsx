import type { CSSProperties } from "react";
import { LAYER_LABELS, LAYERS, type Content } from "@/lib/content/schema";

/** Four sheets that pile up as you scroll, one for each layer. */
export function LayerBands({ skills, lines }: { skills: Content["skills"]; lines: Content["copy"]["layerLines"] }) {
  return (
    <div className="pb-[4vh]">
      {LAYERS.filter((l) => skills[l].length > 0).map((l, i) => (
        <section
          key={l}
          data-layer={l}
          className={`sticky bg-(--c) shadow-[0_-10px_30px_rgb(18_32_90/0.14)] ${l === "data" ? "text-ink" : "text-white"}`}
          // The API colour is a shade deeper here, so white body text stays readable on it.
          style={{ top: `calc(4.5rem + ${i} * 4.75rem)`, ...(l === "api" && { "--c": "#0b8280" }) } as CSSProperties}
        >
          <div className="shell grid min-h-64 content-start gap-x-12 gap-y-4 pb-12 pt-4 md:min-h-80 md:grid-cols-[1fr_1.6fr]">
            <h3 className="display text-4xl leading-[1.05] md:text-5xl md:leading-[1.05]">{LAYER_LABELS[l]}</h3>
            <div className="md:pt-1.5">
              <p className="text-xl">{lines[l]}</p>
              <p className="display-sm mt-6 text-2xl leading-snug md:text-[2rem] md:leading-snug">{skills[l].join(", ")}</p>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
