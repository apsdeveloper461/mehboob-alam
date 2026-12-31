"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { RotateCcwIcon, SaveIcon, SendIcon } from "lucide-react";
import { saveLookAction, sendTestEmail } from "@/app/admin/email-actions";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { fillIn, SAMPLE_VALUES, type FillValues } from "@/lib/crm/email-schema";
import { bestAlign, choiceOf, DEFAULT_LOOK, FONTS, HEADER_BACKGROUNDS, LOGO_CHOICES, LOGO_COLOURS, LOGO_SIZES, logoFile, singleColour, writtenEmail, type Look } from "@/lib/email-look";
import { cn } from "cn";
import { sampleEmails } from "@/lib/emails";
import { SITE_URL } from "@/lib/site";

const SAMPLE_FOOTER = "--\nMehboob Alam\nDon't want these emails? https://mehboobalam.vercel.app/unsubscribe/sample";

/** An email drawn exactly as a mail app would show it. */
export function EmailFrame({ html, title, className = "h-[620px]" }: { html: string; title: string; className?: string }) {
  // Emails point at the live site's logo files; the preview loads them from this site, so a
  // logo that isn't deployed yet still shows here.
  const local = html.replaceAll(`${SITE_URL}/email/`, "/email/");
  return <iframe title={title} srcDoc={local} sandbox="allow-same-origin" className={`w-full rounded-lg border bg-white ${className}`} />;
}

/** A written email (template or one-off) in the brand frame, filled with a lead's details. */
export function WrittenPreview({ subject, body, look, values = SAMPLE_VALUES, className }: { subject: string; body: string; look: Look; values?: FillValues; className?: string }) {
  const email = useMemo(() => writtenEmail(look, fillIn(subject, values) || "(no subject yet)", fillIn(body, values) || "Start writing and the email shows here.", SAMPLE_FOOTER), [subject, body, look, values]);
  return (
    <div className="flex flex-col gap-2">
      <p className="truncate text-sm">
        <span className="text-muted-foreground">Subject: </span>
        <span className="font-semibold">{email.subject}</span>
      </p>
      <EmailFrame html={email.html} title="Email preview" className={className} />
    </div>
  );
}

/** Sends what is previewed to your own inbox. */
export function TestButton({ input, look, disabled }: { input: { kind: "sample"; id: string } | { kind: "written"; subject: string; body: string }; look?: Look; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending || disabled}
      onClick={() =>
        start(async () => {
          const result = await sendTestEmail(input, look);
          (result.ok ? toast.success : toast.error)(result.message);
        })
      }
    >
      {pending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
      Send me a test
    </Button>
  );
}

const TEMPLATE_SAMPLE = {
  subject: "Quick idea for {{business}}",
  body: "Hi {{first_name}},\n\n{{opener}}\n\nI build websites with booking and a small AI helper for clinics. Three things I would change on yours:\n\n- online booking on every page\n- a faster first screen\n- answers to common questions, day and night\n\n[See prices and examples]({{prices_link}})\n\nWorth a 30-minute call?\n\n{{my_name}}",
};

function Colour({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const valid = /^#[0-9a-fA-F]{6}$/.test(value);
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label} picker`} value={valid ? value : "#000000"} onChange={(e) => onChange(e.target.value)} className="size-9 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5" />
        <Input value={value} onChange={(e) => onChange(e.target.value)} maxLength={7} aria-invalid={!!error || undefined} className="font-mono" />
      </div>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

const BAND_COLOURS: Record<Look["headerBg"], string> = { page: "#ffffff", white: "#ffffff", navy: "#12205a", cobalt: "#2347c9", saffron: "#f4b223" };

/** One logo choice, drawn the way the email will show it: on the chosen background, with the name if it has one. */
function LogoTile({ look, choice, selected, onPick }: { look: Look; choice: (typeof LOGO_CHOICES)[number]; selected: boolean; onPick: () => void }) {
  const dark = look.headerBg === "navy" || look.headerBg === "cobalt";
  const file = logoFile({ ...look, logo: choice.logo });
  const nameBeside = choice.showName && choice.logo !== "main" && choice.logo !== "stacked" && choice.logo !== "name";
  const centred = (look.align === "auto" ? bestAlign(choice) : look.align) === "center";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={choice.label}
      title={choice.label}
      onClick={onPick}
      style={{ background: BAND_COLOURS[look.headerBg] }}
      className={cn("flex h-16 items-center gap-2 rounded-md border-2 px-3 py-2 transition-colors", centred ? "justify-center" : "justify-start", selected ? "border-primary ring-2 ring-primary/30" : "border-border/60 hover:border-border")}
    >
      {file ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/email/${file}`} alt="" className={cn("object-contain", nameBeside ? "size-7 shrink-0" : "max-h-full max-w-full")} />
      ) : (
        <span className="text-xs font-semibold" style={{ color: dark ? "#ffffff" : "#12205a" }}>
          No logo
        </span>
      )}
      {nameBeside && (
        <span className="truncate text-sm font-extrabold" style={{ color: dark ? "#ffffff" : look.ink }}>
          {look.name}
        </span>
      )}
    </button>
  );
}

/** Change the logo, colours, font and signature of every email, with the result shown beside it. */
export function LookEditor({ saved, ready }: { saved: Look; ready: boolean }) {
  const router = useRouter();
  const [look, setLook] = useState<Look>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showing, setShowing] = useState("template");
  const [pending, start] = useTransition();
  const set = <K extends keyof Look>(key: K, value: Look[K]) => setLook((l) => ({ ...l, [key]: value }));
  const changed = JSON.stringify(look) !== JSON.stringify(saved);
  const chosen = choiceOf(look);

  // Broken colours would draw a broken email, so the preview keeps the last good value.
  const safe = useMemo(() => {
    const fix = (k: "ink" | "accent" | "highlight" | "background") => (/^#[0-9a-fA-F]{6}$/.test(look[k]) ? look[k] : saved[k]);
    return { ...look, ink: fix("ink"), accent: fix("accent"), highlight: fix("highlight"), background: fix("background"), logoUrl: /^https:\/\/\S+$/.test(look.logoUrl) ? look.logoUrl : "" };
  }, [look, saved]);
  const samples = useMemo(() => sampleEmails(safe), [safe]);
  const html = showing === "template" ? writtenEmail(safe, fillIn(TEMPLATE_SAMPLE.subject, SAMPLE_VALUES), fillIn(TEMPLATE_SAMPLE.body, SAMPLE_VALUES), SAMPLE_FOOTER).html : (samples.find((s) => s.id === showing)?.email.html ?? "");

  const save = () =>
    start(async () => {
      const result = await saveLookAction(look);
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <FieldGroup className="gap-6">
        <FieldSet>
          <FieldLegend>Logo</FieldLegend>
          {(["with", "without"] as const).map((group) => (
            <Field key={group}>
              <FieldLabel id={`look-logo-${group}`}>{group === "with" ? "With your name" : "Without your name"}</FieldLabel>
              <div role="radiogroup" aria-labelledby={`look-logo-${group}`} className="grid grid-cols-2 gap-2">
                {LOGO_CHOICES.filter((c) => c.group === group).map((c) => (
                  <LogoTile key={`${c.group}-${c.logo}`} look={look} choice={c} selected={chosen === c} onPick={() => setLook((l) => ({ ...l, logo: c.logo, showName: c.showName }))} />
                ))}
              </div>
            </Field>
          ))}
          <FieldDescription>Chosen: {chosen.label}.</FieldDescription>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="look-colour">Logo colour</FieldLabel>
              <NativeSelect id="look-colour" value={look.logoColour} disabled={look.logo === "none" || singleColour(look.logo)} onChange={(e) => set("logoColour", e.target.value as Look["logoColour"])}>
                {LOGO_COLOURS.map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="look-size">Size</FieldLabel>
              <NativeSelect id="look-size" value={look.logoSize} onChange={(e) => set("logoSize", e.target.value as Look["logoSize"])}>
                {LOGO_SIZES.map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="look-bg">Behind the logo</FieldLabel>
              <NativeSelect id="look-bg" value={look.headerBg} onChange={(e) => set("headerBg", e.target.value as Look["headerBg"])}>
                {HEADER_BACKGROUNDS.map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="look-align">Position</FieldLabel>
              <NativeSelect id="look-align" value={look.align} onChange={(e) => set("align", e.target.value as Look["align"])}>
                <NativeSelectOption value="auto">Best for this logo ({bestAlign(look) === "center" ? "centre" : "left"})</NativeSelectOption>
                <NativeSelectOption value="left">Left</NativeSelectOption>
                <NativeSelectOption value="center">Centre</NativeSelectOption>
              </NativeSelect>
            </Field>
          </div>
          <Field data-invalid={!!errors.logoUrl || undefined}>
            <FieldLabel htmlFor="look-logo">Your own logo (optional)</FieldLabel>
            <Input id="look-logo" placeholder="https://…/logo.png" value={look.logoUrl} onChange={(e) => set("logoUrl", e.target.value)} aria-invalid={!!errors.logoUrl || undefined} />
            <FieldDescription>Leave empty to use the brand kit logo. Use a PNG: Gmail doesn&apos;t show SVG. Upload one in Media and paste its link.</FieldDescription>
            {errors.logoUrl && <FieldError>{errors.logoUrl}</FieldError>}
          </Field>
        </FieldSet>

        <FieldSet>
          <FieldLegend>Colours and type</FieldLegend>
          <div className="grid grid-cols-2 gap-4">
            <Colour label="Text and buttons" value={look.ink} onChange={(v) => set("ink", v)} error={errors.ink} />
            <Colour label="Links and button edge" value={look.accent} onChange={(v) => set("accent", v)} error={errors.accent} />
            <Colour label="Highlight" value={look.highlight} onChange={(v) => set("highlight", v)} error={errors.highlight} />
            <Colour label="Background" value={look.background} onChange={(v) => set("background", v)} error={errors.background} />
          </div>
          <Field>
            <FieldLabel htmlFor="look-font">Font</FieldLabel>
            <NativeSelect id="look-font" value={look.font} onChange={(e) => set("font", e.target.value as Look["font"])}>
              {FONTS.map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>Apple Mail and iPhone show Mona Sans; Gmail and Outlook fall back to their own clean font.</FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="look-rounded">Rounded corners</FieldLabel>
            </FieldContent>
            <Switch id="look-rounded" checked={look.rounded} onCheckedChange={(v) => set("rounded", v)} />
          </Field>
        </FieldSet>

        <FieldSet>
          <FieldLegend>Signature</FieldLegend>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="look-signature">Show a signature under every email</FieldLabel>
            </FieldContent>
            <Switch id="look-signature" checked={look.showSignature} onCheckedChange={(v) => set("showSignature", v)} />
          </Field>
          <Field data-invalid={!!errors.signOff || undefined}>
            <FieldLabel htmlFor="look-signoff">Sign-off (optional)</FieldLabel>
            <Input id="look-signoff" placeholder="Talk soon," value={look.signOff} maxLength={60} onChange={(e) => set("signOff", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field data-invalid={!!errors.name || undefined}>
              <FieldLabel htmlFor="look-name">Name</FieldLabel>
              <Input id="look-name" value={look.name} maxLength={80} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name || undefined} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="look-tagline">Line under it</FieldLabel>
              <Input id="look-tagline" value={look.tagline} maxLength={120} onChange={(e) => set("tagline", e.target.value)} />
            </Field>
          </div>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="look-website">Add the website link</FieldLabel>
            </FieldContent>
            <Switch id="look-website" checked={look.showWebsite} onCheckedChange={(v) => set("showWebsite", v)} />
          </Field>
        </FieldSet>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={save} disabled={pending || !changed}>
            {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {changed ? "Save look" : "Saved"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setLook(DEFAULT_LOOK)} disabled={JSON.stringify(look) === JSON.stringify(DEFAULT_LOOK)}>
            <RotateCcwIcon data-icon="inline-start" />
            Back to the brand kit
          </Button>
        </div>
        {changed && <p className="text-sm text-muted-foreground">Not saved yet: the preview shows your changes, emails still use the saved look.</p>}
      </FieldGroup>

      <div className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-20 xl:self-start">
        <div className="flex flex-wrap items-end gap-3">
          <Field className="min-w-0 flex-1">
            <FieldLabel htmlFor="look-sample">Preview</FieldLabel>
            <NativeSelect id="look-sample" value={showing} onChange={(e) => setShowing(e.target.value)} className="w-full">
              <NativeSelectOption value="template">An email written from a template</NativeSelectOption>
              {samples.map((s) => (
                <NativeSelectOption key={s.id} value={s.id}>
                  {s.email.subject}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <TestButton input={showing === "template" ? { kind: "written", ...TEMPLATE_SAMPLE } : { kind: "sample", id: showing }} look={safe} disabled={!ready} />
        </div>
        <EmailFrame html={html} title="Email preview" className="h-[720px]" />
        {!ready && <p className="text-sm text-muted-foreground">Tests can be sent once Resend is set up.</p>}
      </div>
    </div>
  );
}
