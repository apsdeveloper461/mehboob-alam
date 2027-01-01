import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/blocks/page";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { firstName } from "@/lib/emails";
import { requirePortal } from "@/lib/portal/auth";
import { portalPages } from "@/lib/portal/pages";

/** With one dashboard, opens it. With more (a partner who also develops), lets them pick. */
export default async function PortalHome() {
  const user = await requirePortal();
  const pages = portalPages(user.roles);
  if (pages.length === 1) redirect(pages[0].href);
  return (
    <>
      <PageHeader title={`Hi ${firstName(user.name)}`} description={pages.length ? "Pick a dashboard." : "Your dashboard isn't ready yet. I'll let you know when it is."} />
      <div className="grid gap-4 sm:grid-cols-2">
        {pages.map((page) => (
          <Link key={page.href} href={page.href} className="rounded-xl outline-offset-4">
            <Card className="h-full transition-colors hover:bg-muted/50">
              <CardHeader>
                <CardTitle>{page.label}</CardTitle>
                <CardDescription>{page.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
