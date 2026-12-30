"use client";

import { useEffect, useId, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon, EyeIcon, EyeOffIcon, LockIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText, InputGroupTextarea } from "@/components/ui/input-group";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useZodForm } from "./form";

/**
 * Fields for ZodForm. Each one shows its label, an optional hint, and its own
 * error under it, with aria-invalid and aria-describedby set for screen readers.
 *
 * Inside a ZodForm a field takes its error and its typed value from the form by
 * `name`. On its own (or in a hand-built editor) pass `error`, `value` and
 * `onChange` yourself; the look and behaviour stay the same.
 */

type Base = {
  name: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Overrides the form's error for this field. */
  error?: string;
  /** Adds "(optional)" after the label. */
  optional?: boolean;
  className?: string;
};

/** Ids, error and the blur check for one field. */
function useFieldState(name: string, explicitError?: string) {
  const form = useZodForm();
  const id = `${useId()}-${name.replace(/[^\w-]/g, "-")}`;
  const error = explicitError ?? form?.errors[name];
  const describedBy = [error && `${id}-error`, `${id}-description`].filter(Boolean).join(" ");
  return {
    id,
    error,
    invalid: Boolean(error),
    defaultValue: form?.values[name],
    /** True when the server sent back what was typed: then a tick box that is missing was unticked. */
    echoed: Boolean(form && Object.keys(form.values).length),
    validate: () => form?.validate(name),
    control: { id, name, "aria-invalid": Boolean(error) || undefined, "aria-describedby": describedBy },
  };
}

function Label({ htmlFor, label, optional }: { htmlFor?: string; label: React.ReactNode; optional?: boolean }) {
  return (
    <FieldLabel htmlFor={htmlFor}>
      {label}
      {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
    </FieldLabel>
  );
}

function Hints({ id, description, error }: { id: string; description?: React.ReactNode; error?: string }) {
  return (
    <>
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </>
  );
}

/* --------------------------------------------------------------- Text */

type TextFieldProps = Base &
  Omit<React.ComponentProps<"input">, "name"> & {
    /** An icon inside the box, before the text. */
    icon?: LucideIcon;
    /** Text before or after the value, e.g. "$" or "USD". */
    prefix?: string;
    suffix?: string;
    /** Something clickable at the end of the box. */
    end?: React.ReactNode;
  };

export function TextField({ name, label, description, error: explicitError, optional, className, icon: Icon, prefix, suffix, end, onBlur, ...input }: TextFieldProps) {
  const field = useFieldState(name, explicitError);
  return (
    <Field data-invalid={field.invalid || undefined} className={className}>
      <Label htmlFor={field.id} label={label} optional={optional} />
      <InputGroup>
        {(Icon || prefix) && (
          <InputGroupAddon>
            {Icon && <Icon aria-hidden />}
            {prefix && <InputGroupText>{prefix}</InputGroupText>}
          </InputGroupAddon>
        )}
        <InputGroupInput
          {...field.control}
          {...input}
          defaultValue={input.value === undefined ? (field.echoed ? (field.defaultValue ?? "") : input.defaultValue) : undefined}
          onBlur={(event) => {
            field.validate();
            onBlur?.(event);
          }}
        />
        {(suffix || end) && (
          <InputGroupAddon align="inline-end">
            {suffix && <InputGroupText>{suffix}</InputGroupText>}
            {end}
          </InputGroupAddon>
        )}
      </InputGroup>
      <Hints id={field.id} description={description} error={field.error} />
    </Field>
  );
}

/** A password box with a lock icon and a button to show or hide what is typed. */
export function PasswordField({ autoComplete = "current-password", ...props }: Omit<TextFieldProps, "type" | "icon" | "end">) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? "text" : "password"}
      icon={LockIcon}
      autoComplete={autoComplete}
      autoCapitalize="none"
      spellCheck={false}
      end={
        <InputGroupButton size="icon-xs" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </InputGroupButton>
      }
    />
  );
}

type TextareaFieldProps = Base & Omit<React.ComponentProps<"textarea">, "name"> & { /** Shows "12 / 500" when maxLength is set. */ counter?: boolean };

export function TextareaField({ name, label, description, error: explicitError, optional, className, counter = true, onBlur, onChange, ...textarea }: TextareaFieldProps) {
  const field = useFieldState(name, explicitError);
  const initial = textarea.value === undefined ? (field.echoed ? (field.defaultValue ?? "") : textarea.defaultValue) : undefined;
  const start = String(textarea.value ?? initial ?? "");
  const [length, setLength] = useState(start.length);
  const showCount = counter && textarea.maxLength;
  return (
    <Field data-invalid={field.invalid || undefined} className={className}>
      <Label htmlFor={field.id} label={label} optional={optional} />
      <InputGroup>
        <InputGroupTextarea
          {...field.control}
          {...textarea}
          defaultValue={initial}
          // The box grows with its text; rows sets how tall it starts.
          style={{ minHeight: `${(textarea.rows ?? 3) * 1.5 + 1}rem`, ...textarea.style }}
          onBlur={(event) => {
            field.validate();
            onBlur?.(event);
          }}
          onChange={(event) => {
            setLength(event.target.value.length);
            onChange?.(event);
          }}
        />
        {showCount && (
          <InputGroupAddon align="block-end">
            <InputGroupText className="ml-auto tabular-nums" aria-live="off">
              {length} / {textarea.maxLength}
            </InputGroupText>
          </InputGroupAddon>
        )}
      </InputGroup>
      <Hints id={field.id} description={description} error={field.error} />
    </Field>
  );
}

/* ------------------------------------------------------------ Choices */

export type Option = { value: string; label: React.ReactNode; description?: React.ReactNode; disabled?: boolean };

type SelectFieldProps = Base & {
  options: Option[];
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
};

export function SelectField({ name, label, description, error: explicitError, optional, className, options, placeholder = "Choose one", value, defaultValue, onValueChange, disabled, required }: SelectFieldProps) {
  const field = useFieldState(name, explicitError);
  // A large form opens its list under the box, as wide as the box, instead of over it.
  const large = useZodForm()?.size === "lg";
  return (
    <Field data-invalid={field.invalid || undefined} className={className}>
      <Label htmlFor={field.id} label={label} optional={optional} />
      <Select
        name={name}
        value={value}
        defaultValue={value === undefined ? (field.echoed ? field.defaultValue : defaultValue) || undefined : undefined}
        onValueChange={(next) => {
          onValueChange?.(next);
          queueMicrotask(field.validate);
        }}
        disabled={disabled}
        required={required}
      >
        <SelectTrigger id={field.id} aria-invalid={field.control["aria-invalid"]} aria-describedby={field.control["aria-describedby"]} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent {...(large ? { position: "popper" as const, sideOffset: 6, "data-size": "lg" } : {})}>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Hints id={field.id} description={description} error={field.error} />
    </Field>
  );
}

type RadioFieldProps = Base & { options: Option[]; value?: string; defaultValue?: string; onValueChange?: (value: string) => void; orientation?: "vertical" | "horizontal" };

export function RadioField({ name, label, description, error: explicitError, className, options, value, defaultValue, onValueChange, orientation = "vertical" }: RadioFieldProps) {
  const field = useFieldState(name, explicitError);
  return (
    <FieldSet data-invalid={field.invalid || undefined} className={className}>
      <FieldLegend variant="label">{label}</FieldLegend>
      {description && <FieldDescription id={`${field.id}-description`}>{description}</FieldDescription>}
      <RadioGroup
        name={name}
        value={value}
        defaultValue={value === undefined ? (field.echoed ? field.defaultValue : defaultValue) : undefined}
        onValueChange={(next) => {
          onValueChange?.(next);
          queueMicrotask(field.validate);
        }}
        aria-invalid={field.control["aria-invalid"]}
        aria-describedby={field.control["aria-describedby"]}
        className={cn(orientation === "horizontal" && "flex flex-wrap gap-x-6")}
      >
        {options.map((option) => {
          const id = `${field.id}-${option.value}`;
          return (
            <Field key={option.value} orientation="horizontal" data-disabled={option.disabled || undefined}>
              <RadioGroupItem id={id} value={option.value} disabled={option.disabled} />
              <FieldContent>
                <FieldLabel htmlFor={id} className="font-normal">
                  {option.label}
                </FieldLabel>
                {option.description && <FieldDescription>{option.description}</FieldDescription>}
              </FieldContent>
            </Field>
          );
        })}
      </RadioGroup>
      {field.error && <FieldError id={`${field.id}-error`}>{field.error}</FieldError>}
    </FieldSet>
  );
}

type ToggleProps = Base & { checked?: boolean; defaultChecked?: boolean; onCheckedChange?: (checked: boolean) => void; disabled?: boolean; value?: string };

/** A tick box with its label beside it. Sends "on" when ticked (use `checkbox()` from lib/validation). */
export function CheckboxField({ name, label, description, error: explicitError, className, checked, defaultChecked, onCheckedChange, disabled, value }: ToggleProps) {
  const field = useFieldState(name, explicitError);
  return (
    <Field orientation="horizontal" data-invalid={field.invalid || undefined} data-disabled={disabled || undefined} className={className}>
      <Checkbox
        {...field.control}
        value={value}
        checked={checked}
        defaultChecked={checked === undefined ? (field.echoed ? field.defaultValue === "on" : defaultChecked) : undefined}
        onCheckedChange={(next) => {
          onCheckedChange?.(next === true);
          queueMicrotask(field.validate);
        }}
        disabled={disabled}
      />
      <FieldContent>
        <FieldLabel htmlFor={field.id} className="font-normal">
          {label}
        </FieldLabel>
        <Hints id={field.id} description={description} error={field.error} />
      </FieldContent>
    </Field>
  );
}

/** An on/off switch, for settings that take effect as a whole. */
export function SwitchField({ name, label, description, error: explicitError, className, checked, defaultChecked, onCheckedChange, disabled }: ToggleProps) {
  const field = useFieldState(name, explicitError);
  return (
    <Field orientation="horizontal" data-invalid={field.invalid || undefined} data-disabled={disabled || undefined} className={className}>
      <FieldContent>
        <FieldLabel htmlFor={field.id}>{label}</FieldLabel>
        <Hints id={field.id} description={description} error={field.error} />
      </FieldContent>
      <Switch
        {...field.control}
        checked={checked}
        defaultChecked={checked === undefined ? (field.echoed ? field.defaultValue === "on" : defaultChecked) : undefined}
        onCheckedChange={(next) => {
          onCheckedChange?.(next);
          queueMicrotask(field.validate);
        }}
        disabled={disabled}
      />
    </Field>
  );
}

/* --------------------------------------------------------------- File */

/** A file picker. Files are never echoed back after an error, so the hint says to pick it again. */
export function FileField({ name, label, description, error: explicitError, optional, className, onChange, ...input }: Base & Omit<React.ComponentProps<"input">, "name" | "type">) {
  const field = useFieldState(name, explicitError);
  return (
    <Field data-invalid={field.invalid || undefined} className={className}>
      <Label htmlFor={field.id} label={label} optional={optional} />
      <Input
        {...field.control}
        {...input}
        type="file"
        onChange={(event) => {
          onChange?.(event);
          queueMicrotask(field.validate);
        }}
      />
      <Hints id={field.id} description={description} error={field.error} />
    </Field>
  );
}

/* --------------------------------------------------------- Date, code */

type DateFieldProps = Base & { value?: string; defaultValue?: string; onValueChange?: (value: string) => void; placeholder?: string; disabled?: boolean };

/** A date picker that sends the day as YYYY-MM-DD under `name`. */
export function DateField({ name, label, description, error: explicitError, optional, className, value, defaultValue, onValueChange, placeholder = "Pick a date", disabled }: DateFieldProps) {
  const field = useFieldState(name, explicitError);
  const [own, setOwn] = useState((field.echoed ? field.defaultValue : defaultValue) ?? "");
  const [open, setOpen] = useState(false);
  const hidden = useRef<HTMLInputElement>(null);
  const start = (field.echoed ? field.defaultValue : defaultValue) ?? "";
  // A form reset (for example after a successful send) clears the picked day too.
  useEffect(() => {
    const form = hidden.current?.form;
    const reset = () => setOwn(start);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [start]);
  const day = value ?? own;
  const date = day ? parseISO(day) : undefined;
  return (
    <Field data-invalid={field.invalid || undefined} className={className}>
      <Label htmlFor={field.id} label={label} optional={optional} />
      <input ref={hidden} type="hidden" name={name} value={day} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={field.id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={field.control["aria-invalid"]}
            aria-describedby={field.control["aria-describedby"]}
            className={cn("w-full justify-start font-normal", !date && "text-muted-foreground")}
          >
            <CalendarIcon data-icon="inline-start" />
            {date ? format(date, "d MMM yyyy") : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            onSelect={(picked) => {
              const next = picked ? format(picked, "yyyy-MM-dd") : "";
              setOwn(next);
              onValueChange?.(next);
              setOpen(false);
              queueMicrotask(field.validate);
            }}
          />
        </PopoverContent>
      </Popover>
      <Hints id={field.id} description={description} error={field.error} />
    </Field>
  );
}

/** A one-time code (for example from an authenticator app). */
export function CodeField({ name, label, description, error: explicitError, className, length = 6, autoFocus }: Base & { length?: number; autoFocus?: boolean }) {
  const field = useFieldState(name, explicitError);
  return (
    <Field data-invalid={field.invalid || undefined} className={className}>
      <Label htmlFor={field.id} label={label} />
      <InputOTP maxLength={length} {...field.control} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" autoFocus={autoFocus} onBlur={field.validate}>
        <InputOTPGroup>
          {Array.from({ length }, (_, i) => (
            <InputOTPSlot key={i} index={i} aria-invalid={field.control["aria-invalid"]} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <Hints id={field.id} description={description} error={field.error} />
    </Field>
  );
}
