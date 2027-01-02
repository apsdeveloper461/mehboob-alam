"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLinkIcon, MailIcon, RotateCcwIcon, SaveIcon } from "lucide-react";
import { saveDocLookAction } from "@/app/admin/document-actions";
import { Colour, LogoTile } from "@/components/admin/email-studio";
import { SelectBox } from "@/components/blocks/select-box";
import { DocumentSheet } from "@/components/documents/sheet";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { fillDoc } from "@/lib/documents/fill";
import { SAMPLE_CLIENT, sampleProposal, sampleValues } from "@/lib/documents/kinds";
import { DEFAULT_DOC_LOOK, PAPER, type DocDetails, type DocLook } from "@/lib/documents/look";
import { proposalModel } from "@/lib/documents/model";
import { todayHere } from "@/lib/crm/schema";
import { bestAlign, choiceOf, FONTS, HEADER_BACKGROUNDS, LOGO_CHOICES, LOGO_COLOURS, LOGO_SIZES, singleColour } from "@/lib/email-look";

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Change how every proposal, contract, invoice and receipt looks, with a sample drawn beside it. */
export function DocLookEditor({ saved, emailLook, details, sample }: { saved: DocLook; emailLook: DocLook; details: DocDetails; sample: { intro: string; terms: string } }) {
  const router = useRouter();
  const [look, setLook] = useState<DocLook>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof DocLook>(key: K, value: DocLook[K]) => setLook((l) => ({ ...l, [key]: value }));
  const changed = JSON.stringify(look) !== JSON.stringify(saved);
  const chosen = choiceOf(look);
  const matchesEmail = JSON.stringify({ ...look, paper: 0, footer: 0, pageNumbers: 0 }) === JSON.stringify({ ...emailLook, paper: 0, footer: 0, pageNumbers: 0 });

  // A half-typed colour would draw a broken page, so the preview keeps the last good one.
  const safe = useMemo<DocLook>(() => {
    const fix = (k: "ink" | "accent" | "highlight" | "background") => (HEX.test(look[k]) ? look[k] : saved[k]);
    return { ...look, ink: fix("ink"), accent: fix("accent"), highlight: fix("highlight"), background: fix("background"), logoUrl: /^https:\/\/\S+$/.test(look.logoUrl) ? look.logoUrl : "" };
  }, [look, saved]);

  const model = useMemo(() => {
    const values = sampleValues(details.name);
    return proposalModel(sampleProposal(fillDoc(sample.intro, values), fillDoc(sample.terms, values)), SAMPLE_CLIENT, todayHere());
  }, [details.name, sample]);

  const save = () =>
    start(async () => {
      const result = await saveDocLookAction(look);
      setErrors(result.errors ?? {});
      (result.ok ? toast.success : toast.error)(result.message);
      if (result.ok) router.refresh();
    });

  return (
    <div className="grid gap-8 2xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <FieldGroup className="gap-6">
        <FieldSet>
          <FieldLegend>Logo</FieldLegend>
          {(["with", "without"] as const).map((group) => (
            <Field key={group}>
              <FieldLabel id={`doc-logo-${group}`}>{group === "with" ? "With your name" : "Without your name"}</FieldLabel>
              <div role="radiogroup" aria-labelledby={`doc-logo-${group}`} className="grid grid-cols-2 gap-2">
                {LOGO_CHOICES.filter((c) => c.group === group).map((c) => (
                  <LogoTile key={`${c.group}-${c.logo}`} look={look} choice={c} selected={chosen === c} onPick={() => setLook((l) => ({ ...l, logo: c.logo, showName: c.showName }))} />
                ))}
              </div>
            </Field>
          ))}
          <FieldDescription>Chosen: {chosen.label}.</FieldDescription>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="doc-colour">Logo colour</FieldLabel>
              <SelectBox
                id="doc-colour"
                value={look.logoColour}
                disabled={look.logo === "none" || singleColour(look.logo)}
                onValueChange={(v) => set("logoColour", v as DocLook["logoColour"])}
                options={LOGO_COLOURS.map(([value, label]) => ({ value, label }))}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-size">Size</FieldLabel>
              <SelectBox id="doc-size" value={look.logoSize} onValueChange={(v) => set("logoSize", v as DocLook["logoSize"])} options={LOGO_SIZES.map(([value, label]) => ({ value, label }))} />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-bg">Behind the logo</FieldLabel>
              <SelectBox
                id="doc-bg"
                value={look.headerBg}
                onValueChange={(v) => set("headerBg", v as DocLook["headerBg"])}
                options={HEADER_BACKGROUNDS.map(([value, label]) => ({ value, label: value === "page" ? "Nothing: logo on the page" : label.replace(" at the top of the card", " across the top") }))}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-align">Position</FieldLabel>
              <SelectBox
                id="doc-align"
                value={look.align}
                onValueChange={(v) => set("align", v as DocLook["align"])}
                options={[
                  { value: "auto", label: `Best for this logo (${bestAlign(look) === "center" ? "centre" : "left"})` },
                  { value: "left", label: "Left" },
                  { value: "center", label: "Centre" },
                ]}
              />
            </Field>
          </div>
          <Field data-invalid={!!errors.logoUrl || undefined}>
            <FieldLabel htmlFor="doc-logo-url">Your own logo (optional)</FieldLabel>
            <Input id="doc-logo-url" placeholder="https://…/logo.png" value={look.logoUrl} onChange={(e) => set("logoUrl", e.target.value)} aria-invalid={!!errors.logoUrl || undefined} />
            <FieldDescription>Leave empty to use the brand kit logo. Use a PNG or JPG; upload one in Files and paste its link.</FieldDescription>
            {errors.logoUrl && <FieldError>{errors.logoUrl}</FieldError>}
          </Field>
        </FieldSet>

        <FieldSet>
          <FieldLegend>Colours and type</FieldLegend>
          <div className="grid grid-cols-2 gap-4">
            <Colour label="Text" value={look.ink} onChange={(v) => set("ink", v)} error={errors.ink} />
            <Colour label="Links and labels" value={look.accent} onChange={(v) => set("accent", v)} error={errors.accent} />
            <Colour label="Highlight bars" value={look.highlight} onChange={(v) => set("highlight", v)} error={errors.highlight} />
            <Colour label="Soft boxes" value={look.background} onChange={(v) => set("background", v)} error={errors.background} />
          </div>
          <Field>
            <FieldLabel htmlFor="doc-font">Font</FieldLabel>
            <SelectBox
              id="doc-font"
              value={look.font}
              onValueChange={(v) => set("font", v as DocLook["font"])}
              options={FONTS.map(([value, label]) => ({ value, label: value === "system" ? "A clean standard font" : label }))}
            />
            <FieldDescription>In the PDF, Mona Sans is used for titles and headings, with a standard font for the body text.</FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="doc-rounded">Rounded corners</FieldLabel>
            </FieldContent>
            <Switch id="doc-rounded" checked={look.rounded} onCheckedChange={(v) => set("rounded", v)} />
          </Field>
        </FieldSet>

        <FieldSet>
          <FieldLegend>Page</FieldLegend>
          <Field>
            <FieldLabel htmlFor="doc-paper">Paper size of the PDF</FieldLabel>
            <SelectBox id="doc-paper" value={look.paper} onValueChange={(v) => set("paper", v as DocLook["paper"])} options={PAPER.map(([value, label]) => ({ value, label }))} />
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="doc-pages">Page numbers in the PDF</FieldLabel>
            </FieldContent>
            <Switch id="doc-pages" checked={look.pageNumbers} onCheckedChange={(v) => set("pageNumbers", v)} />
          </Field>
          <Field data-invalid={!!errors.footer || undefined}>
            <FieldLabel htmlFor="doc-footer">Footer (optional)</FieldLabel>
            <Textarea
              id="doc-footer"
              rows={2}
              maxLength={300}
              value={look.footer}
              onChange={(e) => set("footer", e.target.value)}
              placeholder="Thank you for your business."
              aria-invalid={!!errors.footer || undefined}
            />
            <FieldDescription>Small print at the bottom of every page.</FieldDescription>
            {errors.footer && <FieldError>{errors.footer}</FieldError>}
          </Field>
        </FieldSet>

        <FieldSet>
          <FieldLegend>Your name at the end</FieldLegend>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="doc-signature">Show your name and title at the end</FieldLabel>
            </FieldContent>
            <Switch id="doc-signature" checked={look.showSignature} onCheckedChange={(v) => set("showSignature", v)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field data-invalid={!!errors.name || undefined}>
              <FieldLabel htmlFor="doc-name">Name</FieldLabel>
              <Input id="doc-name" value={look.name} maxLength={80} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name || undefined} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-tagline">Line under it</FieldLabel>
              <Input id="doc-tagline" value={look.tagline} maxLength={120} onChange={(e) => set("tagline", e.target.value)} />
            </Field>
          </div>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="doc-website">Add your website link</FieldLabel>
            </FieldContent>
            <Switch id="doc-website" checked={look.showWebsite} onCheckedChange={(v) => set("showWebsite", v)} />
          </Field>
        </FieldSet>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={save} disabled={pending || !changed}>
            {pending ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
            {changed ? "Save look" : "Saved"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setLook({ ...emailLook, paper: look.paper, footer: look.footer, pageNumbers: look.pageNumbers })} disabled={matchesEmail}>
            <MailIcon data-icon="inline-start" />
            Use my email look
          </Button>
          <Button type="button" variant="ghost" onClick={() => setLook(DEFAULT_DOC_LOOK)} disabled={JSON.stringify(look) === JSON.stringify(DEFAULT_DOC_LOOK)}>
            <RotateCcwIcon data-icon="inline-start" />
            Back to the brand kit
          </Button>
        </div>
        {changed && <p className="text-sm text-muted-foreground">Not saved yet: the preview shows your changes, documents still use the saved look.</p>}
      </FieldGroup>

      <div className="flex min-w-0 flex-col gap-3 2xl:sticky 2xl:top-20 2xl:self-start">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">A sample proposal, with made-up client details and your templates.</p>
          <Button variant="outline" size="sm" asChild>
            <a href="/admin/documents/sample" target="_blank" rel="noopener">
              <ExternalLinkIcon data-icon="inline-start" />
              Open the sample PDF
            </a>
          </Button>
        </div>
        <div className="max-h-[80vh] overflow-auto rounded-lg border bg-muted/40 p-3 sm:p-5">
          <DocumentSheet model={model} look={safe} details={details} showBreaks />
        </div>
        {changed && <p className="text-sm text-muted-foreground">The sample PDF uses the saved look. Save to see your changes in it.</p>}
      </div>
    </div>
  );
}
