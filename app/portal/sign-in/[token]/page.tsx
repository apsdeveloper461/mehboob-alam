import Link from "next/link";
import { SignInButton } from "@/components/portal/portal-ui";
import { StarMark } from "@/components/site/star-mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { peekLink } from "@/lib/portal/auth";

export const metadata = { title: "Sign in", referrer: "no-referrer" as const };

const PROBLEM = {
  used: "This link has been used already. Each link works once.",
  expired: "This link has run out.",
  unknown: "This link doesn't work. It may have been copied only in part.",
};

/** Where a sign-in link lands. It signs in only when the button is pressed. */
export default async function PortalSignIn({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await peekLink(token);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-12">
      <p className="flex items-center gap-2 font-semibold">
        <StarMark className="size-5" />
        Mehboob Alam
      </p>
      <Card>
        {typeof link === "object" ? (
          <>
            <CardHeader>
              <CardTitle className="text-2xl">Welcome back</CardTitle>
              <CardDescription>Press the button to open your dashboard on this device.</CardDescription>
            </CardHeader>
            <CardContent>
              <SignInButton token={token} email={link.email} />
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle className="text-2xl">Ask for a new link</CardTitle>
              <CardDescription>{PROBLEM[link]}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/portal/login">Get a new link</Link>
              </Button>
            </CardContent>
          </>
        )}
      </Card>
    </main>
  );
}
