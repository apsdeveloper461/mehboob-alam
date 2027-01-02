"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Toggle } from "@/components/ui/toggle";
import { todayHere } from "@/lib/crm/schema";
import { inSpan, OLDEST_DAY, parseRange, type Span } from "@/lib/reports/range";
import { DateRangePicker } from "./date-picker";
import { SelectBox, type Choice } from "./select-box";

/**
 * The one filter bar every list shares: a search box, where things stand, a
 * date, and a person, stream or source. Every choice lives in the web address,
 * so a copied link opens the list filtered the same way, and links from other
 * pages can open it filtered (?show=late, ?stage=replied, ?due=1).
 *
 * The rows are all on the page already, so filtering is instant: the address
 * changes without asking the server again.
 *
 *   <DataTable data={invoices} columns={columns} filters={{
 *     search: { placeholder: "Search by number or client", text: (p) => `${p.invoice_no} ${p.lead_name}` },
 *     status: { label: "Show", options: STATES, initial: "open", test: (p, v) => v === "all" || p.state === v },
 *     date: { label: "Issued", of: (p) => p.issued_on },
 *   }} />
 */
export type ListFilters<T> = {
  /** Put before every key in the address, when a page has two filtered lists (`pay` gives ?pay-q=…). */
  prefix?: string;
  search?: { placeholder: string; text: (row: T) => string };
  /** Where a row stands. `initial` is what shows when the address says nothing. */
  status?: { key?: string; label: string; options: Choice[]; initial: string; test: (row: T, value: string) => boolean };
  /** Narrow by one person, stream, source or kind. "" means any. */
  picks?: { key: string; label: string; anyLabel: string; options: Choice[]; test: (row: T, value: string) => boolean }[];
  /** On/off filters, such as "Due or overdue". */
  toggles?: { key: string; label: string; test: (row: T) => boolean }[];
  /** The day a row belongs to, such as the day it was sent ("Sent"). */
  date?: { label: string; of: (row: T) => string | null | undefined };
};

const PERIODS = [
  ["", "any time"],
  ["month", "this month"],
  ["last_month", "last month"],
  ["3m", "last 3 months"],
  ["year", "this year"],
  ["custom", "choose dates"],
] as const;

/** Every word typed has to be somewhere in the row. */
const matches = (text: string, query: string) => {
  const hay = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
};

export type ListFilterState<T> = ReturnType<typeof useListFilters<T>>;

/** Reads the filters from the address, filters the rows, and writes changes back. Without `spec`, the rows pass through. */
export function useListFilters<T>(spec: ListFilters<T> | undefined, rows: T[]) {
  const params = useSearchParams();
  const pathname = usePathname();
  const name = (key: string) => (spec?.prefix ? `${spec.prefix}-${key}` : key);
  const get = (key: string) => params.get(name(key)) ?? "";
  // The functions in `spec` are new on every render; the filtering below reads the latest ones.
  const latest = useRef(spec);
  latest.current = spec;

  const write = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(name(key), value);
      else next.delete(name(key));
    }
    const text = next.toString();
    window.history.replaceState(null, "", `${pathname}${text ? `?${text}` : ""}${window.location.hash}`);
  };

  // The search box answers at once; the address catches up when typing stops.
  const urlQuery = get("q");
  const [query, setQueryNow] = useState(urlQuery);
  const written = useRef(urlQuery);
  useEffect(() => {
    if (urlQuery !== written.current) {
      written.current = urlQuery;
      setQueryNow(urlQuery);
    }
  }, [urlQuery]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const setQuery = (value: string) => {
    setQueryNow(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      written.current = value.trim();
      write({ q: value.trim() });
    }, 300);
  };

  const statusKey = spec?.status?.key ?? "show";
  const statusFromUrl = get(statusKey);
  const status = spec?.status ? (spec.status.options.some((o) => o.value === statusFromUrl) ? statusFromUrl : spec.status.initial) : "";
  const picks = (spec?.picks ?? []).map((p) => (p.options.some((o) => o.value === get(p.key)) ? get(p.key) : ""));
  const toggles = (spec?.toggles ?? []).map((t) => get(t.key) === "1");
  const period = PERIODS.some(([key]) => key === get("range")) ? get("range") : "";
  const from = get("from");
  const to = get("to");
  const today = todayHere();
  const span: Span | null = spec?.date && period && (period !== "custom" || (from && to)) ? parseRange({ range: period, from, to }, today) : null;

  const picksKey = picks.join("|");
  const togglesKey = toggles.join("|");
  const spanKey = span ? `${span.from}|${span.to}` : "";
  // Kept the same between renders unless a filter or the rows change, so a table doesn't jump back to its first page.
  const shown = useMemo(() => {
    const s = latest.current;
    if (!s) return rows;
    const q = query.trim();
    return rows.filter(
      (row) =>
        (!q || !s.search || matches(s.search.text(row), q)) &&
        (!s.status || s.status.test(row, status)) &&
        (s.picks ?? []).every((p, i) => !picks[i] || p.test(row, picks[i])) &&
        (s.toggles ?? []).every((t, i) => !toggles[i] || t.test(row)) &&
        (!span || !s.date || inSpan(s.date.of(row), span)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- picks, toggles and span are followed through their keys.
  }, [rows, query, status, picksKey, togglesKey, spanKey]);

  const active = Boolean(query.trim() || (spec?.status && status !== spec.status.initial) || picks.some(Boolean) || toggles.some(Boolean) || period);

  const clear = () => {
    clearTimeout(timer.current);
    written.current = "";
    setQueryNow("");
    const keys = ["q", "range", "from", "to", ...(spec?.status ? [statusKey] : []), ...(spec?.picks ?? []).map((p) => p.key), ...(spec?.toggles ?? []).map((t) => t.key)];
    write(Object.fromEntries(keys.map((k) => [k, ""])));
  };

  return {
    shown,
    total: rows.length,
    active,
    clear,
    query,
    setQuery,
    status,
    setStatus: (value: string) => write({ [statusKey]: spec?.status && value === spec.status.initial ? "" : value }),
    picks,
    setPick: (key: string, value: string) => write({ [key]: value }),
    toggles,
    setToggle: (key: string, on: boolean) => write({ [key]: on ? "1" : "" }),
    period,
    from,
    to,
    today,
    setPeriod: (value: string) => write(value === "custom" ? { range: "custom" } : { range: value, from: "", to: "" }),
    setDates: ({ from, to }: { from: string; to: string }) => write({ range: "custom", from, to }),
  };
}

/** The controls for `useListFilters`. Extra buttons for the list go in `children`. */
export function FilterBar<T>({ spec, state, children }: { spec: ListFilters<T>; state: ListFilterState<T>; children?: React.ReactNode }) {
  const f = state;
  return (
    <div role="group" aria-label="Filters" className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {spec.search && (
        <InputGroup className="w-full sm:max-w-xs">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput type="search" value={f.query} onChange={(e) => f.setQuery(e.target.value)} placeholder={spec.search.placeholder} aria-label={spec.search.placeholder} />
        </InputGroup>
      )}
      {spec.status && <SelectBox aria-label={spec.status.label} value={f.status} onValueChange={f.setStatus} options={spec.status.options} className="w-auto min-w-40" />}
      {(spec.picks ?? []).map((p, i) => (
        <SelectBox
          key={p.key}
          aria-label={p.label}
          value={f.picks[i]}
          onValueChange={(v) => f.setPick(p.key, v)}
          options={[{ value: "", label: p.anyLabel }, ...p.options]}
          className="w-auto min-w-36"
        />
      ))}
      {spec.date && (
        <>
          <SelectBox
            aria-label={spec.date.label}
            value={f.period}
            onValueChange={f.setPeriod}
            options={PERIODS.map(([value, label]) => ({ value, label: `${spec.date!.label}: ${label}` }))}
            className="w-auto min-w-40"
          />
          {f.period === "custom" && (
            <DateRangePicker
              aria-label={`${spec.date.label}: choose dates`}
              from={f.from || undefined}
              to={f.to || undefined}
              min={OLDEST_DAY}
              max={f.today}
              placeholder="Pick the days"
              className="w-auto"
              onValueChange={f.setDates}
            />
          )}
        </>
      )}
      {(spec.toggles ?? []).map((t, i) => (
        <Toggle key={t.key} variant="outline" pressed={f.toggles[i]} onPressedChange={(on) => f.setToggle(t.key, on)}>
          {t.label}
        </Toggle>
      ))}
      {children}
      {f.active && (
        <>
          <Button variant="ghost" onClick={f.clear}>
            <XIcon data-icon="inline-start" aria-hidden />
            Clear filters
          </Button>
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {f.shown.length} of {f.total}
          </span>
        </>
      )}
    </div>
  );
}

/** Shown in place of the rows when the filters leave nothing. */
export function NoMatches({ onClear, className }: { onClear: () => void; className?: string }) {
  return (
    <div className={className}>
      <p className="text-muted-foreground">Nothing matches these filters.</p>
      <Button variant="link" className="h-auto px-0" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
