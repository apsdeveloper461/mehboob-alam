"use client";

import { useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Days travel as YYYY-MM-DD strings everywhere in the app. */
const toDay = (d: Date) => format(d, "yyyy-MM-dd");
const fromDay = (s?: string) => (s ? parseISO(s) : undefined);
const show = (d: Date) => format(d, "d MMM yyyy");

type Shared = {
  id?: string;
  /** Earliest and latest days that can be picked, as YYYY-MM-DD. */
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

function limits(min?: string, max?: string) {
  const before = fromDay(min);
  const after = fromDay(max);
  const rules = [before && { before }, after && { after }].filter(Boolean) as ({ before: Date } | { after: Date })[];
  return { disabled: rules.length ? rules : undefined, startMonth: before, endMonth: after };
}

function Trigger({ id, empty, disabled, className, children, ...aria }: Pick<Shared, "id" | "disabled" | "className" | "aria-invalid" | "aria-describedby"> & { empty: boolean; children: React.ReactNode }) {
  return (
    <PopoverTrigger asChild>
      <Button id={id} type="button" variant="outline" disabled={disabled} {...aria} className={cn("w-full justify-start font-normal", empty && "text-muted-foreground", className)}>
        <CalendarIcon data-icon="inline-start" />
        <span className="truncate">{children}</span>
      </Button>
    </PopoverTrigger>
  );
}

/**
 * One day, picked from the kit's calendar in a pop-over.
 *
 *   <DatePicker id="due" value={due} onValueChange={setDue} min="2026-01-01" />
 */
export function DatePicker({ value, onValueChange, placeholder = "Pick a date", min, max, ...rest }: Shared & { value?: string; onValueChange: (day: string) => void }) {
  const [open, setOpen] = useState(false);
  const date = fromDay(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Trigger {...rest} empty={!date}>
        {date ? show(date) : placeholder}
      </Trigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          {...limits(min, max)}
          onSelect={(picked) => {
            onValueChange(picked ? toDay(picked) : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * A first and last day, picked on one calendar showing two months. The change
 * is sent once both ends are chosen.
 *
 *   <DateRangePicker from={from} to={to} onValueChange={({ from, to }) => …} max={today} />
 */
export function DateRangePicker({ from, to, onValueChange, placeholder = "Pick the days", min, max, ...rest }: Shared & { from?: string; to?: string; onValueChange: (range: { from: string; to: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  // The first click picks the first day, the second the last; only then is the range sent.
  const clicks = useRef(0);
  const chosen: DateRange | undefined = draft ?? (from ? { from: fromDay(from), to: fromDay(to) } : undefined);
  const label = chosen?.from ? (chosen.to ? `${show(chosen.from)} – ${show(chosen.to)}` : show(chosen.from)) : placeholder;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        clicks.current = 0;
        if (!next) setDraft(undefined);
      }}
    >
      <Trigger {...rest} empty={!chosen?.from}>
        {label}
      </Trigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          numberOfMonths={2}
          selected={chosen}
          defaultMonth={chosen?.from}
          {...limits(min, max)}
          onSelect={(_, day) => {
            // Each opening starts a new range: the first click is the first day, the second the last.
            clicks.current += 1;
            if (clicks.current === 1 || !draft?.from) {
              setDraft({ from: day, to: undefined });
              return;
            }
            const [start, end] = day < draft.from ? [day, draft.from] : [draft.from, day];
            onValueChange({ from: toDay(start), to: toDay(end) });
            setDraft(undefined);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
