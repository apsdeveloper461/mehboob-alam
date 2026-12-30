import { PageHeader } from "@/components/blocks/page";
import { KitShowcase } from "@/components/kit-showcase";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Component kit" };

/** Every shared component in one place, to check the kit by eye before using it on a page. */
export default async function KitPage() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Component kit" description="The shared shadcn components in the Mehboob Alam design system. Pages on the site and in the admin are built from these." crumbs={[{ label: "Admin", href: "/admin" }, { label: "Component kit" }]} />
      <KitShowcase />
    </div>
  );
}
