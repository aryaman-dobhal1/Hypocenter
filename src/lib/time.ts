// Time on the timeline is measured in UTC days since 1970-01-01 (a float). All formatting is UTC
// unless a function says otherwise, so the same event shows the same date for every visitor.

export const DAY_MS = 86_400_000;
export const dayOf = (ms: number) => ms / DAY_MS;
export const msOf = (day: number) => day * DAY_MS;
export const CATALOG_START_DAY = dayOf(Date.UTC(1975, 0, 1));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDay(day: number, precision: "day" | "month" | "year" = "day") {
  const d = new Date(msOf(day));
  const y = d.getUTCFullYear();
  if (precision === "year") return String(y);
  if (precision === "month") return `${MONTHS[d.getUTCMonth()]} ${y}`;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${y}`;
}

export function formatUtc(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

export function formatAgo(ms: number, now: number) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** ISO date (yyyy-mm-dd) for <input type="date">, in UTC. */
export const isoDate = (day: number) => new Date(msOf(day)).toISOString().slice(0, 10);
export const dayFromIso = (iso: string) => {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) ? dayOf(t) : null;
};

export function yearStartDay(y: number) {
  return dayOf(Date.UTC(y, 0, 1));
}
