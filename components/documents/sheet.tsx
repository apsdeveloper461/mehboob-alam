import { cn } from "cn";
import type { Block, Run } from "@/lib/documents/format";
import { BANDS, darkBand, detailLines, docLogo, palette, type DocDetails, type DocLook } from "@/lib/documents/look";
import { SIGNATURE_BOX, type DocModel, type DocSection } from "@/lib/documents/model";
import { star } from "@/lib/tiles";

/**
 * A document drawn as a web page: the public proposal, contract and invoice pages and every
 * preview in the admin. lib/documents/pdf.tsx draws the same model as a PDF. Always light, in
 * the document look's colours, whatever theme the admin is in. Works on the server and in the
 * browser (no hooks), so the editors can redraw it on every key press.
 */

const STAR = star(50, 50, 50);

const FONTS: Record<DocLook["font"], string> = {
  mona: "var(--font-mona), 'Mona Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
};

type Colours = ReturnType<typeof palette>;

function Text({ runs, c }: { runs: Run[]; c: Colours }) {
  return (
    <>
      {runs.map((r, i) => {
        const inner = r.bold ? <strong className="font-bold">{r.text}</strong> : r.text;
        return r.href ? (
          <a key={i} href={r.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2" style={{ color: c.accent }}>
            {inner}
          </a>
        ) : (
          <span key={i}>{inner}</span>
        );
      })}
    </>
  );
}

function Blocks({ blocks, c, look, showBreaks }: { blocks: Block[]; c: Colours; look: DocLook; showBreaks: boolean }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === "heading") {
          const Tag = b.level === 1 ? "h2" : b.level === 2 ? "h3" : "h4";
          return (
            <Tag key={i} className={cn("font-extrabold leading-snug first:mt-0", b.level === 1 ? "mt-10 text-2xl" : b.level === 2 ? "mt-8 text-lg" : "mt-6 text-base")}>
              {b.text}
            </Tag>
          );
        }
        if (b.kind === "p")
          return (
            <p key={i} className="mt-4 whitespace-pre-line leading-relaxed first:mt-0">
              <Text runs={b.runs} c={c} />
            </p>
          );
        if (b.kind === "list") {
          const Tag = b.numbered ? "ol" : "ul";
          return (
            <Tag key={i} className={cn("mt-4 flex flex-col gap-1.5 pl-5 leading-relaxed first:mt-0", b.numbered ? "list-decimal" : "list-disc")} style={{ ["--tw-marker" as string]: c.accent }}>
              {b.items.map((item, j) => (
                <li key={j} className="pl-1 marker:text-[color:var(--tw-marker)]">
                  <Text runs={item} c={c} />
                </li>
              ))}
            </Tag>
          );
        }
        if (b.kind === "note")
          return (
            <p
              key={i}
              className={cn("mt-4 whitespace-pre-line border-l-4 px-4 py-3 leading-relaxed first:mt-0", look.rounded && "rounded-r-lg")}
              style={{ borderColor: c.highlight, background: c.panel, color: c.soft }}
            >
              <Text runs={b.runs} c={c} />
            </p>
          );
        if (b.kind === "button")
          return (
            <p key={i} className="mt-5 first:mt-0">
              <a
                href={b.href}
                target="_blank"
                rel="noopener noreferrer"
                className={cn("inline-block border-b-4 px-5 py-3 font-bold text-white", look.rounded ? "rounded-lg" : "rounded-sm")}
                style={{ background: c.ink, borderColor: c.accent }}
              >
                {b.label}
              </a>
            </p>
          );
        return showBreaks ? (
          <div key={i} className="my-8 flex items-center gap-3 text-xs" style={{ color: c.faint }}>
            <span className="h-px flex-1 border-t border-dashed" style={{ borderColor: c.line }} />
            New page in the PDF
            <span className="h-px flex-1 border-t border-dashed" style={{ borderColor: c.line }} />
          </div>
        ) : (
          <div key={i} className="h-8" aria-hidden="true" />
        );
      })}
    </>
  );
}

function Section({ section, c, look, showBreaks }: { section: DocSection; c: Colours; look: DocLook; showBreaks: boolean }) {
  const heading = "heading" in section && section.heading ? <h2 className="mb-4 text-xl font-extrabold">{section.heading}</h2> : null;
  if (section.type === "text")
    return (
      <section className="mt-10">
        {heading}
        <Blocks blocks={section.blocks} c={c} look={look} showBreaks={showBreaks} />
      </section>
    );
  if (section.type === "checklist")
    return (
      <section className="mt-10">
        {heading}
        <ul className="flex flex-col gap-2.5 leading-relaxed">
          {section.items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <svg viewBox="0 0 100 100" aria-hidden="true" className="mt-[0.3em] size-3.5 shrink-0">
                <path d={STAR} fill={c.accent} />
              </svg>
              <span>
                <Text runs={item} c={c} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  if (section.type === "price")
    return (
      <section className="mt-10">
        {heading}
        <div className={cn("grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:p-7", look.rounded ? "rounded-xl" : "rounded-sm")} style={{ background: c.panel }}>
          <div className="border-l-4 pl-4" style={{ borderColor: c.highlight }}>
            <p className="text-sm font-semibold" style={{ color: c.soft }}>
              {section.label}
            </p>
            <p className="mt-1 text-4xl font-extrabold tabular-nums leading-none sm:text-5xl">{section.total}</p>
            {section.detail.map((d) => (
              <p key={d} className="mt-2 text-sm" style={{ color: c.soft }}>
                {d}
              </p>
            ))}
          </div>
          <table className="w-full self-center text-sm">
            <tbody>
              {section.lines.map(([label, value], i) => (
                <tr key={i} className="border-b last:border-0" style={{ borderColor: c.line }}>
                  <td className="py-2.5 pr-4">{label}</td>
                  <td className="py-2.5 text-right font-bold tabular-nums">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  if (section.type === "signatures")
    return (
      <section className="mt-10 break-inside-avoid">
        {heading}
        <div className="grid gap-8 sm:grid-cols-2">
          {section.parties.map((p, i) => (
            <div key={i} className="min-w-0">
              <p className="text-sm" style={{ color: c.soft }}>
                {p.role}
              </p>
              <div className="mt-2 flex h-20 items-end border-b" style={{ borderColor: c.ink }}>
                {p.drawn ? (
                  <svg viewBox={`0 0 ${SIGNATURE_BOX.width} ${SIGNATURE_BOX.height}`} role="img" aria-label={`Signature of ${p.name}`} className="h-full w-auto max-w-full">
                    <path d={p.drawn} fill="none" stroke={c.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : p.signed ? (
                  <span className="truncate pb-2 text-3xl italic" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
                    {p.name}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 font-bold">{p.name || "Name not added yet"}</p>
              {p.lines.map((l) => (
                <p key={l} className="text-sm" style={{ color: c.soft }}>
                  {l}
                </p>
              ))}
            </div>
          ))}
        </div>
      </section>
    );
  return (
    <section className="mt-10">
      {heading}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
        {section.rows.map(([k, v], i) => (
          <div key={i} className="contents">
            <dt style={{ color: c.soft }}>{k}</dt>
            <dd className="break-words font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Logo({ look, onBand }: { look: DocLook; onBand: boolean }) {
  const logo = docLogo(look);
  const nameColour = onBand && darkBand(look) ? "#ffffff" : look.ink;
  if (!logo)
    return look.showName ? (
      <span className="text-lg font-extrabold" style={{ color: nameColour }}>
        {look.name}
      </span>
    ) : null;
  return (
    <span className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- brand files at their own size, the same ones the PDF uses */}
      <img src={logo.src} alt={look.name} width={logo.width} height={logo.height ?? undefined} className="block h-auto max-w-full" style={{ width: logo.width }} />
      {logo.nameBeside && (
        <span className="text-lg font-extrabold" style={{ color: nameColour }}>
          {look.name}
        </span>
      )}
    </span>
  );
}

export function DocumentSheet({ model, look, details, showBreaks = false, className }: { model: DocModel; look: DocLook; details: DocDetails; showBreaks?: boolean; className?: string }) {
  const c = palette(look);
  const band = look.headerBg !== "page";
  const centre = look.align === "center";
  const from = detailLines(details);
  return (
    <article
      data-theme="light"
      className={cn("mx-auto w-full max-w-[820px] overflow-hidden border bg-white text-[15px] shadow-sm", look.rounded ? "rounded-2xl" : "rounded-sm", className)}
      style={{ color: c.ink, fontFamily: FONTS[look.font], borderColor: c.line, colorScheme: "light" }}
    >
      {band && (
        <div
          className={cn("flex px-[7%] py-6", centre && "justify-center")}
          style={{ background: BANDS[look.headerBg as keyof typeof BANDS], borderBottom: look.headerBg === "white" ? `1px solid ${c.line}` : undefined }}
        >
          <Logo look={look} onBand />
        </div>
      )}
      <div className="px-[7%] pb-12 pt-10">
        {!band && (
          <div className={cn("mb-10 flex", centre && "justify-center")}>
            <Logo look={look} onBand={false} />
          </div>
        )}
        <header>
          <p className="text-sm font-bold" style={{ color: c.accent }}>
            {model.label}
            {model.number ? (
              <span className="ml-2 font-semibold tabular-nums" style={{ color: c.soft }}>
                {model.number}
              </span>
            ) : null}
          </p>
          <h1 className="mt-2 text-balance text-[clamp(1.75rem,4.2vw,2.6rem)] font-extrabold leading-[1.1]">{model.title}</h1>
          {model.stamp && (
            <p className="mt-4 inline-block rounded-full px-3 py-1 text-sm font-bold" style={{ color: c.stamp[model.stamp.tone][0], background: c.stamp[model.stamp.tone][1] }}>
              {model.stamp.text}
            </p>
          )}
        </header>

        <div className="mt-8 grid gap-6 border-y py-6 text-sm sm:grid-cols-3" style={{ borderColor: c.line }}>
          <div>
            <p style={{ color: c.soft }}>{model.to.heading}</p>
            <p className="mt-1 font-bold">{model.to.name || "Name not added yet"}</p>
            {model.to.lines.map((l) => (
              <p key={l} className="break-words" style={{ color: c.soft }}>
                {l}
              </p>
            ))}
          </div>
          <div>
            <p style={{ color: c.soft }}>From</p>
            <p className="mt-1 font-bold">{details.name}</p>
            {from.map((l) => (
              <p key={l} className="break-words" style={{ color: c.soft }}>
                {l}
              </p>
            ))}
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-1">
            {model.facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt style={{ color: c.soft }}>{k}</dt>
                <dd className="text-right font-semibold sm:text-left">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        {model.sections.map((s, i) => (
          <Section key={i} section={s} c={c} look={look} showBreaks={showBreaks} />
        ))}

        {look.showSignature && !model.sections.some((s) => s.type === "signatures") && (
          <div className="mt-12 flex gap-4 border-t pt-6 text-sm" style={{ borderColor: c.line }}>
            <span className="w-1 shrink-0 rounded-full" style={{ background: c.highlight }} />
            <p style={{ color: c.soft }}>
              <span className="block text-base font-bold" style={{ color: c.ink }}>
                {look.name}
              </span>
              {look.tagline}
              {look.showWebsite && details.website && (
                <a href={details.website} className="block" style={{ color: c.accent }}>
                  {details.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </a>
              )}
            </p>
          </div>
        )}
      </div>
      {(look.footer || details.note) && (
        <footer className="whitespace-pre-line px-[7%] py-4 text-xs leading-relaxed" style={{ background: c.panel, color: c.soft }}>
          {[look.footer, details.note].filter(Boolean).join("\n")}
        </footer>
      )}
    </article>
  );
}
