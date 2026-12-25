import { isAdmin } from "@/lib/auth";
import { readContentFresh } from "@/lib/content";

export async function GET() {
  if (!(await isAdmin())) return new Response("Sign in first", { status: 401 });
  const content = await readContentFresh();
  return new Response(JSON.stringify(content, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="portfolio-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
