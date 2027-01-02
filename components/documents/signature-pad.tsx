"use client";

import { useRef, useState } from "react";
import { EraserIcon } from "lucide-react";
import { SIGNATURE_BOX } from "@/lib/documents/model";

const { width: W, height: H } = SIGNATURE_BOX;
const MAX = 29000;
const at = (n: number, max: number) => String(Math.round(Math.min(Math.max(n, 0), max) * 10) / 10);

/**
 * A box to draw a signature in with a mouse, pen or finger. It fills a hidden field with the
 * strokes as an SVG path, in the same box the page and the PDF draw it in. Drawing is optional:
 * the typed name is the signature.
 */
export function SignaturePad({ name, ink, line, labelledBy }: { name: string; ink: string; line: string; labelledBy: string }) {
  const [path, setPath] = useState("");
  const svg = useRef<SVGSVGElement>(null);
  const drawing = useRef(false);
  const last = useRef<[number, number] | null>(null);

  const point = (e: React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };

  const add = (cmd: "M" | "L", [x, y]: [number, number]) =>
    setPath((p) => {
      const next = `${p ? `${p} ` : ""}${cmd}${at(x, W)} ${at(y, H)}`;
      return next.length > MAX ? p : next;
    });

  return (
    <div className="flex flex-col gap-2">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={labelledBy}
        className="block w-full cursor-crosshair touch-none select-none rounded-lg border bg-white"
        style={{ aspectRatio: `${W} / ${H}`, borderColor: line }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const p = point(e);
          last.current = p;
          add("M", p);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const p = point(e);
          const l = last.current;
          if (l && Math.hypot(p[0] - l[0], p[1] - l[1]) < 3) return;
          last.current = p;
          add("L", p);
        }}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      >
        <line x1={24} x2={W - 24} y1={H - 44} y2={H - 44} stroke={line} strokeWidth={2} />
        {path && <path d={path} fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <input type="hidden" name={name} value={path} />
      <button
        type="button"
        onClick={() => setPath("")}
        disabled={!path}
        className="inline-flex items-center gap-1.5 self-start text-sm font-semibold underline-offset-4 hover:underline disabled:opacity-50"
      >
        <EraserIcon className="size-4" aria-hidden="true" />
        Clear the drawing
      </button>
    </div>
  );
}
