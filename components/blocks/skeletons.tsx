import { cn } from "cn";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading placeholders shaped like the real page, for loading.tsx files and
 * Suspense fallbacks. Screen readers hear "Loading" once, not every bar.
 */

export function Loading({ label = "Loading", children, className }: { label?: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("flex flex-col gap-6", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  );
}

/**
 * The title block of a page. `actions` is how many buttons sit on the right
 * (true means one), `lines` how many lines the description runs to, and
 * `crumbs` adds the breadcrumb line above the title.
 */
export function PageHeaderSkeleton({ actions = true, lines = 1, crumbs = false }: { actions?: boolean | number; lines?: number; crumbs?: boolean }) {
  const buttons = actions === true ? 1 : actions === false ? 0 : actions;
  return (
    <div className="@container"><div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-end @2xl:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {crumbs && <Skeleton className="h-4 w-32" />}
        <Skeleton className="h-9 w-56 max-w-full" />
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className={cn("h-5 max-w-full", i === lines - 1 && lines > 1 ? "w-64" : "w-96")} />
        ))}
      </div>
      {buttons > 0 && (
        <div className="flex gap-2">
          {Array.from({ length: buttons }, (_, i) => (
            <Skeleton key={i} className="h-8 w-28" />
          ))}
        </div>
      )}
    </div></div>
  );
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} className="gap-3">
          <CardHeader className="gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-20" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-3 w-32" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 240, className }: { height?: number; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-56 max-w-full" />
      </CardHeader>
      <CardContent>
        <Skeleton className="w-full" style={{ height }} />
      </CardContent>
    </Card>
  );
}

export function TableSkeleton({ rows = 8, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-full sm:max-w-xs" />
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="flex gap-4 border-b p-3">
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} className="h-4 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex gap-4 border-b p-3 last:border-0">
            {Array.from({ length: columns }, (_, i) => (
              <Skeleton key={i} className={cn("h-4 flex-1", i === 0 && "flex-[2]")} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-full" />
          </div>
        ))}
        <Skeleton className="h-8 w-32" />
      </CardContent>
    </Card>
  );
}

/** A whole admin page: header, numbers, a chart and a table. */
export function DashboardSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton />
      <StatGridSkeleton />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
      <TableSkeleton rows={5} />
    </Loading>
  );
}

/** A list page: header and table. */
export function ListPageSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton />
      <TableSkeleton />
    </Loading>
  );
}

/** A form page: header and fields. */
export function FormPageSkeleton({ fields }: { fields?: number }) {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <FormSkeleton fields={fields} />
    </Loading>
  );
}
