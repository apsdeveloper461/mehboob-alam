"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Label, Line, LineChart, Pie, PieChart, XAxis, YAxis } from "recharts";
import { ChartColumnIcon, TableIcon } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/**
 * Chart cards built on shadcn Chart (Recharts). Colours come from --chart-1..5,
 * the design system's layer colours, checked for colour-blind separation.
 * Every chart has a tooltip, a legend when it shows more than one series, and
 * a table view, so the numbers are never shown by colour alone.
 *
 *   <AreaChartCard title="Leads" data={rows} xKey="month" series={[{ key: "leads", label: "Leads" }]} />
 */

export type Series = { key: string; label: string; /** 1–5, picks --chart-N. Defaults to its place in the list. */ color?: 1 | 2 | 3 | 4 | 5 };
type Row = Record<string, string | number>;

type CardProps = {
  title: string;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  data: Row[];
  xKey: string;
  series: Series[];
  /** Formats numbers in the tooltip and table (e.g. dollars). */
  format?: (value: number) => string;
  height?: number;
  className?: string;
};

const configFor = (series: Series[]): ChartConfig =>
  Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: `var(--chart-${s.color ?? (i % 5) + 1})` }]));

function ChartFrame({ title, description, footer, data, xKey, series, format, className, children }: CardProps & { children: React.ReactNode }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        <CardAction>
          <ToggleGroup type="single" size="sm" variant="outline" value={view} onValueChange={(v) => v && setView(v as "chart" | "table")} aria-label={`Show ${title} as`}>
            <ToggleGroupItem value="chart" aria-label="Chart">
              <ChartColumnIcon />
            </ToggleGroupItem>
            <ToggleGroupItem value="table" aria-label="Table">
              <TableIcon />
            </ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>{view === "chart" ? children : <DataView data={data} xKey={xKey} series={series} format={format} />}</CardContent>
      {footer && <CardFooter className="text-sm text-muted-foreground">{footer}</CardFooter>}
    </Card>
  );
}

function DataView({ data, xKey, series, format }: Pick<CardProps, "data" | "xKey" | "series" | "format">) {
  const show = (v: unknown) => (typeof v === "number" ? (format ? format(v) : v.toLocaleString("en-US")) : String(v ?? ""));
  return (
    <div className="max-h-72 overflow-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead />
            {series.map((s) => (
              <TableHead key={s.key} className="text-right">
                {s.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, i) => (
            <TableRow key={`${row[xKey]}-${i}`}>
              <TableCell className="font-medium">{show(row[xKey])}</TableCell>
              {series.map((s) => (
                <TableCell key={s.key} className="text-right tabular-nums">
                  {show(row[s.key])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const tooltip = (format?: (v: number) => string) => (
  <ChartTooltip cursor={false} content={<ChartTooltipContent formatter={format ? (value, name) => <TooltipLine value={format(Number(value))} name={String(name)} /> : undefined} />} />
);

function TooltipLine({ name, value }: { name: string; value: string }) {
  return (
    <span className="flex w-full justify-between gap-4">
      <span className="text-muted-foreground">{name}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </span>
  );
}

const axes = (xKey: string, format?: (v: number) => string) => [
  <CartesianGrid key="grid" vertical={false} />,
  <XAxis key="x" dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />,
  <YAxis key="y" tickLine={false} axisLine={false} width={48} tickFormatter={format ? (v: number) => format(v) : undefined} />,
];

/** Change over time, filled below the line. Stack several series with `stacked`. */
export function AreaChartCard({ stacked = false, height = 240, ...props }: CardProps & { stacked?: boolean }) {
  const { data, xKey, series, format } = props;
  return (
    <ChartFrame {...props}>
      <ChartContainer config={configFor(series)} className="aspect-auto w-full" style={{ height }}>
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }} accessibilityLayer>
          {axes(xKey, format)}
          {tooltip(format)}
          {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
          {series.map((s) => (
            <Area key={s.key} dataKey={s.key} type="monotone" stackId={stacked ? "a" : undefined} stroke={`var(--color-${s.key})`} strokeWidth={2} fill={`var(--color-${s.key})`} fillOpacity={0.18} />
          ))}
        </AreaChart>
      </ChartContainer>
    </ChartFrame>
  );
}

/** Amounts side by side. `horizontal` lays bars across, for long labels. */
export function BarChartCard({ stacked = false, horizontal = false, height = 240, ...props }: CardProps & { stacked?: boolean; horizontal?: boolean }) {
  const { data, xKey, series, format } = props;
  return (
    <ChartFrame {...props}>
      <ChartContainer config={configFor(series)} className="aspect-auto w-full" style={{ height }}>
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ left: 0, right: 8, top: 8 }} barGap={2} accessibilityLayer>
          <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <YAxis dataKey={xKey} type="category" tickLine={false} axisLine={false} width={110} />
              <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={format ? (v: number) => format(v) : undefined} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={format ? (v: number) => format(v) : undefined} />
            </>
          )}
          {tooltip(format)}
          {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId={stacked ? "a" : undefined}
              fill={`var(--color-${s.key})`}
              radius={stacked && i < series.length - 1 ? 0 : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              stroke="var(--card)"
              strokeWidth={stacked ? 2 : 0}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </ChartFrame>
  );
}

/** Trends over time, as lines. */
export function LineChartCard({ height = 240, ...props }: CardProps) {
  const { data, xKey, series, format } = props;
  return (
    <ChartFrame {...props}>
      <ChartContainer config={configFor(series)} className="aspect-auto w-full" style={{ height }}>
        <LineChart data={data} margin={{ left: 0, right: 8, top: 8 }} accessibilityLayer>
          {axes(xKey, format)}
          {tooltip(format)}
          {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--card)", fill: `var(--color-${s.key})` }} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)", fill: `var(--color-${s.key})` }} />
          ))}
        </LineChart>
      </ChartContainer>
    </ChartFrame>
  );
}

/** Parts of a whole (keep it to five parts or fewer), with the total in the middle. */
export function DonutChartCard({ title, description, footer, data, nameKey, valueKey, format, totalLabel = "Total", height = 240, className }: Omit<CardProps, "xKey" | "series"> & { nameKey: string; valueKey: string; totalLabel?: string }) {
  const series: Series[] = data.map((row, i) => ({ key: slug(String(row[nameKey])), label: String(row[nameKey]), color: ((i % 5) + 1) as Series["color"] }));
  const total = data.reduce((sum, row) => sum + Number(row[valueKey] ?? 0), 0);
  // "part" is the config key, so the tooltip and legend show each part's own label and colour.
  const rows = data.map((row, i) => ({ ...row, part: series[i].key, fill: `var(--color-${series[i].key})` }));
  return (
    <ChartFrame title={title} description={description} footer={footer} data={data} xKey={nameKey} series={[{ key: valueKey, label: totalLabel }]} format={format} className={className}>
      <ChartContainer config={configFor(series)} className="mx-auto aspect-square w-full" style={{ maxHeight: height }}>
        <PieChart accessibilityLayer>
          <ChartTooltip cursor={false} content={<ChartTooltipContent nameKey="part" hideLabel />} />
          <Pie data={rows} dataKey={valueKey} nameKey={nameKey} innerRadius="58%" strokeWidth={2} stroke="var(--card)">
            {rows.map((row, i) => (
              <Cell key={i} fill={row.fill} />
            ))}
            <Label
              content={({ viewBox }) =>
                viewBox && "cx" in viewBox ? (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan x={viewBox.cx} y={viewBox.cy} className="fill-foreground text-2xl font-bold">
                      {format ? format(total) : total.toLocaleString("en-US")}
                    </tspan>
                    <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + 22} className="fill-muted-foreground text-xs">
                      {totalLabel}
                    </tspan>
                  </text>
                ) : null
              }
            />
          </Pie>
          <ChartLegend content={<ChartLegendContent nameKey="part" />} className="flex-wrap" />
        </PieChart>
      </ChartContainer>
    </ChartFrame>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
