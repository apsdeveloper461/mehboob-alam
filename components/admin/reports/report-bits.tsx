import Link from "next/link";
import { Button } from "@/components/ui/button";
import { change, type ReportRange } from "@/lib/reports/range";

/** The reports, in the order they appear in the menu. Site traffic keeps its own page, with Vercel's dates. */
export const REPORTS = [
  ["money", "/admin/reports/money", "Money"],
  ["funnel", "/admin/reports/funnel", "Funnel"],
  ["sources", "/admin/reports/sources", "Sources"],
  ["outreach", "/admin/reports/outreach", "Outreach"],
  ["people", "/admin/reports/people", "People"],
  ["traffic", "/admin/analytics", "Site traffic"],
] as const;
export type ReportKey = (typeof REPORTS)[number][0];

/** The row of report tabs under each report's title. */
export function ReportTabs({ current }: { current: ReportKey }) {
  return (
    <nav aria-label="Reports" className="mb-4 flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:inline-flex">
      {REPORTS.map(([key, href, label]) => (
        <Button key={key} asChild size="sm" variant={current === key ? "default" : "ghost"}>
          <Link href={href} aria-current={current === key ? "page" : undefined}>
            {label}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

/** A StatCard trend against the period before, only when comparing is switched on. */
export const trendFor = (range: ReportRange, now: number, before: number, goodWhen: "up" | "down" = "up") => (range.compare ? change(now, before, goodWhen) : undefined);

/** A file name for a report's CSV: what it is and the dates it covers. */
export const csvName = (what: string, range: ReportRange) => `${what}-${range.from}-to-${range.to}`;
