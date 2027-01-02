import { cn } from "cn";
import { ChartSkeleton, Loading, PageHeaderSkeleton, SkeletonText, StatGridSkeleton, TableSkeleton } from "@/components/blocks/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * One loading screen per admin page, each drawn in the shape of the page it
 * stands in for, so nothing jumps when the real page arrives.
 */

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/* ------------------------------------------------------------ Pieces */

/** A label over an input, or over a text area when `tall`. */
function Field({ tall, className }: { tall?: boolean | string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className={cn("w-full", tall === true ? "h-28" : tall || "h-9")} />
    </div>
  );
}

function Fields({ count, columns = 2 }: { count: number; columns?: 2 | 3 | 4 }) {
  return (
    <div className={cn("grid gap-5", columns === 2 && "md:grid-cols-2", columns === 3 && "md:grid-cols-3", columns === 4 && "sm:grid-cols-2 lg:grid-cols-4")}>
      {range(count).map((i) => (
        <Field key={i} />
      ))}
    </div>
  );
}

function Lines({ count }: { count: number }) {
  return <SkeletonText lines={count} />;
}

/** A Card with a title and hint, like the editors' Panel. */
function PanelSkeleton({ children, hint = true }: { children: React.ReactNode; hint?: boolean }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Skeleton className="h-6 w-48" />
        {hint && <Skeleton className="h-4 w-80 max-w-full" />}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">{children}</CardContent>
    </Card>
  );
}

/** A Section card from the kit: its title, an optional line under it, then the body. */
function SectionSkeleton({ children, hint = false, className }: { children?: React.ReactNode; hint?: boolean; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader className="gap-2">
        <SkeletonText lines={1} size="title" className="w-44" />
        {hint && <SkeletonText lines={1} className="w-80 max-w-full" />}
      </CardHeader>
      {children && <CardContent className="flex flex-col gap-4">{children}</CardContent>}
    </Card>
  );
}

/** The CRM tab row: five tabs on the left, "Add a lead" on the right. */
function CrmTabsSkeleton() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1 rounded-lg bg-muted p-1">
        {["w-12", "w-15", "w-12", "w-16", "w-12"].map((w, i) => (
          <Skeleton key={i} className={cn("h-7 bg-background", w)} />
        ))}
      </div>
      <Skeleton className="h-8 w-28" />
    </div>
  );
}

/** The bar fixed to the bottom of every editor, with its save button. */
function SaveBarSkeleton() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-card md:left-(--sidebar-width) md:group-has-data-[collapsible=icon]/sidebar-wrapper:left-(--sidebar-width-icon)">
      <div className="flex min-h-18 items-center gap-5 px-5 py-3 md:px-10">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="ml-auto h-10 w-32" />
      </div>
    </div>
  );
}

/** A CRM page: title, the tab row, then the page's own blocks. */
function CrmPage({ lines = 1, tabs = true, actions = 0, children }: { lines?: number; /** The Today, Pipeline, Leads and Approve tabs, on the daily sales pages only. */ tabs?: boolean; actions?: number; children: React.ReactNode }) {
  return (
    <Loading>
      <PageHeaderSkeleton actions={actions || false} lines={lines} />
      {tabs && <CrmTabsSkeleton />}
      {children}
    </Loading>
  );
}

/** An editor page: title, its panels, and the save bar. */
function EditorPage({ actions = 0, children }: { actions?: number; children: React.ReactNode }) {
  return (
    <Loading className="pb-28">
      <PageHeaderSkeleton actions={actions} />
      {children}
      <SaveBarSkeleton />
    </Loading>
  );
}

function ListCard({ rows = 4 }: { rows?: number }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Skeleton className="h-6 w-40" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {range(rows).map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-5 flex-1" />
            <Skeleton className="h-5 w-12" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** A Section holding a BarList: each row a label and number over a bar. */
function BarListCard({ rows = 5, hint = false }: { rows?: number; hint?: boolean }) {
  return (
    <SectionSkeleton hint={hint}>
      {range(rows).map((i) => (
        <div key={i} className="flex flex-col gap-2 py-1">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className={cn("h-4", ["w-32", "w-24", "w-40", "w-28", "w-20", "w-36"][i % 6])} />
            <Skeleton className="h-4 w-8" />
          </div>
          <Skeleton className="h-2 rounded-full" style={{ width: `${100 - i * (70 / rows)}%` }} />
        </div>
      ))}
    </SectionSkeleton>
  );
}

/** A ColumnChartCard: title, the chart/table switch, and the chart. */
function ColumnChartCard({ height = 224, hint = true }: { height?: number; hint?: boolean }) {
  return <ChartSkeleton height={height} hint={hint} />;
}

/* ------------------------------------------------------------- Pages */

/** Overview: money this month, work to do, then leads by stream beside visitors and the pipeline. */
export function OverviewSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={2} lines={2} />
      <SectionSkeleton>
        <SkeletonText lines={3} />
      </SectionSkeleton>
      {range(2).map((i) => (
        <div key={i} className="flex flex-col gap-3">
          <Skeleton className="h-6 w-44" />
          <StatGridSkeleton />
        </div>
      ))}
      <div className="grid gap-6 lg:grid-cols-2">
        <BarListCard rows={3} />
        <ChartSkeleton height={260} />
        <ChartSkeleton height={260} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {range(2).map((i) => (
          <Card key={i}>
            <CardHeader className="gap-2">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
    </Loading>
  );
}

export function CrmTodaySkeleton() {
  return (
    <CrmPage lines={2}>
      <SectionSkeleton hint>
        <SkeletonText lines={3} />
      </SectionSkeleton>
      <div className="flex flex-col gap-4">
        <SkeletonText lines={1} size="title" className="w-72 max-w-full" />
        <StatGridSkeleton progress />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ListCard rows={5} />
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader className="gap-3">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-9 w-24" />
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {range(6).map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </CardContent>
          </Card>
          <ListCard rows={2} />
        </div>
      </div>
      <ColumnChartCard />
      <div className="flex flex-col gap-4">
        <SkeletonText lines={1} size="title" className="w-52" />
        <div className="grid gap-6 md:grid-cols-2">
          {range(4).map((i) => (
            <ColumnChartCard key={i} height={160} hint={false} />
          ))}
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <BarListCard rows={7} hint />
        <BarListCard rows={4} hint />
      </div>
    </CrmPage>
  );
}

export function PipelineSkeleton() {
  return (
    <CrmPage lines={2}>
      <div className="flex gap-4 overflow-hidden">
        {range(7).map((col) => (
          <div key={col} className="flex w-68 shrink-0 flex-col gap-3 rounded-lg bg-paper p-3">
            <div className="flex flex-col gap-2 px-1">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-4 w-40" />
            </div>
            {range(col < 3 ? 3 - col : 1).map((i) => (
              <Skeleton key={i} className="h-20 bg-background" />
            ))}
          </div>
        ))}
      </div>
    </CrmPage>
  );
}

export function PaymentsSkeleton() {
  return (
    <CrmPage lines={2} tabs={false}>
      <StatGridSkeleton />
      <TableSkeleton rows={6} columns={5} />
    </CrmPage>
  );
}

/** A list of money lines: a name with a line under it, then the amount and two small buttons. */
function MoneyRows({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col divide-y">
      {range(rows).map((i) => (
        <div key={i} className="flex items-center gap-4 py-2.5">
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3.5 w-52 max-w-full" />
          </div>
          <Skeleton className="h-4 w-16" />
          <Skeleton className="size-8 rounded-md" />
          <Skeleton className="size-8 rounded-md" />
        </div>
      ))}
    </div>
  );
}

/** Sales: four month totals, then the table of sales. */
export function SalesSkeleton() {
  return (
    <CrmPage lines={2} tabs={false} actions={2}>
      <StatGridSkeleton />
      <TableSkeleton rows={6} columns={6} />
    </CrmPage>
  );
}

/** One sale: where the money goes beside its lines, then payments and details. */
export function SaleSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={1} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionSkeleton hint>
          <div className="flex flex-col gap-3">
            {range(6).map((i) => (
              <div key={i} className="flex justify-between gap-4">
                <Skeleton className={cn("h-4", i === 0 || i === 4 ? "w-28" : "w-44")} />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
          <Skeleton className="h-16 w-full" />
        </SectionSkeleton>
        <SectionSkeleton hint>
          <MoneyRows rows={3} />
          <Fields count={4} />
        </SectionSkeleton>
      </div>
      <SectionSkeleton hint>
        <MoneyRows rows={2} />
      </SectionSkeleton>
      <SectionSkeleton hint>
        <Field />
        <Fields count={4} />
      </SectionSkeleton>
    </Loading>
  );
}

/** Money settings: payment methods beside the tax. */
export function MoneySettingsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={2} />
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <SectionSkeleton hint>
          <MoneyRows rows={3} />
          <Fields count={3} columns={3} />
        </SectionSkeleton>
        <SectionSkeleton hint>
          <Field className="w-48" />
        </SectionSkeleton>
      </div>
    </Loading>
  );
}

/** Team and partners: four money totals, then the table of people. */
export function PeopleSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={3} lines={2} />
      <StatGridSkeleton />
      <TableSkeleton rows={6} columns={6} />
    </Loading>
  );
}

/** One person: their money, their sales, then payouts beside the pay rule. */
export function PersonSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={2} lines={1} />
      <StatGridSkeleton />
      <SectionSkeleton hint>
        <TableSkeleton rows={3} columns={5} />
      </SectionSkeleton>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionSkeleton hint>
          <MoneyRows rows={2} />
          <Fields count={4} />
        </SectionSkeleton>
        <SectionSkeleton hint>
          <Lines count={2} />
          <Fields count={2} />
          <Skeleton className="h-12 w-full" />
        </SectionSkeleton>
      </div>
    </Loading>
  );
}

/** Pay rules: one rule editor per role, side by side. */
export function PayRulesSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={2} />
      <div className="grid items-start gap-6 xl:grid-cols-3">
        {range(3).map((i) => (
          <SectionSkeleton key={i}>
            <Lines count={1} />
            <Skeleton className="h-6 w-64" />
            <Fields count={2} />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-9 w-28" />
          </SectionSkeleton>
        ))}
      </div>
    </Loading>
  );
}

/** Payouts: totals, then who to pay beside what was paid. */
export function PayoutsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={2} />
      <StatGridSkeleton />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionSkeleton>
          <MoneyRows rows={3} />
        </SectionSkeleton>
        <SectionSkeleton>
          <MoneyRows rows={4} />
        </SectionSkeleton>
      </div>
    </Loading>
  );
}

export function LeadsSkeleton() {
  return (
    <CrmPage>
      <TableSkeleton rows={8} columns={5} />
    </CrmPage>
  );
}

/** Clients: four totals, the step filter, then the table of clients. */
export function ClientsSkeleton() {
  return (
    <CrmPage lines={2}>
      <div className="flex flex-col gap-6">
        <StatGridSkeleton />
        <TableSkeleton rows={6} columns={5} filters={3} />
      </div>
    </CrmPage>
  );
}

export function InboxSkeleton() {
  return (
    <CrmPage>
      {range(3).map((i) => (
        <Card key={i}>
          <CardHeader className="flex flex-row items-center gap-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="ml-auto h-4 w-24" />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Skeleton className="h-5 w-2/3" />
            <Lines count={3} />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-8 w-20" />
            </div>
          </CardContent>
        </Card>
      ))}
    </CrmPage>
  );
}

export function CrmImportSkeleton() {
  return (
    <CrmPage tabs={false}>
      <SectionSkeleton>
        <Lines count={2} />
        <div className="grid gap-5 md:grid-cols-2">
          <Field />
          <div className="grid grid-cols-2 gap-4">
            <Field />
            <Field />
          </div>
        </div>
        <Field tall="h-36" />
        <Skeleton className="h-8 w-20" />
      </SectionSkeleton>
      <SectionSkeleton>
        <Lines count={3} />
        <Skeleton className="h-10 w-40" />
      </SectionSkeleton>
    </CrmPage>
  );
}

/** Log an order: the title with its button, then the order form. */
export function OrderSkeleton() {
  return (
    <CrmPage tabs={false} lines={2} actions={1}>
      <SectionSkeleton className="max-w-3xl">
        <Fields count={6} />
        <Field tall="h-20" />
        <Skeleton className="h-8 w-32" />
      </SectionSkeleton>
    </CrmPage>
  );
}

export function CrmEmailSkeleton() {
  return (
    <CrmPage tabs={false}>
      <SectionSkeleton>
        <div className="flex flex-col gap-3">
          {range(5).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-64 max-w-[40%]" />
              <Skeleton className="h-5 flex-1" />
            </div>
          ))}
        </div>
        <Skeleton className="h-10 w-52" />
      </SectionSkeleton>
      <SectionSkeleton>
        <StatGridSkeleton />
        <Skeleton className="h-4 w-80 max-w-full" />
      </SectionSkeleton>
      <SectionSkeleton>
        <Skeleton className="h-4 w-96 max-w-full" />
        <Fields count={6} columns={3} />
        <div className="grid gap-5 md:grid-cols-2">
          <Field tall="h-20" />
          <Field tall="h-20" />
        </div>
        <Skeleton className="h-8 w-28" />
      </SectionSkeleton>
      <SectionSkeleton>
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="flex items-end gap-3">
          <Field className="flex-1" />
          <Field className="flex-1" />
          <Skeleton className="h-8 w-14" />
        </div>
      </SectionSkeleton>
      <SectionSkeleton>
        <Skeleton className="h-4 w-80 max-w-full" />
        <Fields count={4} />
        <Field />
        <Skeleton className="h-8 w-16" />
      </SectionSkeleton>
    </CrmPage>
  );
}

export function TemplatesSkeleton() {
  return (
    <CrmPage tabs={false}>
      <SectionSkeleton>
        <Skeleton className="h-10 w-48" />
      </SectionSkeleton>
      <SectionSkeleton>
        <Fields count={2} />
        <Field tall="h-72" />
        <Skeleton className="h-8 w-28" />
      </SectionSkeleton>
    </CrmPage>
  );
}

export function SequencesSkeleton() {
  return (
    <CrmPage tabs={false}>
      <SectionSkeleton>
        <Field />
        <div className="flex flex-col gap-3">
          {range(4).map((i) => (
            <div key={i} className="grid grid-cols-[5rem_1fr] items-end gap-3 rounded-lg border p-3 sm:grid-cols-[7rem_9rem_1fr_auto]">
              <Field />
              <Field />
              <Field className="col-span-2 sm:col-span-1" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-36" />
        </div>
      </SectionSkeleton>
    </CrmPage>
  );
}

export function LeadNewSkeleton() {
  return (
    <CrmPage>
      <PanelSkeleton>
        <Fields count={6} />
        <Field tall />
      </PanelSkeleton>
      <PanelSkeleton>
        <Fields count={4} />
      </PanelSkeleton>
      <PanelSkeleton>
        <Fields count={2} />
        <Field tall />
      </PanelSkeleton>
      <Skeleton className="h-9 w-24" />
    </CrmPage>
  );
}

export function LeadDetailSkeleton() {
  return (
    <CrmPage>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg bg-paper p-5 md:p-7">
        <Skeleton className="h-7 w-28 rounded-full" />
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-5 w-36" />
        <Skeleton className="ml-auto h-9 w-32" />
        <div className="flex w-full gap-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <SectionSkeleton>
            <Lines count={3} />
            <Skeleton className="h-9 w-36" />
          </SectionSkeleton>
          <SectionSkeleton>
            <Fields count={4} />
          </SectionSkeleton>
          <SectionSkeleton>
            <Lines count={2} />
          </SectionSkeleton>
        </div>
        <div className="flex flex-col gap-6">
          <SectionSkeleton>
            <Field />
            <Field tall="h-48" />
            <Skeleton className="h-9 w-28" />
          </SectionSkeleton>
          <SectionSkeleton>
            <Lines count={2} />
          </SectionSkeleton>
        </div>
      </div>
    </CrmPage>
  );
}

export function ProjectsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={2} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Skeleton className="h-9 w-full sm:w-72" />
        <div className="flex flex-wrap gap-2">
          {["w-12", "w-14", "w-16", "w-28", "w-32"].map((w, i) => (
            <Skeleton key={i} className={cn("h-9", w)} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {range(7).map((i) => (
          <div key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-paper p-2.5 pr-5">
            <Skeleton className="h-12 w-14" />
            <Skeleton className="h-14 w-22 rounded-none" />
            <div className="flex min-w-0 flex-[1_1_13rem] flex-col gap-2">
              <Skeleton className="h-5 w-44 max-w-full" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-9 w-22" />
              <Skeleton className="h-9 w-20" />
              <Skeleton className="h-9 w-20" />
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

export function ProjectEditorSkeleton() {
  return (
    <EditorPage actions={1}>
      <PanelSkeleton hint={false}>
        <Fields count={2} />
        <Field />
        <Fields count={2} />
        <div className="grid gap-5 md:grid-cols-2">
          {range(4).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-5 w-9 rounded-full" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
      </PanelSkeleton>
      <PanelSkeleton hint={false}>
        <Field tall="h-40" />
        <Field />
      </PanelSkeleton>
      <PanelSkeleton hint={false}>
        <div className="grid gap-4 sm:grid-cols-3">
          {range(3).map((i) => (
            <Skeleton key={i} className="aspect-video" />
          ))}
        </div>
      </PanelSkeleton>
    </EditorPage>
  );
}

export function GithubImportSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} lines={2} />
      <div className="flex flex-col divide-y rounded-lg border">
        {range(5).map((i) => (
          <div key={i} className="flex items-center gap-4 p-5">
            <Skeleton className="size-5" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-12 w-44" />
    </Loading>
  );
}

export function MediaSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      <div className="flex items-center gap-3 rounded-lg border-2 border-dashed p-4">
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-5 w-28" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {range(8).map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="aspect-video" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

export function MessagesSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} />
      {range(4).map((i) => (
        <Card key={i}>
          <CardHeader className="flex flex-row items-center gap-3">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="ml-auto h-4 w-20" />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Lines count={2} />
            <Skeleton className="h-8 w-32" />
          </CardContent>
        </Card>
      ))}
    </Loading>
  );
}

export function HistorySkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} lines={2} />
      <div className="flex flex-col divide-y rounded-lg border">
        {range(6).map((i) => (
          <div key={i} className="flex items-center gap-4 p-4">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-8 w-24" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

export function ProfileSkeleton() {
  return (
    <EditorPage>
      <PanelSkeleton hint={false}>
        <Fields count={4} />
        <Field tall />
      </PanelSkeleton>
      <PanelSkeleton hint={false}>
        <Field tall="h-40" />
        <Skeleton className="h-40 w-64 max-w-full" />
        <Fields count={2} />
      </PanelSkeleton>
      <PanelSkeleton hint={false}>
        <Fields count={8} />
      </PanelSkeleton>
    </EditorPage>
  );
}

/** A list of repeated blocks inside one panel, like jobs or services. */
function ItemBlocks({ count, children }: { count: number; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      {range(count).map((i) => (
        <div key={i} className="flex gap-3 rounded-lg bg-muted/50 p-4">
          <Skeleton className="h-6 w-4" />
          <div className="flex flex-1 flex-col gap-4">{children}</div>
          <div className="flex flex-col gap-2">
            <Skeleton className="size-5" />
            <Skeleton className="size-5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ExperienceSkeleton() {
  return (
    <EditorPage>
      <PanelSkeleton>
        <ItemBlocks count={3}>
          <Fields count={2} />
          <Fields count={4} columns={4} />
          <Field tall />
        </ItemBlocks>
      </PanelSkeleton>
    </EditorPage>
  );
}

export function SkillsSkeleton() {
  const chips = [8, 6, 5, 9];
  return (
    <EditorPage>
      <PanelSkeleton>
        {chips.map((count, group) => (
          <div key={group} className="flex flex-col gap-2 border-l-4 border-muted pl-4">
            <Skeleton className="h-5 w-20" />
            <div className="flex flex-wrap gap-2 rounded-md border p-2">
              {range(count).map((i) => (
                <Skeleton key={i} className={cn("h-6", ["w-16", "w-20", "w-14", "w-24"][i % 4])} />
              ))}
            </div>
          </div>
        ))}
      </PanelSkeleton>
    </EditorPage>
  );
}

export function ServicesSkeleton() {
  return (
    <EditorPage>
      <PanelSkeleton>
        <ItemBlocks count={4}>
          <Field />
          <Field tall="h-16" />
        </ItemBlocks>
      </PanelSkeleton>
    </EditorPage>
  );
}

export function TextSkeleton() {
  return (
    <EditorPage>
      {[5, 4, 2].map((count, i) => (
        <PanelSkeleton key={i} hint={false}>
          <Fields count={count} />
        </PanelSkeleton>
      ))}
    </EditorPage>
  );
}

export function SeoSkeleton() {
  return (
    <EditorPage>
      <PanelSkeleton>
        <div className="flex flex-col gap-2 rounded-lg border p-4">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-6 w-80 max-w-full" />
          <Lines count={2} />
        </div>
        <Field />
        <Field tall="h-20" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <div className="flex flex-wrap gap-2 rounded-md border p-2">
            {range(10).map((i) => (
              <Skeleton key={i} className={cn("h-6", ["w-28", "w-36", "w-24", "w-32"][i % 4])} />
            ))}
          </div>
        </div>
      </PanelSkeleton>
      <PanelSkeleton>
        <Lines count={2} />
        <Field />
      </PanelSkeleton>
    </EditorPage>
  );
}

export function SecuritySkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} lines={2} />
      <PanelSkeleton>
        <Lines count={2} />
        <Skeleton className="h-9 w-40" />
      </PanelSkeleton>
      <PanelSkeleton>
        {range(3).map((i) => (
          <div key={i} className="flex items-center gap-4 rounded-lg border p-4">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
            <Skeleton className="h-8 w-24" />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-9 w-40" />
        </div>
      </PanelSkeleton>
    </Loading>
  );
}

export function AnalyticsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} lines={3} />
      <Skeleton className="h-10 w-full rounded-lg sm:w-[30rem]" />
      <Card>
        <CardContent className="grid grid-cols-2 gap-4 lg:grid-cols-4 2xl:grid-cols-8">
          {range(7).map((i) => (
            <Field key={i} className={i === 0 ? "col-span-2" : undefined} />
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-6">
          <div className="flex items-start justify-between gap-4">
            <div className="grid grid-cols-2 gap-x-5 md:flex md:gap-x-10">
              {range(2).map((i) => (
                <div key={i} className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-10 w-16" />
                  <Skeleton className="h-4 w-36" />
                </div>
              ))}
            </div>
            <div className="flex gap-1.5">
              <Skeleton className="size-8 rounded-md" />
              <Skeleton className="size-8 rounded-md" />
            </div>
          </div>
          <Skeleton className="h-60 w-full" />
        </CardContent>
      </Card>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <BarListCard rows={8} />
          <BarListCard rows={6} />
        </div>
        <div className="flex flex-col gap-6">
          <BarListCard rows={5} />
          <BarListCard rows={3} />
        </div>
      </div>
    </Loading>
  );
}

export function KitSkeleton() {
  return (
    <Loading className="gap-8">
      <PageHeaderSkeleton actions={false} lines={2} crumbs />
      {range(3).map((i) => (
        <PanelSkeleton key={i}>
          <div className="flex flex-wrap gap-2">
            {range(5).map((b) => (
              <Skeleton key={b} className="h-8 w-24" />
            ))}
          </div>
          <Fields count={2} />
        </PanelSkeleton>
      ))}
    </Loading>
  );
}

/** Emails: the look editor (logo tiles and settings beside the live preview), then one card per automatic email. */
export function EmailsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={2} />
      <SectionSkeleton hint>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="flex flex-col gap-4">
            <Skeleton className="h-4 w-28" />
            <div className="grid grid-cols-2 gap-2">
              {range(8).map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
            <Skeleton className="h-4 w-32" />
            <div className="grid grid-cols-2 gap-2">
              {range(6).map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
            <Fields count={4} />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <Skeleton className="h-8 flex-1" />
              <Skeleton className="h-8 w-32" />
            </div>
            <Skeleton className="h-[560px] w-full" />
          </div>
        </div>
      </SectionSkeleton>
      <div className="flex flex-col gap-2">
        <SkeletonText lines={1} size="title" className="w-72 max-w-full" />
        <SkeletonText lines={1} className="w-[32rem] max-w-full" />
      </div>
      {range(2).map((i) => (
        <Card key={i}>
          <CardHeader className="gap-2">
            <SkeletonText lines={1} size="title" className="w-64 max-w-full" />
            <SkeletonText lines={1} size="small" className="w-48" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-[560px] w-full" />
          </CardContent>
        </Card>
      ))}
    </Loading>
  );
}

/** Business costs and Work in progress: totals, then a table with a filter. */
export function CostsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={2} lines={1} />
      <StatGridSkeleton />
      <TableSkeleton rows={6} columns={5} />
    </Loading>
  );
}

/** The lead finder: title, four totals, the search form, then a few result rows. */
export function FinderSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={1} />
      <StatGridSkeleton />
      <SectionSkeleton>
        <Fields count={3} columns={3} />
        <Skeleton className="mt-4 h-9 w-40" />
      </SectionSkeleton>
      <div className="mt-6 flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    </Loading>
  );
}

export function WorkSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={false} lines={2} />
      <StatGridSkeleton />
      <TableSkeleton rows={6} columns={6} />
    </Loading>
  );
}

/** A report: its tabs, the date bar, four totals, a chart beside a table, then more tables. */
export function ReportSkeleton({ actions = 0 }: { actions?: number }) {
  return (
    <Loading>
      <PageHeaderSkeleton actions={actions || false} lines={2} />
      <Skeleton className="mb-4 h-10 w-full rounded-lg sm:w-[30rem]" />
      <Skeleton className="mb-6 h-14 w-full rounded-xl" />
      <StatGridSkeleton />
      <div className="mb-6 grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <ChartSkeleton height={260} />
        <TableSkeleton rows={6} columns={3} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <TableSkeleton rows={4} columns={5} />
        <TableSkeleton rows={4} columns={3} />
      </div>
    </Loading>
  );
}

/** A lead stream: the date bar, four totals, where leads came from beside the open leads. */
export function StreamSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={2} lines={2} />
      <Skeleton className="mb-6 h-14 w-full rounded-xl" />
      <StatGridSkeleton />
      <div className="grid items-start gap-6 xl:grid-cols-[2fr_3fr]">
        <BarListCard rows={5} />
        <TableSkeleton rows={6} columns={4} />
      </div>
    </Loading>
  );
}

/* ------------------------------------------------------------ Documents */

/** A document page drawn small: logo, title, the who-and-when row, then paragraphs. */
function SheetSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-5 rounded-lg border bg-muted/40 p-5", className)}>
      <div className="flex flex-col gap-5 rounded-xl border bg-card p-8">
        <Skeleton className="h-6 w-36" />
        <SkeletonText lines={1} size="small" className="w-20" />
        <SkeletonText lines={1} size="display" className="w-3/4" />
        <div className="grid grid-cols-3 gap-4 border-y py-4">
          {range(3).map((i) => (
            <SkeletonText key={i} lines={3} size="small" />
          ))}
        </div>
        <SkeletonText lines={4} />
        <Skeleton className="h-28 w-full" />
        <SkeletonText lines={3} />
      </div>
    </div>
  );
}

/** Templates: one card per template, the editor beside its preview. */
export function DocTemplatesSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={2} />
      {range(2).map((i) => (
        <Card key={i}>
          <CardHeader className="gap-2">
            <SkeletonText lines={1} size="title" className="w-56 max-w-full" />
            <SkeletonText lines={1} size="small" className="w-96 max-w-full" />
          </CardHeader>
          <CardContent className="grid gap-6 xl:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Skeleton className="h-8 w-80 max-w-full" />
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-8 w-32" />
            </div>
            <SheetSkeleton />
          </CardContent>
        </Card>
      ))}
    </Loading>
  );
}

/** One proposal: the editor on the left, the live document on the right. */
export function DocEditorSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={3} lines={1} crumbs />
      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <SectionSkeleton>
          <Fields count={2} />
          <Skeleton className="h-8 w-80 max-w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-32 w-full" />
          <Fields count={4} />
          <Skeleton className="h-40 w-full" />
        </SectionSkeleton>
        <SheetSkeleton />
      </div>
    </Loading>
  );
}

/** Business details: the header, then one card of fields and a note box. */
export function DetailsSkeleton() {
  return (
    <Loading>
      <PageHeaderSkeleton actions={1} lines={2} />
      <SectionSkeleton hint>
        <Fields count={8} />
        <Field tall />
        <Skeleton className="h-9 w-32" />
      </SectionSkeleton>
    </Loading>
  );
}
