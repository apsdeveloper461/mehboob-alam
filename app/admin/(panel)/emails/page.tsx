import { ExternalLinkIcon } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { mailReady } from "@/lib/crm/mail";
import { sampleEmails } from "@/lib/emails";

export const metadata = { title: "Email previews" };

export default async function Page() {
  await requireAdmin();
  const ready = mailReady();
  const emails = sampleEmails();
  return (
    <>
      <PageTitle title="Email previews" actions={<Badge variant={ready ? "default" : "secondary"}>{ready ? "Sending is on" : "Sending is off until Resend is set up"}</Badge>}>
        Every email the site sends by itself, filled with a made-up visitor. To change the words, edit lib/emails.ts.
      </PageTitle>
      <div className="flex flex-col gap-6">
        {emails.map(({ id, to, when, email }) => (
          <Card key={id}>
            <CardHeader>
              <CardTitle className="text-lg">{email.subject}</CardTitle>
              <CardDescription>
                To {to.toLowerCase()} · {when}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <iframe title={email.subject} srcDoc={email.html} sandbox="" className="h-[560px] w-full rounded-lg border bg-white" />
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <a href={`/admin/emails/${id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4">
                  <ExternalLinkIcon className="size-4" />
                  Open full size
                </a>
                <details className="w-full">
                  <summary className="cursor-pointer text-muted-foreground">Plain-text version</summary>
                  <pre className="mt-2 whitespace-pre-wrap rounded-lg border bg-muted p-4 font-sans text-sm">{email.text}</pre>
                </details>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
