import "server-only";
import type { StoredFile } from "@/lib/content/storage";

/** A stored proof of payment as a response: private, never cached or indexed, and never run as a page. */
export function proofResponse(proof: { file: StoredFile; type: string; name: string } | null) {
  if (!proof) return new Response("Not found.", { status: 404 });
  return new Response(proof.file.stream, {
    headers: {
      "Content-Type": proof.type,
      "Content-Disposition": `inline; filename="${proof.name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
