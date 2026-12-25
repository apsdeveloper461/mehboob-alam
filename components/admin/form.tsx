"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import type { z } from "zod";
import type { SaveResult } from "@/app/admin/actions";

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
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper lg:left-64">
        <div className="flex min-h-18 flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 md:px-10">
          {leaving ? (
            <>
              <p className="flex-1 font-semibold">You have unsaved changes.</p>
              <button type="button" className="btn btn-line min-h-11 py-2" onClick={() => setLeaving(null)}>
                Keep editing
              </button>
              <button
                type="button"
                className="btn min-h-11 bg-pomegranate py-2 text-white"
                onClick={() => {
                  setSavedValue(value);
                  // Wait for the guard to come off before moving on.
                  setTimeout(() => router.push(leaving), 0);
                }}
              >
                Leave without saving
              </button>
            </>
          ) : (
            <>
              <p role="status" className={`min-w-0 flex-1 ${note?.kind === "error" ? "font-semibold text-pomegranate" : "text-ink-soft"}`}>
                {saving ? "Saving" : (note?.text ?? (dirty ? "You have unsaved changes." : isNew ? "Not saved yet." : "No changes."))}
              </p>
              {actions}
              <button type="button" onClick={submit} disabled={saving || (!dirty && !isNew)} className="btn btn-solid min-h-11 py-2 disabled:opacity-45">
                {saveLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </FormContext>
  );
}

/* ----------------------------------------------------------------- Fields */

export const inputClass =
  "w-full rounded-md border border-[#a9b8d0] bg-white px-3 py-2.5 text-base text-ink placeholder:text-ink-soft/70 focus:border-cobalt focus:outline-2 focus:outline-cobalt/30 aria-[invalid=true]:border-pomegranate";

type FieldProps = { path: string; label: string; hint?: string; placeholder?: string; className?: string };

export function Field({ id, label, hint, error, children, className }: { id?: string; label: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-base font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={id && `${id}-note`} className="mt-1.5 text-sm font-semibold text-pomegranate">
          {error}
        </p>
      ) : hint ? (
        <p id={id && `${id}-note`} className="mt-1.5 text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ path, label, hint, placeholder, className, type = "text", counter }: FieldProps & { type?: string; counter?: number }) {
  const [value, set, error] = useField(path);
  const id = useId();
  const length = value?.length ?? 0;
  return (
    <Field id={id} label={label} hint={counter ? `${length} of about ${counter} characters${hint ? `. ${hint}` : ""}` : hint} error={error} className={className}>
      <input
        id={id}
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint || counter ? `${id}-note` : undefined}
        onChange={(e) => set(e.target.value)}
        className={inputClass}
      />
    </Field>
  );
}

export function TextArea({ path, label, hint, placeholder, className, rows = 4, counter }: FieldProps & { rows?: number; counter?: number }) {
  const [value, set, error] = useField(path);
  const id = useId();
  return (
    <Field id={id} label={label} hint={counter ? `${value?.length ?? 0} of about ${counter} characters${hint ? `. ${hint}` : ""}` : hint} error={error} className={className}>
      <textarea
        id={id}
        rows={rows}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint || counter ? `${id}-note` : undefined}
        onChange={(e) => set(e.target.value)}
        className={`${inputClass} resize-y leading-relaxed [field-sizing:content]`}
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
      <select id={id} value={value} onChange={(e) => set(e.target.value)} className={inputClass}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-[#8c9bbd] transition-colors after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-cobalt peer-checked:after:translate-x-5 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cobalt"
      />
      <span>
        <span className="block text-base font-semibold">{label}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
    </label>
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
      <div className="flex flex-wrap gap-1.5 rounded-md border border-[#a9b8d0] bg-white p-1.5 focus-within:border-cobalt focus-within:outline-2 focus-within:outline-cobalt/30">
        {value.map((tag, i) => (
          <span key={tag} className="inline-flex items-center rounded bg-glaze pl-2.5 text-base">
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              className="flex size-8 items-center justify-center rounded text-ink-soft hover:bg-line hover:text-ink"
              onClick={() => set(value.filter((_, j) => j !== i))}
            >
              &times;
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          placeholder={value.length ? "" : placeholder}
          onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add(draft);
            }
            if (e.key === "Backspace" && !draft && value.length) set(value.slice(0, -1));
          }}
          onBlur={() => draft.trim() && add(draft)}
          className="min-w-32 flex-1 bg-transparent px-1.5 py-1 text-base outline-none"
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
  if (lines(text).join("\n") !== value.join("\n")) setText(value.join("\n"));
  return (
    <Field id={id} label={label} hint={hint} error={error ?? Object.entries(errors).find(([k]) => k.startsWith(`${path}.`))?.[1]}>
      <textarea
        id={id}
        rows={rows}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          set(lines(e.target.value));
        }}
        className={`${inputClass} resize-y leading-relaxed [field-sizing:content]`}
        style={{ minHeight: `${rows * 1.65 + 1.4}rem` }}
      />
    </Field>
  );
}
