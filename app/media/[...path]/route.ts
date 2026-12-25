import { contentTypeFor, readFile } from "@/lib/content/storage";

/** Serves files uploaded in the CMS. Only the uploads folder is reachable, never messages or drafts. */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const name = (await params).path.join("/");
  if (!/^[a-z0-9][a-z0-9-]*\.(webp|png|jpe?g|pdf)$/i.test(name)) return new Response("Not found", { status: 404 });
  const file = await readFile(`uploads/${name}`);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: {
      "Content-Type": contentTypeFor(name),
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      // Upload names carry a random part and are never reused.
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
}
