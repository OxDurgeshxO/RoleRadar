// Report dates, always in UTC and one format. Locale-based formatting gives different text on the
// server and in the browser, which makes React report a hydration error and redraw the page.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "5 Dec" */
export function dayMonth(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "5 Dec 2026" */
export function reportDate(iso: string): string {
  return `${dayMonth(iso)} ${new Date(iso).getUTCFullYear()}`;
}

/** "5 Dec 2026, 09:07 UTC" */
export function reportDateTime(iso: string): string {
  return `${reportDate(iso)}, ${new Date(iso).toISOString().slice(11, 16)} UTC`;
}
