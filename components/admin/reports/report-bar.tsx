"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { DateRangePicker } from "@/components/blocks/date-picker";
import { SelectBox, type Choice } from "@/components/blocks/select-box";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { OLDEST_DAY, REPORT_RANGES, type RangeKey, type ReportRange } from "@/lib/reports/range";

export type ReportFilter = { key: string; label: string; value: string; options: Choice[] };

type Value = Pick<ReportRange, "range" | "from" | "to" | "compare" | "label" | "beforeLabel" | "today">;

/**
 * The one date bar every report shares: a period, or dates you choose, and a
 * switch to set the period before beside it. Some reports add their own
 * filters. Everything lives in the address, so a report can be bookmarked.
 */
export function ReportBar({ value, filters = [], compare = true }: { value: Value; filters?: ReportFilter[]; compare?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  const go = (next: Partial<{ range: RangeKey; from: string; to: string; compare: boolean }>, filterChange?: [string, string]) => {
    const merged = { ...value, ...next };
    const search = new URLSearchParams();
    if (merged.range !== "month") search.set("range", merged.range);
    if (merged.range === "custom") {
      search.set("from", merged.from);
      search.set("to", merged.to);
    }
    if (merged.compare) search.set("compare", "1");
    for (const f of filters) {
      const v = filterChange && filterChange[0] === f.key ? filterChange[1] : f.value;
      if (v) search.set(f.key, v);
    }
    const text = search.toString();
    start(() => router.push(`${pathname}${text ? `?${text}` : ""}`, { scroll: false }));
  };

  return (
    <div role="group" aria-label="Dates and filters" aria-busy={pending || undefined} className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={value.range === "custom" ? "" : value.range}
        onValueChange={(v) => v && go({ range: v as RangeKey })}
        aria-label="Period"
        className="flex-wrap"
      >
        {REPORT_RANGES.filter(([key]) => key !== "custom").map(([key, label]) => (
          <ToggleGroupItem key={key} value={key}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="w-auto min-w-44">
        <DateRangePicker
          aria-label="Choose dates"
          from={value.range === "custom" ? value.from : undefined}
          to={value.range === "custom" ? value.to : undefined}
          min={OLDEST_DAY}
          max={value.today}
          placeholder="Choose dates"
          className="h-8"
          onValueChange={({ from, to }) => go({ range: "custom", from, to })}
        />
      </div>
      {filters.map((f) => (
        <SelectBox key={f.key} aria-label={f.label} size="sm" className="w-auto min-w-40" value={f.value} options={f.options} onValueChange={(v) => go({}, [f.key, v])} />
      ))}
      {compare && (
        <div className="flex items-center gap-2">
          <Switch id="report-compare" checked={value.compare} onCheckedChange={(checked) => go({ compare: checked })} />
          <Label htmlFor="report-compare" className="font-normal">
            Compare with {value.beforeLabel}
          </Label>
        </div>
      )}
      <span className="ml-auto flex items-center gap-2 text-sm font-medium text-muted-foreground" aria-live="polite">
        {pending && <Spinner aria-hidden="true" />}
        {pending ? "Updating" : value.label}
      </span>
    </div>
  );
}
