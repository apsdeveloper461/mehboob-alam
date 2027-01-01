import { redirect } from "next/navigation";
import { LoginForm } from "@/components/portal/portal-ui";
import { StarMark } from "@/components/site/star-mark";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { mailReady } from "@/lib/crm/mail";
import { LINK_MINUTES, portalUser } from "@/lib/portal/auth";

export const metadata = { title: "Sign in" };

export default async function PortalLogin() {
  if (await portalUser()) redirect("/portal");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-12">
      <p className="flex items-center gap-2 font-semibold">
        <StarMark className="size-5" />
        Mehboob Alam
      </p>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Sign in to your dashboard</CardTitle>
          <CardDescription>For partners, the team and clients. Type the email you work with me on, and I&apos;ll send you a link. No password needed.</CardDescription>
        </CardHeader>
        <CardContent>
          {mailReady() ? <LoginForm minutes={LINK_MINUTES} /> : <p className="text-muted-foreground">Sign-in by email isn&apos;t open yet. Ask me for a sign-in link and I&apos;ll send you one.</p>}
        </CardContent>
      </Card>
    </main>
  );
}
