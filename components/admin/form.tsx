"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import type { z } from "zod";
import { XIcon } from "lucide-react";
import { cn } from "cn";
import type { SaveResult } from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldContent, FieldDescription, FieldError, FieldLabel, Field as UiField } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Switch as UiSwitch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

/* eslint-disable @typescript-eslint/no-explicit-any */

type FormState = {
  value: any;
  errors: Record<string, string>;
  set: (path: string, value: unknown) => void;
};
const FormContext = createContext<FormState | null>(null);

export function useForm() {
  const form = useContext(FormContext);
  if (!form) throw new Error("Use this inside an Editor");
  return form;
}

const read = (value: any, path: string) => path.split(".").reduce((v, k) => v?.[k], value);

function write(value: any, path: string[], next: unknown): any {
  if (path.length === 0) return next;
  const [key, ...rest] = path;
  const copy = Array.isArray(value) ? [...value] : { ...value };
  copy[key] = write(copy[key], rest, next);
  return copy;
}

export function useField<T = string>(path: string): [value: T, set: (next: T) => void, error: string | undefined] {
  const { value, errors, set } = useForm();
  return [read(value, path) as T, (next: T) => set(path, next), errors[path]];
}

type EditorProps<T> = {
  initial: T;
  base: string;
  schema: z.ZodType;
  save: (base: string, value: T) => Promise<SaveResult>;
  /** Start as unsaved, for something that doesn't exist yet. */
  isNew?: boolean;
  saveLabel?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
};

/** Holds one thing being edited: tracks changes, checks it, saves it, and stops you losing work. */
export function Editor<T extends object>({ initial, base, schema, save, isNew, saveLabel = "Save changes", children, actions }: EditorProps<T>) {
  const router = useRouter();
  const [value, setValue] = useState<T>(initial);
  const [savedValue, setSavedValue] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const baseRef = useRef(base);
  const root = useRef<HTMLDivElement>(null);
  const dirty = useMemo(() => JSON.stringify(value) !== JSON.stringify(savedValue), [value, savedValue]);

  const set = useCallback((path: string, next: unknown) => {
    setValue((v) => write(v, path ? path.split(".") : [], next));
    setErrors((e) => {
      const rest = Object.fromEntries(Object.entries(e).filter(([k]) => k !== path && !k.startsWith(`${path}.`)));
      return Object.keys(rest).length === Object.keys(e).length ? e : rest;
    });
    setNote(null);
  }, []);

  const showErrors = (issues: Record<string, string>, message: string) => {
    setErrors(issues);
    setNote({ kind: "error", text: message });
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  };

  const submit = () => {
    if (saving || (!dirty && !isNew)) return;
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      const issues: Record<string, string> = {};
      for (const i of parsed.error.issues) issues[i.path.join(".")] ??= i.message;
      showErrors(issues, "Check the highlighted fields.");
      return;
    }
    const sent = value;
    startSaving(async () => {
      try {
        const result = await save(baseRef.current, sent);
        if (!result.ok) {
          if (result.issues) showErrors(result.issues, result.message);
          else setNote({ kind: "error", text: result.message });
          return;
        }
        baseRef.current = result.base;
        setSavedValue(sent);
        setErrors({});
        setNote({ kind: "ok", text: "Saved. The site is updated." });
        if (result.goTo) router.replace(result.goTo);
      } catch {
        setNote({ kind: "error", text: "Not saved. Check your connection and try again. Your changes are still here." });
      }
    });
  };

  const latest = useRef(submit);
  useEffect(() => {
    latest.current = submit;
  });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        latest.current();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey || link.origin !== location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaving(link.pathname + link.search);
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  const form = useMemo(() => ({ value, errors, set }), [value, errors, set]);

  return (
    <FormContext value={form}>
      <div ref={root} className="pb-28">
        {children}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-card md:left-(--sidebar-width) md:group-has-data-[collapsible=icon]/sidebar-wrapper:left-(--sidebar-width-icon)">
        <div className="flex min-h-18 flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 md:px-10">
          {leaving ? (
            <>
              <p className="flex-1 font-semibold">You have unsaved changes.</p>
              <Button type="button" variant="outline" size="lg" onClick={() => setLeaving(null)}>
                Keep editing
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="lg"
                onClick={() => {
                  setSavedValue(value);
                  // Wait for the guard to come off before moving on.
                  setTimeout(() => router.push(leaving), 0);
                }}
              >
                Leave without saving
              </Button>
            </>
          ) : (
            <>
              <p role="status" className={cn("min-w-0 flex-1", note?.kind === "error" ? "font-semibold text-destructive" : "text-muted-foreground")}>
                {saving ? "Saving" : (note?.text ?? (dirty ? "You have unsaved changes." : isNew ? "Not saved yet." : "No changes."))}
              </p>
              {actions}
              <Button type="button" size="lg" onClick={submit} disabled={saving || (!dirty && !isNew)} aria-busy={saving || undefined}>
                {saving && <Spinner data-icon="inline-start" />}
                {saveLabel}
              </Button>
            </>
          )}
        </div>
      </div>
    </FormContext>
  );
}

/* ----------------------------------------------------------------- Fields */

/**
 * The CMS fields keep their own API (a dotted `path` into the thing being
 * edited), but are drawn with the shared shadcn pieces, so they look and behave
 * like the kit's fields in components/form.
 */

/** The look of a plain text box, for the few hand-built controls that still need it. */
export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30";

type FieldProps = { path: string; label: string; hint?: string; placeholder?: string; className?: string };

export function Field({ id, label, hint, error, children, className }: { id?: string; label: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <UiField data-invalid={Boolean(error) || undefined} className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {error ? <FieldError id={id && `${id}-note`}>{error}</FieldError> : hint ? <FieldDescription id={id && `${id}-note`}>{hint}</FieldDescription> : null}
    </UiField>
  );
}

const counted = (length: number, counter?: number, hint?: string) => (counter ? `${length} of about ${counter} characters${hint ? `. ${hint}` : ""}` : hint);

export function TextField({ path, label, hint, placeholder, className, type = "text", counter }: FieldProps & { type?: string; counter?: number }) {
  const [value, set, error] = useField(path);
  const id = useId();
  return (
    <Field id={id} label={label} hint={counted(value?.length ?? 0, counter, hint)} error={error} className={className}>
      <Input
        id={id}
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || hint || counter ? `${id}-note` : undefined}
        onChange={(e) => set(e.target.value)}
        className="h-9"
      />
    </Field>
  );
}

export function TextArea({ path, label, hint, placeholder, className, rows = 4, counter }: FieldProps & { rows?: number; counter?: number }) {
  const [value, set, error] = useField(path);
  const id = useId();
  return (
    <Field id={id} label={label} hint={counted(value?.length ?? 0, counter, hint)} error={error} className={className}>
      <Textarea
        id={id}
        rows={rows}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || hint || counter ? `${id}-note` : undefined}
        onChange={(e) => set(e.target.value)}
        className="resize-y leading-relaxed"
        style={{ minHeight: `${rows * 1.65 + 1.4}rem` }}
      />
    </Field>
  );
}

export function SelectField({ path, label, hint, options, className }: FieldProps & { options: [value: string, label: string][] }) {
  const [value, set, error] = useField(path);
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <NativeSelect id={id} value={value} onChange={(e) => set(e.target.value)} aria-invalid={Boolean(error) || undefined} className="w-full">
        {options.map(([v, l]) => (
          <NativeSelectOption key={v} value={v}>
            {l}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <UiField orientation="horizontal" data-disabled={disabled || undefined}>
      <UiSwitch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-describedby={hint ? `${id}-hint` : undefined} />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      </FieldContent>
    </UiField>
  );
}

export function SwitchField({ path, label, hint }: FieldProps) {
  const [value, set] = useField<boolean>(path);
  return <Switch checked={value} onChange={set} label={label} hint={hint} />;
}

/** Type and press Enter or comma. Backspace in the empty box removes the last one. */
export function TagsField({ path, label, hint, placeholder = "Type and press Enter", className }: FieldProps) {
  const [value, set, error] = useField<string[]>(path);
  const { errors } = useForm();
  const [draft, setDraft] = useState("");
  const id = useId();
  const nested = error ?? Object.entries(errors).find(([k]) => k.startsWith(`${path}.`))?.[1];

  const add = (raw: string) => {
    const fresh = raw.split(",").map((t) => t.trim()).filter((t) => t && !value.includes(t));
    if (fresh.length) set([...value, ...new Set(fresh)]);
    setDraft("");
  };

  return (
    <Field id={id} label={label} hint={hint} error={nested} className={className}>
      <div
        data-invalid={Boolean(nested) || undefined}
        className="flex flex-wrap gap-1.5 rounded-lg border border-input p-1.5 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 data-[invalid]:border-destructive dark:bg-input/30"
      >
        {value.map((tag, i) => (
          <Badge key={tag} variant="secondary" className="h-8 gap-0 pr-0 pl-2.5 text-sm">
            {tag}
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${tag}`} onClick={() => set(value.filter((_, j) => j !== i))}>
              <XIcon />
            </Button>
          </Badge>
        ))}
        <input
          id={id}
          value={draft}
          placeholder={value.length ? "" : placeholder}
          aria-invalid={Boolean(nested) || undefined}
          aria-describedby={nested || hint ? `${id}-note` : undefined}
          onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add(draft);
            }
            if (e.key === "Backspace" && !draft && value.length) set(value.slice(0, -1));
          }}
          onBlur={() => draft.trim() && add(draft)}
          className="min-w-32 flex-1 bg-transparent px-1.5 py-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
        />
      </div>
    </Field>
  );
}

/** A list of sentences, edited as plain lines. */
export function Lines({ path, label, hint, rows = 3 }: FieldProps & { rows?: number }) {
  const [value, set, error] = useField<string[]>(path);
  const { errors } = useForm();
  // Keeps the empty line you are still typing on, which the saved list leaves out.
  const [text, setText] = useState(() => value.join("\n"));
  const lines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
  const id = useId();
  const shown = error ?? Object.entries(errors).find(([k]) => k.startsWith(`${path}.`))?.[1];
  if (lines(text).join("\n") !== value.join("\n")) setText(value.join("\n"));
  return (
    <Field id={id} label={label} hint={hint} error={shown}>
      <Textarea
        id={id}
        rows={rows}
        value={text}
        aria-invalid={Boolean(shown) || undefined}
        aria-describedby={shown || hint ? `${id}-note` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          set(lines(e.target.value));
        }}
        className="resize-y leading-relaxed"
        style={{ minHeight: `${rows * 1.65 + 1.4}rem` }}
      />
    </Field>
  );
}
