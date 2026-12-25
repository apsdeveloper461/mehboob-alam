/** Public address of the site. Set NEXT_PUBLIC_SITE_URL in Vercel when the domain changes. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://mehboobalam.vercel.app").replace(/\/$/, "");

export const absolute = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${path}`);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatMonth(value: string) {
  const [year, month] = value.split("-");
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

export function formatRange(start: string, end: string, yearsOnly = false) {
  const f = yearsOnly ? (v: string) => v.slice(0, 4) : formatMonth;
  return `${f(start)} to ${end ? f(end) : "now"}`;
}

/** Date and time in Pakistan. Written out by hand because servers and browsers disagree on the punctuation. */
export function formatStamp(iso: string) {
  const d = new Date(Date.parse(iso) + 5 * 3_600_000);
  const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()];
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${month} ${d.getUTCFullYear()}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}
