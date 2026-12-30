"use client";

import { RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useTransition } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

/**
 * What a page shows when it fails: what happened, a Try again button and a way
 * out. Used by every error.tsx. In production, server errors arrive without
 * their message (Next.js hides it), so the reference code is what links the
 * screen to the server log.
 *
 *   export default function Error({ error, retry }) { return <ErrorState error={error} retry={retry} /> }
 */
export function ErrorState({
  error,
  retry,
  title = "This page didn't load",
  description = "Something went wrong on our side. Trying again usually fixes it.",
  home,
  className,
}: {
  error: unknown;
  retry: () => void;
  title?: string;
  description?: React.ReactNode;
  /** A safe page to go to instead, such as the dashboard or the home page. */
  home?: { href: string; label: string };
  className?: string;
}) {
  const [pending, start] = useTransition();
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Empty role="alert" className={cn("border border-dashed", className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <TriangleAlertIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center">
        <Button onClick={() => start(() => retry())} disabled={pending}>
          {pending ? <Spinner data-icon="inline-start" /> : <RotateCcwIcon data-icon="inline-start" />}
          Try again
        </Button>
        {home && (
          <Button asChild variant="outline">
            <Link href={home.href}>{home.label}</Link>
          </Button>
        )}
      </EmptyContent>
      {digest && <p className="text-xs text-muted-foreground">Reference: {digest}</p>}
    </Empty>
  );
}
