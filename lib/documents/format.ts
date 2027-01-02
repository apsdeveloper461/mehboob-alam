/**
 * How document text is written and laid out. You paste or type plain text in the admin and it
 * becomes headings, paragraphs, lists and buttons in your design. The same blocks draw the web
 * page, the preview and the PDF, so all three always agree. Safe in the browser.
 *
 *   # Heading, ## Smaller heading, ### Small heading
 *   A blank line starts a new paragraph.
 *   - or * starts a bullet; 1. starts a numbered line
 *   > starts a note in a soft box
 *   **bold words**
 *   [Button text](https://link) on its own line is a button
 *   --- on its own line starts a new page in the PDF
 */

export type Run = { text: string; bold?: boolean; href?: string };

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "p"; runs: Run[] }
  | { kind: "list"; numbered: boolean; items: Run[][] }
  | { kind: "note"; runs: Run[] }
  | { kind: "button"; label: string; href: string }
  | { kind: "break" };

const URL = /https?:\/\/[^\s<]+[^\s<.,;:!?)"']/g;
const BUTTON = /^\[([^\]]{1,80})\]\((https?:\/\/[^\s)]+)\)$/;

/** Links inside a run of text become their own runs, so the page and the PDF can make them clickable. */
function withLinks(run: Run): Run[] {
  const out: Run[] = [];
  let last = 0;
  for (const match of run.text.matchAll(URL)) {
    const at = match.index ?? 0;
    if (at > last) out.push({ ...run, text: run.text.slice(last, at) });
    out.push({ ...run, text: match[0].replace(/^https?:\/\//, ""), href: match[0] });
    last = at + match[0].length;
  }
  if (last < run.text.length) out.push({ ...run, text: run.text.slice(last) });
  return out;
}

/** Text with **bold** parts and links, as runs. An unclosed ** stays as typed. */
export function runs(text: string): Run[] {
  const parts = text.split(/\*\*([^*]+?)\*\*/g);
  return parts.flatMap((part, i) => (part ? withLinks({ text: part, ...(i % 2 ? { bold: true } : {}) }) : []));
}

const BULLET = /^[-*•]\s+/;
const NUMBER = /^\d+[.)]\s+/;

/** Plain text, as written in the admin, to blocks. */
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { numbered: boolean; items: string[] } | null = null;
  let note: string[] = [];

  const close = () => {
    if (para.length) blocks.push({ kind: "p", runs: runs(para.join("\n")) });
    if (list) blocks.push({ kind: "list", numbered: list.numbered, items: list.items.map(runs) });
    if (note.length) blocks.push({ kind: "note", runs: runs(note.join("\n")) });
    para = [];
    list = null;
    note = [];
  };

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      close();
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      close();
      blocks.push({ kind: "heading", level: heading[1].length as 1 | 2 | 3, text: heading[2].replace(/\*\*/g, "").trim() });
      continue;
    }
    if (/^(-{3,}|\[page break\])$/i.test(line)) {
      close();
      blocks.push({ kind: "break" });
      continue;
    }
    const button = line.match(BUTTON);
    if (button) {
      close();
      blocks.push({ kind: "button", label: button[1], href: button[2] });
      continue;
    }
    const numbered = NUMBER.test(line);
    if (BULLET.test(line) || numbered) {
      if (para.length || note.length || (list && list.numbered !== numbered)) close();
      list ??= { numbered, items: [] };
      list.items.push(line.replace(numbered ? NUMBER : BULLET, ""));
      continue;
    }
    if (line.startsWith(">")) {
      if (para.length || list) close();
      note.push(line.replace(/^>\s?/, ""));
      continue;
    }
    if (list || note.length) close();
    para.push(line);
  }
  close();
  return blocks;
}

const runsText = (r: Run[]) => r.map((x) => (x.href ? x.href : x.text)).join("");

/** The blocks as plain text, for the text version of an email and for search. */
export function blocksText(blocks: Block[]): string {
  return blocks
    .map((b) => {
      if (b.kind === "heading") return b.text;
      if (b.kind === "p" || b.kind === "note") return runsText(b.runs);
      if (b.kind === "list") return b.items.map((item, i) => `${b.numbered ? `${i + 1}.` : "-"} ${runsText(item)}`).join("\n");
      if (b.kind === "button") return `${b.label}: ${b.href}`;
      return "";
    })
    .filter(Boolean)
    .join("\n\n");
}

/** What each piece of markup does, for the help under every editor. */
export const FORMAT_HELP: [string, string][] = [
  ["# Heading", "A heading. ## and ### make smaller ones."],
  ["**words**", "Bold."],
  ["- item", "A bullet list. 1. makes a numbered list."],
  ["> text", "A note in a soft box."],
  ["[Pay now](https://…)", "A button, on its own line."],
  ["---", "A new page in the PDF."],
];
