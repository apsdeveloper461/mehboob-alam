/**
 * Report tables as CSV files. Pure, so the tests can run it. Money arrives in
 * cents and leaves as dollars; parts of a whole arrive as 0 to 1 and leave as
 * percentages, so a spreadsheet can add them up.
 */

export type Kind = "text" | "money" | "count" | "percent" | "days";
export type CsvColumn = { key: string; label: string; kind?: Kind };
export type CsvRow = Record<string, string | number | null | undefined>;

const UNITS: Partial<Record<Kind, string>> = { money: " ($)", percent: " (%)", days: " (days)" };

/** One cell. Text a spreadsheet would run as a formula starts with an apostrophe, so it stays text. */
export function csvCell(value: string | number | null | undefined, kind: Kind = "text") {
  if (value == null) return "";
  if (typeof value === "number") return kind === "money" ? (value / 100).toFixed(2) : kind === "percent" ? String(Math.round(value * 1000) / 10) : String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(columns: CsvColumn[], rows: CsvRow[]) {
  const head = columns.map((c) => csvCell(`${c.label}${UNITS[c.kind ?? "text"] ?? ""}`)).join(",");
  return [head, ...rows.map((r) => columns.map((c) => csvCell(r[c.key], c.kind)).join(","))].join("\r\n");
}
