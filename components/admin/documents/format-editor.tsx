"use client";

import { useRef } from "react";
import { BoldIcon, BracesIcon, CircleHelpIcon, Heading2Icon, ListIcon, ListOrderedIcon, MousePointerClickIcon, QuoteIcon, ScissorsLineDashedIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { FORMAT_HELP } from "@/lib/documents/format";
import { unknownFields } from "@/lib/documents/fill";

/**
 * A text box for document words, with buttons for the formatting (headings, bold, lists, a note,
 * a button, a new page) and a menu of the details that fill in by themselves. Everything it
 * writes is plain text, so pasting from anywhere works too.
 */
export function FormatEditor({
  id,
  value,
  onChange,
  fields = [],
  rows = 8,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  fields?: readonly (readonly [string, string])[];
  rows?: number;
  invalid?: boolean;
  describedBy?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  /** Changes the text around the selection, then puts the cursor back where it belongs. */
  const change = (make: (before: string, picked: string, after: string) => { text: string; from: number; to: number }) => {
    const box = ref.current;
    if (!box) return;
    const start = box.selectionStart;
    const end = box.selectionEnd;
    const next = make(value.slice(0, start), value.slice(start, end), value.slice(end));
    onChange(next.text);
    requestAnimationFrame(() => {
      box.focus();
      box.setSelectionRange(next.from, next.to);
    });
  };

  /** Adds a mark at the start of every selected line (or the line the cursor is on). */
  const prefix = (mark: (i: number) => string) =>
    change((before, picked, after) => {
      const lineStart = before.lastIndexOf("\n") + 1;
      const head = before.slice(0, lineStart);
      const lines = (before.slice(lineStart) + picked).split("\n");
      const marked = lines.map((l, i) => mark(i) + l.replace(/^(#{1,3}\s+|[-*•]\s+|\d+[.)]\s+|>\s?)/, "")).join("\n");
      return { text: head + marked + after, from: head.length, to: head.length + marked.length };
    });

  const wrap = (left: string, right: string, placeholder: string) =>
    change((before, picked, after) => {
      const inner = picked || placeholder;
      return { text: before + left + inner + right + after, from: before.length + left.length, to: before.length + left.length + inner.length };
    });

  /** Puts a block on lines of its own. */
  const block = (text: string, select?: [number, number]) =>
    change((before, picked, after) => {
      const lead = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
      const tail = after && !after.startsWith("\n\n") ? (after.startsWith("\n") ? "\n" : "\n\n") : "";
      const at = before.length + lead.length;
      return { text: before + lead + text + tail + after, from: at + (select?.[0] ?? text.length), to: at + (select?.[1] ?? text.length) };
    });

  const insert = (text: string) => change((before, _picked, after) => ({ text: before + text + after, from: before.length + text.length, to: before.length + text.length }));

  const tools: { label: string; icon: typeof BoldIcon; run: () => void }[] = [
    { label: "Heading", icon: Heading2Icon, run: () => prefix(() => "## ") },
    { label: "Bold", icon: BoldIcon, run: () => wrap("**", "**", "bold words") },
    { label: "Bullet list", icon: ListIcon, run: () => prefix(() => "- ") },
    { label: "Numbered list", icon: ListOrderedIcon, run: () => prefix((i) => `${i + 1}. `) },
    { label: "Note in a soft box", icon: QuoteIcon, run: () => prefix(() => "> ") },
    { label: "Button", icon: MousePointerClickIcon, run: () => block("[Button text](https://)", [1, 12]) },
    { label: "New page in the PDF", icon: ScissorsLineDashedIcon, run: () => block("---") },
  ];

  const unknown = fields.length
    ? unknownFields(
        value,
        fields.map(([key]) => key),
      )
    : [];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Formatting" aria-controls={id}>
        <ButtonGroup>
          {tools.map((tool) => (
            <Tooltip key={tool.label}>
              <TooltipTrigger asChild>
                <Button type="button" variant="outline" size="icon-sm" aria-label={tool.label} onClick={tool.run}>
                  <tool.icon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tool.label}</TooltipContent>
            </Tooltip>
          ))}
        </ButtonGroup>
        {fields.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <BracesIcon data-icon="inline-start" />
                Insert a detail
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-72">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Fills in by itself</DropdownMenuLabel>
                {fields.map(([key, label]) => (
                  <DropdownMenuItem key={key} onSelect={() => insert(`{{${key}}}`)} className="flex-col items-start gap-0">
                    <span>{label}</span>
                    <code className="text-xs text-muted-foreground">{`{{${key}}}`}</code>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="sm">
              <CircleHelpIcon data-icon="inline-start" />
              How formatting works
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80">
            <p className="mb-2 text-sm font-semibold">Type these, or use the buttons</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              {FORMAT_HELP.map(([mark, what]) => (
                <div key={mark} className="contents">
                  <dt>
                    <code className="rounded bg-muted px-1 py-0.5 text-xs">{mark}</code>
                  </dt>
                  <dd className="text-muted-foreground">{what}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">A blank line starts a new paragraph. Pasting from a document or email keeps its lines.</p>
          </PopoverContent>
        </Popover>
      </div>
      <Textarea
        ref={ref}
        id={id}
        value={value}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="font-mono text-sm leading-relaxed"
        spellCheck
      />
      {unknown.length > 0 && (
        <p className="text-sm text-destructive" role="status">
          Not a detail this template knows: {unknown.map((k) => `{{${k}}}`).join(", ")}. Check the spelling, or pick one from Insert a detail.
        </p>
      )}
    </div>
  );
}
