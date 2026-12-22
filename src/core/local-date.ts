// mktg: the calendar date where the user is.

/**
 * YYYY-MM-DD in the machine's time zone. `toISOString()` gives the UTC date,
 * which is already tomorrow on a Toronto evening.
 */
export const localDate = (at: Date = new Date()): string =>
  [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
