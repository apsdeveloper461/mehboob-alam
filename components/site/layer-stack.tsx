"use client";

import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, type CSSProperties } from "react";
import { LAYER_LABELS, LAYERS, type LayerKey, type Project } from "@/lib/content/schema";

/** Bottom to top, the way the sheets are piled. */
const ORDER: LayerKey[] = [...LAYERS].reverse();

type Props = {
  layers: Project["layers"];
  screen: { src: string; alt: string };
  tile: string;
  active: LayerKey | null;
  onSelect: (layer: LayerKey | null) => void;
  /** 0 is closed into one block, 1 is fully apart. */
  spread: MotionValue<number>;
  /** Change this to send a request down through the layers. */
  pulseKey?: string;
  priority?: boolean;
  /** Skip image optimisation. Used in the CMS, where the address may be half typed. */
  plain?: boolean;
};

/** A product taken apart into its layers. Click a sheet to pull it out. */
export function LayerStack({ layers, screen, tile, active, onSelect, spread, pulseKey, priority, plain }: Props) {
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const tiltX = useSpring(0, { stiffness: 60, damping: 18 });
  const tiltZ = useSpring(0, { stiffness: 60, damping: 18 });
  const rx = useTransform(tiltX, (v) => `${54 + v}deg`);
  const rz = useTransform(tiltZ, (v) => `${-32 + v}deg`);
  const at = useMotionValue(3);
  const pulseOpacity = useMotionValue(0);

  const present = ORDER.filter((l) => l === "interface" || layers[l].tools.length > 0);

  useEffect(() => {
    if (reduced || !pulseKey) return;
    const top = present.length - 1;
    at.set(top);
    const travel = animate(at, [top, top, 0, 0, top], { duration: 2.6, times: [0, 0.12, 0.5, 0.62, 1], ease: "easeInOut", delay: 1.1 });
    const show = animate(pulseOpacity, [0, 1, 1, 1, 0], { duration: 2.6, times: [0, 0.1, 0.5, 0.92, 1], delay: 1.1 });
    return () => {
      travel.stop();
      show.stop();
      pulseOpacity.set(0);
    };
    // present.length follows pulseKey, so the key alone decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseKey, reduced]);

  function tilt(event: React.PointerEvent) {
    if (reduced || event.pointerType !== "mouse" || !box.current) return;
    const r = box.current.getBoundingClientRect();
    tiltZ.set(((event.clientX - r.left) / r.width - 0.5) * 12);
    tiltX.set(-((event.clientY - r.top) / r.height - 0.5) * 9);
  }

  return (
    <div
      ref={box}
      className="stack"
      onPointerMove={tilt}
      onPointerLeave={() => {
        tiltX.set(0);
        tiltZ.set(0);
      }}
    >
      <motion.div className="stack-scene" style={{ "--rx": rx, "--rz": rz, "--spread": spread } as unknown as CSSProperties}>
        <div className="plate-shadow" />
        {present.map((layer, index) => (
          <div
            key={layer}
            className="plate"
            data-layer={layer}
            data-out={active === layer}
            style={{ "--i": index + (4 - present.length) / 2 } as CSSProperties}
            onClick={() => onSelect(active === layer ? null : layer)}
          >
            <div className="plate-face cursor-pointer">
              {layer === "interface" ? (
                <Image
                  src={screen.src}
                  alt={screen.alt}
                  fill
                  priority={priority}
                  unoptimized={plain}
                  sizes="(max-width: 1024px) 80vw, 45vw"
                  className="object-cover object-top"
                />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tile} alt="" className="absolute inset-0 size-full object-cover opacity-30 mix-blend-luminosity" />
                  <div className="plate-label [container-type:normal]">
                    <span className="display-sm">{LAYER_LABELS[layer]}</span>
                    <span className="truncate text-right font-semibold">{layers[layer].tools.slice(0, 3).join(", ")}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
        <motion.div className="pulse pointer-events-none" style={{ "--at": at, opacity: pulseOpacity } as unknown as CSSProperties} />
      </motion.div>
    </div>
  );
}
