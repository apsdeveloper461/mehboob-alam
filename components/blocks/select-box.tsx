"use client";

import { cn } from "cn";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type Choice = { value: string; label: React.ReactNode; disabled?: boolean };

/** Radix Select can't hold "" as a value, so an empty choice travels under this name. */
const NONE = "__none__";
const inward = (v: string) => (v === "" ? NONE : v);
const outward = (v: string) => (v === NONE ? "" : v);

/**
 * The kit's dropdown for any list of choices, outside a ZodForm (inside one, use
 * SelectField from components/form). An option whose value is "" works, for
 * "All" or "None". With `name` it also sends its value in a plain form.
 *
 *   <SelectBox id="period" value={range} onValueChange={setRange} options={[{ value: "7d", label: "Last 7 days" }]} />
 */
export function SelectBox({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = "Choose one",
  disabled,
  invalid,
  size,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: Choice[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  size?: "sm" | "default";
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  return (
    <Select
      name={name}
      value={value === undefined ? undefined : inward(value)}
      defaultValue={defaultValue === undefined ? undefined : inward(defaultValue)}
      onValueChange={(v) => onValueChange?.(outward(v))}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} aria-label={ariaLabel} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={cn("w-full min-w-0", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          {options.map((o) => (
            <SelectItem key={o.value || NONE} value={inward(o.value)} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
