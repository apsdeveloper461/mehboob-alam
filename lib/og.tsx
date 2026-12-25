import "server-only";
import { readFile as readLocal } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { readFile as readStored } from "./content/storage";
import { LAYER_HEX, layersFromLetters, tileSvg } from "./tiles";
import { absolute } from "./site";

export const OG_SIZE = { width: 1200, height: 630 };

const asset = (name: string) => readLocal(path.join(process.cwd(), "assets", name));

async function bytesOf(src: string): Promise<Uint8Array | null> {
  try {
    if (src.startsWith("/media/")) {
      const file = await readStored(`uploads/${src.slice(7)}`);
      return file ? new Uint8Array(await new Response(file.stream).arrayBuffer()) : null;
    }
    const tile = src.match(/^\/tiles\/([a-z0-9-]+)\.([iads]+)\.svg$/);
    if (tile) return Buffer.from(tileSvg(tile[1], layersFromLetters(tile[2]), 760, 475).replace("<svg ", '<svg width="760" height="475" '));
    if (src.startsWith("/") && !src.includes("..")) {
      try {
        return await readLocal(path.join(process.cwd(), "public", src));
      } catch {
        // Not on disk when running on Vercel, so ask the site for it below.
      }
    }
    const response = await fetch(src.startsWith("/") ? absolute(src) : src, { signal: AbortSignal.timeout(6000) });
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** Share images can't use WebP, so covers become JPEG and cut-outs PNG. */
async function dataUrl(input: Uint8Array | null, width: number, height: number, cutout = false) {
  if (!input) return null;
  try {
    const image = sharp(input).resize(width, height, { fit: cutout ? "inside" : "cover", position: cutout ? "centre" : "top" });
    const bytes = await (cutout ? image.png() : image.jpeg({ quality: 84 })).toBuffer();
    return `data:image/${cutout ? "png" : "jpeg"};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

async function render(element: React.ReactElement) {
  const [regular, heavy] = await Promise.all([asset("mona-600.woff"), asset("mona-800.woff")]);
  return new ImageResponse(element, {
    ...OG_SIZE,
    fonts: [
      { name: "Mona", data: regular, weight: 600 },
      { name: "Mona", data: heavy, weight: 800 },
    ],
  });
}

const EDGES = [LAYER_HEX.services[0], LAYER_HEX.data[0], LAYER_HEX.api[0], LAYER_HEX.interface[0]];

export async function siteCard(name: string, headline: string, role: string) {
  const stack = await dataUrl(await bytesOf("/og/stack.png"), 610, 610, true);
  return render(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#eef3f8", color: "#12205a", fontFamily: "Mona" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 600, paddingLeft: 64 }}>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.04em" }}>
          <span>{name}</span>
          <span>{headline}</span>
        </div>
        <div style={{ display: "flex", marginTop: 30, fontSize: 30, fontWeight: 600 }}>{role}</div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {stack && <img src={stack} alt="" style={{ position: "absolute", right: 6, top: 14 }} height={602} />}
    </div>,
  );
}

export async function projectCard(title: string, tagline: string, cover: string, by: string) {
  const picture = await dataUrl(await bytesOf(cover), 760, 475);
  return render(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#0d1a57", color: "#fff", fontFamily: "Mona" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 520, padding: "60px 0 56px 60px" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: title.length > 22 ? 48 : title.length > 12 ? 58 : 72, fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.035em" }}>{title}</div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 29, fontWeight: 600, lineHeight: 1.35, color: "#d5def5" }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 600 }}>{by}</div>
      </div>
      {EDGES.map((c, i) => (
        <div key={c} style={{ position: "absolute", left: 580 - (3 - i) * -14 - 14, top: 78 + (3 - i) * 14, width: 760, height: 475, background: c }} />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && <img src={picture} alt="" width={760} height={475} style={{ position: "absolute", left: 552, top: 64 }} />}
    </div>,
  );
}
