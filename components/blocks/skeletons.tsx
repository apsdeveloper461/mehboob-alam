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

/** A row of StatCards. `progress` adds the bar toward a target that some of them show. */
export function StatGridSkeleton({ count = 4, progress = false }: { count?: number; progress?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} className="gap-3">
          <CardHeader className="gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-20" />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Skeleton className="h-3 w-32" />
            {progress && <Skeleton className="h-2 w-full rounded-full" />}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** A chart card: title, a line under it, the chart/table switch on the right, then the chart. */
export function ChartSkeleton({ height = 240, hint = true, className }: { height?: number; hint?: boolean; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="grid-cols-[1fr_auto] gap-2">
        <Skeleton className="h-5 w-40" />
        {hint && <Skeleton className="col-start-1 h-4 w-56 max-w-full" />}
        <div className="col-start-2 row-span-2 row-start-1 flex gap-1.5">
          <Skeleton className="size-8 rounded-md" />
          <Skeleton className="size-8 rounded-md" />
        </div>
      </CardHeader>
      <CardContent>
        <Skeleton className="w-full" style={{ height }} />
      </CardContent>
    </Card>
  );
}

/** A table under its filter bar: the search box and `filters` menus. */
export function TableSkeleton({ rows = 8, columns = 4, filters = 2 }: { rows?: number; columns?: number; filters?: number }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-full sm:max-w-xs" />
        {Array.from({ length: filters }, (_, i) => (
          <Skeleton key={i} className="h-8 w-36" />
        ))}
      </div>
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

/* ------------------------------------------------------------- Text */

const WIDTHS = ["w-full", "w-11/12", "w-4/5", "w-full", "w-3/4", "w-10/12"];

/**
 * Lines of text still on their way: each bar is one line of body text tall, and
 * the last line is shorter, as a paragraph's last line usually is.
 *
 *   <SkeletonText lines={3} />            a paragraph
 *   <SkeletonText lines={1} size="title" className="w-48" />   a heading
 */
export function SkeletonText({ lines = 3, size = "body", className }: { lines?: number; size?: "small" | "body" | "title" | "display"; className?: string }) {
  const bar = { small: "h-3.5", body: "h-4", title: "h-6", display: "h-9" }[size];
  const gap = { small: "gap-2", body: "gap-2.5", title: "gap-3", display: "gap-3" }[size];
  return (
    <div className={cn("flex w-full flex-col", gap, className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn(bar, lines > 1 && i === lines - 1 ? "w-2/3" : lines > 1 ? WIDTHS[i % WIDTHS.length] : "w-full")} />
      ))}
    </div>
  );
}

/* --------------------------------------------------------- Calendar */

/**
 * The shape of a booking calendar (what the meeting is, a month of days, and
 * the times of the chosen day), shown while Cal.com's calendar loads.
 */
export function CalendarSkeleton({ className }: { className?: string }) {
  return (
    <div role="status" aria-busy="true" className={cn("grid gap-6 p-5 md:grid-cols-[1fr_1.6fr_1fr] md:p-6", className)}>
      <span className="sr-only">Loading the calendar</span>
      <div aria-hidden className="flex flex-col gap-4 md:border-r md:pr-6">
        <Skeleton className="size-10 rounded-full" />
        <SkeletonText lines={1} size="small" className="w-24" />
        <SkeletonText lines={1} size="title" className="w-48" />
        <SkeletonText lines={3} size="small" />
        <div className="flex flex-col gap-2.5 pt-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <div aria-hidden className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-36" />
          <div className="flex gap-2">
            <Skeleton className="size-8 rounded-md" />
            <Skeleton className="size-8 rounded-md" />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={`d${i}`} className="mx-auto h-3 w-6" />
          ))}
          {Array.from({ length: 35 }, (_, i) => (
            <Skeleton key={i} className={cn("aspect-square w-full rounded-md", i % 7 > 4 || i < 3 ? "opacity-40" : "")} />
          ))}
        </div>
      </div>
      <div aria-hidden className="hidden flex-col gap-2.5 md:flex">
        <Skeleton className="mb-1.5 h-5 w-24" />
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}
