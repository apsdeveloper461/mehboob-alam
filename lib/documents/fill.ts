/**
 * Placeholders in document templates, like {{client}} or {{price}}. Known ones fill in from
 * the client and the deal; an unknown one (a typo like {{clinet}}) stays visible, so it is easy
 * to spot in the preview before anything is sent. Safe in the browser.
 */

export type Values = Record<string, string>;

const FIELD = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Every placeholder a text uses, in order, once each. */
export const fieldsIn = (source: string) => [...new Set([...source.matchAll(FIELD)].map((m) => m[1]))];

/** Placeholders a text uses that this kind of document doesn't know. */
export const unknownFields = (source: string, known: readonly string[]) => fieldsIn(source).filter((key) => !known.includes(key));

/**
 * Fills a template. A line holding only placeholders that are empty for this client is dropped,
 * so an address that isn't known leaves no blank line behind.
 */
export function fillDoc(source: string, values: Values): string {
  const has = (key: string) => Object.prototype.hasOwnProperty.call(values, key);
  return source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => {
      const keys = [...line.matchAll(FIELD)].map((m) => m[1]);
      return !(
        keys.length &&
        line
          .replace(FIELD, "")
          .trim()
          .replace(/^[-*•>]\s*$/, "") === "" &&
        keys.every((k) => has(k) && !values[k].trim())
      );
    })
    .join("\n")
    .replace(FIELD, (whole, key: string) => (has(key) ? values[key].trim() : whole))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
