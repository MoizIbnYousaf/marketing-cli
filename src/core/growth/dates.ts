// mktg growth: calendar days in the owner's own timezone. An evening entry in
// Toronto must not be dated tomorrow, so nothing here goes through UTC.

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number): string => String(n).padStart(2, "0");

export const localDate = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const dayNumber = (date: string): number => {
  const [, y, m, d] = DATE_RE.exec(date)!;
  return Date.UTC(Number(y), Number(m) - 1, Number(d)) / DAY_MS;
};

export const isDate = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return parsed.toISOString().slice(0, 10) === value;
};

export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

export const addDays = (date: string, days: number): string =>
  new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "March 31", with the year only when it is not this year. */
export const plainDate = (date: string, today: string): string => {
  const [, y, m, d] = DATE_RE.exec(date)!;
  const day = `${MONTHS[Number(m) - 1]} ${Number(d)}`;
  return y === today.slice(0, 4) ? day : `${day}, ${y}`;
};
