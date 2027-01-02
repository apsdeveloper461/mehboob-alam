import { Loading, PageHeaderSkeleton, SkeletonText, StatGridSkeleton, TableSkeleton } from "@/components/blocks/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/* Loading screens for the portal, one per dashboard, shaped like the page that follows. */

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A titled card, like the portal's Section. */
function SectionSkeleton({ hint = true, children }: { hint?: boolean; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Skeleton className="h-6 w-44" />
        {hint && <Skeleton className="h-4 w-80 max-w-full" />}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

/** Rows of a list: a name, a line under it, and a badge on the right. */
function Rows({ count }: { count: number }) {
  return (
    <>
      {range(count).map((i) => (
        <div key={i} className="flex items-center justify-between gap-4 border-b pb-3 last:border-0 last:pb-0">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      ))}
    </>
  );
}

/** The fields of a short form and its button. */
function FormLines({ fields }: { fields: number }) {
  return (
    <>
      {range(fields).map((i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
      <Skeleton className="h-9 w-32" />
    </>
  );
}

/** Someone with more than one dashboard picks one. */
export function PortalHomeSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <div className="grid gap-4 sm:grid-cols-2">
        {range(2).map((i) => (
          <Card key={i}>
            <CardHeader className="gap-2">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </CardHeader>
          </Card>
        ))}
      </div>
    </Loading>
  );
}

/** Partner: totals, the lead form beside their leads, their sales and payouts. */
export function PartnerSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <StatGridSkeleton />
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionSkeleton>
          <FormLines fields={3} />
        </SectionSkeleton>
        <SectionSkeleton>
          <Rows count={4} />
        </SectionSkeleton>
      </div>
      <SectionSkeleton>
        <Rows count={2} />
      </SectionSkeleton>
      <SectionSkeleton>
        <TableSkeleton rows={3} columns={4} />
      </SectionSkeleton>
    </Loading>
  );
}

/** Client: where the project is, what's paid, the payments and the links. */
export function ClientSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <SectionSkeleton>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {range(8).map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-1.5 w-full rounded-full" />
              <Skeleton className="h-4 w-16 max-w-full" />
            </div>
          ))}
        </div>
      </SectionSkeleton>
      <StatGridSkeleton progress />
      <SectionSkeleton>
        <TableSkeleton rows={3} columns={4} />
      </SectionSkeleton>
      <SectionSkeleton>
        <Rows count={2} />
      </SectionSkeleton>
    </Loading>
  );
}

/** Salesperson: totals, what's due beside the calls, every lead, sales and payouts. */
export function SalesPortalSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <StatGridSkeleton />
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionSkeleton hint={false}>
          <Rows count={3} />
        </SectionSkeleton>
        <SectionSkeleton hint={false}>
          <Rows count={2} />
        </SectionSkeleton>
      </div>
      <SectionSkeleton>
        <TableSkeleton rows={5} columns={4} />
      </SectionSkeleton>
    </Loading>
  );
}

/** One of the salesperson's leads: how to reach them, the note form and the history. */
export function SalesLeadSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} />
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionSkeleton hint={false}>
          <SkeletonText lines={3} />
        </SectionSkeleton>
        <SectionSkeleton hint={false}>
          <FormLines fields={2} />
        </SectionSkeleton>
      </div>
      <SectionSkeleton hint={false}>
        <Rows count={4} />
      </SectionSkeleton>
    </Loading>
  );
}

/** Developer: totals, their projects with what to deliver, and payouts. */
export function WorkPortalSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <StatGridSkeleton />
      <SectionSkeleton hint={false}>
        <Rows count={4} />
      </SectionSkeleton>
      <SectionSkeleton>
        <TableSkeleton rows={3} columns={4} />
      </SectionSkeleton>
    </Loading>
  );
}

/** The sign-in card, for the email form and a sign-in link. */
export function PortalSignInSkeleton() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-12">
      <Loading>
        <Skeleton className="h-5 w-36" />
        <Card>
          <CardHeader className="gap-2">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </CardContent>
        </Card>
      </Loading>
    </main>
  );
}
