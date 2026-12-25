import type { CSSProperties } from "react";
import { LAYER_LABELS, LAYERS, type Project } from "@/lib/content/schema";

/** A project's tools, grouped under the colour of the layer they belong to. */
export function LayerList({ layers }: { layers: Project["layers"] }) {
  return (
    <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {LAYERS.filter((l) => layers[l].tools.length > 0).map((l, i) => (
        <div key={l} data-layer={l} data-reveal className="layer-line pt-4" style={{ "--i": i } as CSSProperties}>
          <dt className="font-bold">{LAYER_LABELS[l]}</dt>
          <dd className="mt-0.5">{layers[l].tools.join(", ")}</dd>
          {layers[l].note && <dd className="mt-1 text-base text-ink-soft">{layers[l].note}</dd>}
        </div>
      ))}
    </dl>
  );
}
