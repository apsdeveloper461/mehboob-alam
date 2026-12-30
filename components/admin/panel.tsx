import { PageHeader } from "@/components/blocks/page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** The title of an admin page, drawn with the kit's PageHeader. */
export function PageTitle({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return <PageHeader title={title} description={children} actions={actions} className="mb-6" />;
}

/** One block of an admin page, drawn as a shadcn Card. */
export function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        {hint && <CardDescription className="max-w-[62ch]">{hint}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">{children}</CardContent>
    </Card>
  );
}
