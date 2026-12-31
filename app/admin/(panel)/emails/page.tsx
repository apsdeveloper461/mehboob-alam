import { ExternalLinkIcon } from "lucide-react";
import { PageTitle } from "@/components/admin/panel";
import { EmailFrame, LookEditor, TestButton } from "@/components/admin/email-studio";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { crmConnected } from "@/lib/crm/db";
import { getLook } from "@/lib/crm/email";
import { mailReady } from "@/lib/crm/mail";
import { DEFAULT_LOOK } from "@/lib/email-look";
import { sampleEmails } from "@/lib/emails";

export const metadata = { title: "Emails" };

export default async function Page() {
  await requireAdmin();
  const ready = mailReady();
  const connected = crmConnected();
  const look = connected ? await getLook().catch(() => DEFAULT_LOOK) : DEFAULT_LOOK;
  const emails = sampleEmails(look);
  return (
    <>
      <PageTitle title="Emails" actions={<Badge variant={ready ? "default" : "secondary"}>{ready ? "Sending is on" : "Sending is off until Resend is set up"}</Badge>}>
        One look for every email you send: the automatic ones below and the ones you write from templates. Change it here and see it at once.
      </PageTitle>
      <section className="mb-10 rounded-lg bg-paper p-5 md:p-7">
        <h2 className="mb-1 text-xl font-bold">Look of your emails</h2>
        <p className="mb-6 text-muted-foreground">Starts from your brand kit: the star logo, ink, cobalt and saffron, Mona Sans.</p>
        {connected ? <LookEditor saved={look} ready={ready} /> : <p className="font-semibold">Connect the CRM (Supabase) to save a look. Until then the brand kit is used.</p>}
      </section>
      <h2 className="mb-1 text-xl font-bold">Emails the site sends by itself</h2>
      <p className="mb-5 text-muted-foreground">Filled with a made-up visitor. To change their words, edit lib/emails.ts. Your own emails are in CRM → Email templates.</p>
      <div className="flex flex-col gap-6">
        {emails.map(({ id, to, when, email }) => (
          <Card key={id}>
            <CardHeader>
              <CardTitle className="text-lg">{email.subject}</CardTitle>
              <CardDescription>
                To {to.toLowerCase()}. {when}.
              </CardDescription>
              <CardAction>
                <TestButton input={{ kind: "sample", id }} disabled={!ready} />
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <EmailFrame html={email.html} title={email.subject} className="h-[560px]" />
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
