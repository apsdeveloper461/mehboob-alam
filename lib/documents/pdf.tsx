import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Document, Font, Image, Link, Page, Path, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Block, Run } from "./format";
import { BANDS, darkBand, detailLines, docLogo, palette, type DocDetails, type DocLook } from "./look";
import { pdfPages, SIGNATURE_BOX, type DocModel, type DocSection } from "./model";
import { star } from "@/lib/tiles";

/**
 * A document drawn as a PDF, from the same model as the web page (components/documents/sheet.tsx).
 * Headings use Mona Sans from assets/; body text uses the PDF's own Helvetica (or Times for the
 * serif look), since Mona Sans ships here only in its heavier weights.
 */

const STAR = star(50, 50, 50);
let fontsReady = false;

function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Mona",
    fonts: [
      { src: path.join(process.cwd(), "assets", "mona-600.woff"), fontWeight: 600 },
      { src: path.join(process.cwd(), "assets", "mona-800.woff"), fontWeight: 800 },
    ],
  });
  // Words are never split with a hyphen at the end of a line.
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

type Colours = ReturnType<typeof palette>;

function faces(look: DocLook) {
  if (look.font === "serif") return { body: "Times-Roman", bold: "Times-Bold", head: "Times-Bold", headWeight: 700 };
  if (look.font === "system") return { body: "Helvetica", bold: "Helvetica-Bold", head: "Helvetica-Bold", headWeight: 700 };
  return { body: "Helvetica", bold: "Helvetica-Bold", head: "Mona", headWeight: 800 };
}

function Runs({ runs, c, f }: { runs: Run[]; c: Colours; f: ReturnType<typeof faces> }) {
  return (
    <>
      {runs.map((r, i) => {
        const style = r.bold ? { fontFamily: f.bold } : {};
        return r.href ? (
          <Link key={i} src={r.href} style={{ ...style, color: c.accent }}>
            {r.text}
          </Link>
        ) : (
          <Text key={i} style={style}>
            {r.text}
          </Text>
        );
      })}
    </>
  );
}

function Blocks({ blocks, c, f, look }: { blocks: Block[]; c: Colours; f: ReturnType<typeof faces>; look: DocLook }) {
  const head = { fontFamily: f.head, fontWeight: f.headWeight } as const;
  return (
    <>
      {blocks.map((b, i) => {
        const top = i === 0 ? 0 : undefined;
        if (b.kind === "heading")
          return (
            <Text
              key={i}
              minPresenceAhead={40}
              style={{ ...head, fontSize: b.level === 1 ? 17 : b.level === 2 ? 13.5 : 11.5, lineHeight: 1.25, marginTop: top ?? (b.level === 1 ? 22 : 16), marginBottom: 2 }}
            >
              {b.text}
            </Text>
          );
        if (b.kind === "p")
          return (
            <Text key={i} style={{ marginTop: top ?? 9 }}>
              <Runs runs={b.runs} c={c} f={f} />
            </Text>
          );
        if (b.kind === "list")
          return (
            <View key={i} style={{ marginTop: top ?? 9 }}>
              {b.items.map((item, j) => (
                <View key={j} wrap={false} style={{ flexDirection: "row", marginTop: j ? 4 : 0 }}>
                  <Text style={{ width: 16, color: c.accent, fontFamily: f.bold }}>{b.numbered ? `${j + 1}.` : "•"}</Text>
                  <Text style={{ flex: 1 }}>
                    <Runs runs={item} c={c} f={f} />
                  </Text>
                </View>
              ))}
            </View>
          );
        if (b.kind === "note")
          return (
            <View
              key={i}
              wrap={false}
              style={{
                marginTop: top ?? 10,
                borderLeftWidth: 3,
                borderLeftColor: c.highlight,
                backgroundColor: c.panel,
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderTopRightRadius: look.rounded ? 6 : 0,
                borderBottomRightRadius: look.rounded ? 6 : 0,
              }}
            >
              <Text style={{ color: c.soft }}>
                <Runs runs={b.runs} c={c} f={f} />
              </Text>
            </View>
          );
        if (b.kind === "button")
          return (
            <View key={i} style={{ marginTop: top ?? 12, flexDirection: "row" }}>
              <Link
                src={b.href}
                style={{
                  backgroundColor: c.ink,
                  color: "#ffffff",
                  fontFamily: f.bold,
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  borderRadius: look.rounded ? 5 : 1,
                  borderBottomWidth: 3,
                  borderBottomColor: c.accent,
                  textDecoration: "none",
                }}
              >
                {b.label}
              </Link>
            </View>
          );
        return null; // page breaks are split into pages by pdfPages
      })}
    </>
  );
}

function Section({ section, c, f, look, first }: { section: DocSection; c: Colours; f: ReturnType<typeof faces>; look: DocLook; first: boolean }) {
  const heading =
    "heading" in section && section.heading ? (
      <Text minPresenceAhead={50} style={{ fontFamily: f.head, fontWeight: f.headWeight, fontSize: 14, lineHeight: 1.25, marginBottom: 8 }}>
        {section.heading}
      </Text>
    ) : null;
  if (section.type === "text")
    return (
      <View style={{ marginTop: first ? 0 : 22 }}>
        {heading}
        <Blocks blocks={section.blocks} c={c} f={f} look={look} />
      </View>
    );
  if (section.type === "checklist")
    return (
      <View style={{ marginTop: first ? 0 : 22 }}>
        {heading}
        {section.items.map((item, i) => (
          <View key={i} wrap={false} style={{ flexDirection: "row", marginTop: i ? 5 : 0 }}>
            <Svg viewBox="0 0 100 100" style={{ width: 8, height: 8, marginTop: 2.5, marginRight: 9 }}>
              <Path d={STAR} fill={c.accent} />
            </Svg>
            <Text style={{ flex: 1 }}>
              <Runs runs={item} c={c} f={f} />
            </Text>
          </View>
        ))}
      </View>
    );
  if (section.type === "price")
    return (
      <View style={{ marginTop: first ? 0 : 22 }} wrap={false}>
        {heading}
        <View style={{ flexDirection: "row", backgroundColor: c.panel, borderRadius: look.rounded ? 10 : 2, padding: 16 }}>
          <View style={{ width: "42%", borderLeftWidth: 3, borderLeftColor: c.highlight, paddingLeft: 11, paddingRight: 12 }}>
            <Text style={{ color: c.soft, fontSize: 9 }}>{section.label}</Text>
            <Text style={{ fontFamily: f.head, fontWeight: f.headWeight, fontSize: 26, lineHeight: 1.15, marginTop: 3 }}>{section.total}</Text>
            {section.detail.map((d) => (
              <Text key={d} style={{ color: c.soft, fontSize: 9, marginTop: 4 }}>
                {d}
              </Text>
            ))}
          </View>
          <View style={{ flex: 1, justifyContent: "center" }}>
            {section.lines.map(([label, value], i) => (
              <View
                key={i}
                style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: i === section.lines.length - 1 ? 0 : 0.75, borderBottomColor: c.line }}
              >
                <Text style={{ flex: 1, paddingRight: 8 }}>{label}</Text>
                <Text style={{ fontFamily: f.bold }}>{value}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  if (section.type === "signatures")
    return (
      <View style={{ marginTop: first ? 0 : 22 }} wrap={false}>
        {heading}
        <View style={{ flexDirection: "row" }}>
          {section.parties.map((p, i) => (
            <View key={i} style={{ flex: 1, marginRight: i < section.parties.length - 1 ? 28 : 0 }}>
              <Text style={{ color: c.soft, fontSize: 9 }}>{p.role}</Text>
              <View style={{ height: 54, marginTop: 4, borderBottomWidth: 0.75, borderBottomColor: c.ink, justifyContent: "flex-end" }}>
                {p.drawn ? (
                  <Svg viewBox={`0 0 ${SIGNATURE_BOX.width} ${SIGNATURE_BOX.height}`} style={{ width: 156, height: 52 }}>
                    <Path d={p.drawn} fill="none" stroke={c.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                ) : p.signed ? (
                  <Text style={{ fontFamily: "Times-Roman", fontStyle: "italic", fontSize: 20, lineHeight: 1.2, paddingBottom: 4 }}>{p.name}</Text>
                ) : null}
              </View>
              <Text style={{ fontFamily: f.bold, marginTop: 5 }}>{p.name || "Name not added yet"}</Text>
              {p.lines.map((l) => (
                <Text key={l} style={{ color: c.soft, fontSize: 9 }}>
                  {l}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </View>
    );
  return (
    <View style={{ marginTop: first ? 0 : 22 }} wrap={false}>
      {heading}
      {section.rows.map(([k, v], i) => (
        <View key={i} style={{ flexDirection: "row", marginTop: i ? 3 : 0 }}>
          <Text style={{ width: 130, color: c.soft }}>{k}</Text>
          <Text style={{ flex: 1, fontFamily: f.bold }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

function Logo({ look, onBand }: { look: DocLook; onBand: boolean }) {
  const logo = docLogo(look);
  const nameColour = onBand && darkBand(look) ? "#ffffff" : look.ink;
  const name = <Text style={{ fontFamily: "Mona", fontWeight: 800, fontSize: 13, lineHeight: 1.2, color: nameColour }}>{look.name}</Text>;
  if (!logo) return look.showName ? name : null;
  // A saved file is read as bytes: a Windows path given as a string is taken for a web address.
  const src = logo.file ? { data: readFileSync(path.join(process.cwd(), "public", "email", logo.file)), format: "png" as const } : logo.src;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images take no alt text */}
      <Image src={src} style={{ width: logo.width * 0.75, ...(logo.height ? { height: logo.height * 0.75 } : {}) }} />
      {logo.nameBeside && <View style={{ marginLeft: 8 }}>{name}</View>}
    </View>
  );
}

function Sheet({ model, look, details }: { model: DocModel; look: DocLook; details: DocDetails }) {
  const c = palette(look);
  const f = faces(look);
  const band = look.headerBg !== "page";
  const centre = look.align === "center";
  const footer = [look.footer, details.note].filter(Boolean).join("\n");
  const from = detailLines(details);
  const pages = pdfPages(model.sections);
  // Every page keeps a top margin; the band on the first page pulls up into it.
  const styles = {
    // react-pdf turns a bare line height into points where it is written (1.5 × that box's font size)
    // and hands the points down. So it is set on the body with its size, larger text sets its own, and
    // none may reach the fixed footer: a footer with any line height is not drawn at all.
    page: { fontFamily: f.body, fontSize: 10, color: c.ink, paddingTop: 44, paddingBottom: 56, paddingHorizontal: 0 },
    body: { paddingHorizontal: 50, fontSize: 10, lineHeight: 1.5 },
  };
  return (
    <Document title={model.title} author={details.name} subject={model.label} creator={details.name} producer={details.name}>
      {pages.map((sections, pi) => (
        <Page key={pi} size={look.paper === "letter" ? "LETTER" : "A4"} style={styles.page}>
          {pi === 0 && band && (
            <View
              style={{
                backgroundColor: BANDS[look.headerBg as keyof typeof BANDS],
                marginTop: -44,
                paddingVertical: 18,
                paddingHorizontal: 50,
                flexDirection: "row",
                justifyContent: centre ? "center" : "flex-start",
                borderBottomWidth: look.headerBg === "white" ? 0.75 : 0,
                borderBottomColor: c.line,
                marginBottom: 30,
              }}
            >
              <Logo look={look} onBand />
            </View>
          )}
          <View style={styles.body}>
            {pi === 0 && (
              <>
                {!band && (
                  <View style={{ flexDirection: "row", justifyContent: centre ? "center" : "flex-start", marginBottom: 26 }}>
                    <Logo look={look} onBand={false} />
                  </View>
                )}
                <Text style={{ fontFamily: f.bold, color: c.accent, fontSize: 10 }}>
                  {model.label}
                  {model.number ? <Text style={{ color: c.soft }}>{`  ${model.number}`}</Text> : null}
                </Text>
                <Text style={{ fontFamily: f.head, fontWeight: f.headWeight, fontSize: 24, lineHeight: 1.15, marginTop: 4 }}>{model.title}</Text>
                {model.stamp && (
                  <View style={{ flexDirection: "row", marginTop: 8 }}>
                    <Text
                      style={{
                        fontFamily: f.bold,
                        fontSize: 9,
                        color: c.stamp[model.stamp.tone][0],
                        backgroundColor: c.stamp[model.stamp.tone][1],
                        paddingVertical: 3,
                        paddingHorizontal: 8,
                        borderRadius: 9,
                      }}
                    >
                      {model.stamp.text}
                    </Text>
                  </View>
                )}

                <View style={{ flexDirection: "row", marginTop: 18, paddingVertical: 12, borderTopWidth: 0.75, borderBottomWidth: 0.75, borderColor: c.line, fontSize: 9, lineHeight: 1.5 }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={{ color: c.soft }}>{model.to.heading}</Text>
                    <Text style={{ fontFamily: f.bold, marginTop: 2 }}>{model.to.name || "Name not added yet"}</Text>
                    {model.to.lines.map((l) => (
                      <Text key={l} style={{ color: c.soft }}>
                        {l}
                      </Text>
                    ))}
                  </View>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={{ color: c.soft }}>From</Text>
                    <Text style={{ fontFamily: f.bold, marginTop: 2 }}>{details.name}</Text>
                    {from.map((l) => (
                      <Text key={l} style={{ color: c.soft }}>
                        {l}
                      </Text>
                    ))}
                  </View>
                  <View style={{ flex: 1 }}>
                    {model.facts.map(([k, v]) => (
                      <View key={k} style={{ flexDirection: "row" }}>
                        <Text style={{ color: c.soft, width: 62 }}>{k}</Text>
                        <Text style={{ fontFamily: f.bold, flex: 1 }}>{v}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </>
            )}

            {sections.map((s, i) => (
              <Section key={i} section={s} c={c} f={f} look={look} first={pi > 0 && i === 0} />
            ))}

            {pi === pages.length - 1 && look.showSignature && !model.sections.some((s) => s.type === "signatures") && (
              <View wrap={false} style={{ flexDirection: "row", marginTop: 28, paddingTop: 14, borderTopWidth: 0.75, borderTopColor: c.line }}>
                <View style={{ width: 3, backgroundColor: c.highlight, borderRadius: 2, marginRight: 10 }} />
                <View>
                  <Text style={{ fontFamily: f.bold, fontSize: 11, lineHeight: 1.35 }}>{look.name}</Text>
                  {look.tagline ? <Text style={{ color: c.soft, fontSize: 9 }}>{look.tagline}</Text> : null}
                  {look.showWebsite && details.website ? (
                    <Link src={details.website} style={{ color: c.accent, fontSize: 9, textDecoration: "none" }}>
                      {details.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </Link>
                  ) : null}
                </View>
              </View>
            )}
          </View>

          <View fixed style={{ position: "absolute", bottom: 20, left: 50, right: 50, flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ flex: 1, paddingRight: 20, fontSize: 7.5, color: c.faint }}>{footer}</Text>
            {look.pageNumbers && <Text style={{ fontSize: 7.5, color: c.faint }} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />}
          </View>
        </Page>
      ))}
    </Document>
  );
}

/** The PDF file for a document. */
export async function documentPdf(model: DocModel, look: DocLook, details: DocDetails): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<Sheet model={model} look={look} details={details} />);
}

/** A safe file name for the download, like "Proposal - Clinic website.pdf". */
export const pdfName = (model: DocModel) =>
  `${
    [model.label, model.number, model.title]
      .filter(Boolean)
      .join(" - ")
      .replace(/[^\w .,()-]+/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || model.label
  }.pdf`;
