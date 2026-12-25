import { layersFromLetters, tileSvg } from "@/lib/tiles";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const match = (await params).key.match(/^([a-z0-9-]{1,80})\.([iads]{1,4})\.svg$/);
  if (!match) return new Response("Not found", { status: 404 });
  return new Response(tileSvg(match[1], layersFromLetters(match[2])), {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
}
