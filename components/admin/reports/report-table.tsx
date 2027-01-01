"use client";

import { DownloadIcon } from "lucide-react";
import Link from "next/link";
import { AreaChartCard, BarChartCard, DonutChartCard, type Series } from "@/components/blocks/charts";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money } from "@/lib/crm/money";
import { toCsv, type Kind } from "@/lib/reports/csv";
import { share } from "@/lib/reports/funnel";
import { cn } from "@/lib/utils";

export type { Kind };
/** How a column's numbers are shown: money arrives in cents, parts of a whole as 0 to 1. */
export type ReportColumn = { key: string; label: string; kind?: Kind };
export type ReportRow = Record<string, string | number | null> & { href?: string | null };

const show = (value: string | number | null | undefined, kind: Kind = "text") => {
  if (value == null || value === "") return "–";
  if (typeof value === "string") return value;
  if (kind === "money") return money(value);
  if (kind === "percent") return share(value);
  if (kind === "days") return `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })} ${value === 1 ? "day" : "days"}`;
  return value.toLocaleString("en-US");
};

const formatter = (kind?: Kind) => (kind === "money" ? money : kind === "percent" ? share : undefined);

/* ------------------------------------------------------------------ CSV */

/** Downloads the rows as a CSV file that opens in Excel, Numbers or Google Sheets. */
export function CsvButton({ filename, columns, rows, label = "Download CSV" }: { filename: string; columns: ReportColumn[]; rows: ReportRow[]; label?: string }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={!rows.length}
      onClick={() => {
        // The byte-order mark tells Excel the file is UTF-8, so names with accents survive.
        const blob = new Blob([`\uFEFF${toCsv(columns, rows)}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement("a"), { href: url, download: `${filename}.csv` });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      <DownloadIcon data-icon="inline-start" />
      {label}
    </Button>
  );
}

/* ---------------------------------------------------------------- Table */

/**
 * A report table in its own card, with a CSV download at the top right. The
 * first column links to the row's page when the row has an `href`; a total
 * row goes at the bottom.
 */
export function ReportTable({
  title,
  description,
  columns,
  rows,
  total,
  filename,
  empty = "Nothing in these dates.",
  className,
}: {
  title: string;
  description?: React.ReactNode;
  columns: ReportColumn[];
  rows: ReportRow[];
  total?: ReportRow;
  filename: string;
  empty?: React.ReactNode;
  className?: string;
}) {
  const numeric = (c: ReportColumn) => c.kind && c.kind !== "text";
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        <CardAction>
          <CsvButton filename={filename} columns={columns} rows={total ? [...rows, total] : rows} label="CSV" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((c) => (
                    <TableHead key={c.key} className={cn(numeric(c) && "text-right")}>
                      {c.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, i) => (
                  <TableRow key={`${row[columns[0].key]}-${i}`}>
                    {columns.map((c, j) => (
                      <TableCell key={c.key} className={cn(numeric(c) ? "text-right tabular-nums" : "whitespace-normal", j === 0 && "font-medium")}>
                        {j === 0 && row.href ? (
                          <Link href={row.href} className="underline-offset-4 hover:underline">
                            {show(row[c.key], c.kind)}
                          </Link>
                        ) : (
                          show(row[c.key], c.kind)
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
              {total && (
                <TableFooter>
                  <TableRow>
                    {columns.map((c) => (
                      <TableCell key={c.key} className={cn("font-semibold", numeric(c) && "text-right tabular-nums")}>
                        {show(total[c.key], c.kind)}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* --------------------------------------------------------------- Charts */

type ChartProps = {
  title: string;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  /** Picked here, in the browser, because a page on the server can't hand over a function. */
  format?: Kind;
  height?: number;
  className?: string;
};

/** The kit's chart cards, with numbers shown as money, counts or percentages. Each keeps its chart/table switch. */
export function ReportChart({ type, format, stacked, horizontal, ...props }: ChartProps & { type: "bar" | "area"; stacked?: boolean; horizontal?: boolean }) {
  const f = formatter(format);
  if (type === "area") return <AreaChartCard {...props} format={f} stacked={stacked} />;
  return <BarChartCard {...props} format={f} stacked={stacked} horizontal={horizontal} />;
}

export function ReportDonut({ format, ...props }: Omit<ChartProps, "xKey" | "series"> & { nameKey: string; valueKey: string; totalLabel?: string }) {
  return <DonutChartCard {...props} format={formatter(format)} />;
}
