import Link from "next/link";
import { Fragment } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Progress } from "@/components/ui/progress";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

/**
 * Page-level blocks shared by the admin and the public site. Server components:
 * no JavaScript is sent for them.
 */

export type Crumb = { label: string; href?: string };

/** Title, one line on what the page is for, and the page's main actions. */
export function PageHeader({ title, description, actions, crumbs, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; crumbs?: Crumb[]; className?: string }) {
  return (
    // Sized by the space it sits in, not the screen: beside a sidebar a tablet has room for only one column.
    <div className={cn("@container", className)}>
      <header className="flex flex-col gap-4 @2xl:flex-row @2xl:items-end @2xl:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          {crumbs && crumbs.length > 0 && <Crumbs items={crumbs} />}
          <h1 className="font-heading text-2xl font-bold tracking-tight text-balance md:text-3xl">{title}</h1>
          {description && <p className="max-w-[65ch] text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
    </div>
  );
}

export function Crumbs({ items }: { items: Crumb[] }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {items.map((item, i) => (
          <Fragment key={`${item.label}-${i}`}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {item.href && i < items.length - 1 ? (
                <BreadcrumbLink asChild>
                  <Link href={item.href}>{item.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{item.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** A titled card holding one part of a page. */
export function Section({ title, description, action, footer, children, className, id }: { title?: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <Card id={id} className={className}>
      {(title || description || action) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
      {footer && <CardFooter className="mt-auto">{footer}</CardFooter>}
    </Card>
  );
}

export type Trend = { value: string; direction: "up" | "down" | "flat"; /** Whether up is good (revenue) or bad (late payments). */ goodWhen?: "up" | "down"; label?: string };

/** One number that matters, with what it means and how it is moving. */
export function StatCard({ label, value, detail, icon: Icon, trend, href, progress, className }: { label: string; value: React.ReactNode; detail?: React.ReactNode; icon?: LucideIcon; trend?: Trend; href?: string; /** 0–1: a bar toward a target under the number. */ progress?: number; className?: string }) {
  const share = progress === undefined ? undefined : Math.round(Math.min(Math.max(progress, 0), 1) * 100);
  const good = trend && trend.direction !== "flat" && trend.direction === (trend.goodWhen ?? "up");
  const body = (
    <Card className={cn("h-full gap-3", href && "transition-colors hover:bg-accent/40", className)}>
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          {Icon && <Icon aria-hidden className="size-4" />}
          {label}
        </CardDescription>
        <CardTitle className="font-heading text-3xl font-bold tabular-nums">{value}</CardTitle>
        {trend && (
          <CardAction>
            <Badge variant={trend.direction === "flat" ? "secondary" : good ? "success" : "destructive"}>
              <span aria-hidden>{trend.direction === "up" ? "↑" : trend.direction === "down" ? "↓" : "→"}</span>
              {trend.value}
              <span className="sr-only">{trend.label ?? (trend.direction === "up" ? "up" : trend.direction === "down" ? "down" : "no change")}</span>
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      {(detail || share !== undefined) && (
        <CardFooter className="mt-auto flex-col items-stretch gap-2 text-sm text-muted-foreground">
          {detail && <span>{detail}</span>}
          {share !== undefined && <Progress value={share} aria-label={`${share}% of the target`} />}
        </CardFooter>
      )}
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:outline-offset-2">
      {body}
    </Link>
  ) : (
    body
  );
}

/** A row of stat cards that wraps from one column on phones to four on wide screens. */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>{children}</div>;
}

/** What to show when a list is empty: what it is, and the one thing to do next. */
export function EmptyState({ icon: Icon, title, description, action, className }: { icon?: LucideIcon; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <Empty className={cn("border border-dashed", className)}>
      <EmptyHeader>
        {Icon && (
          <EmptyMedia variant="icon">
            <Icon />
          </EmptyMedia>
        )}
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}
