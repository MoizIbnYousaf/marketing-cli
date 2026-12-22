// mktg growth: small pieces of wording shared by the steps and the page.

/** Text from an input ends with one full stop, never two. */
export const asSentence = (text: string): string => (/[.!?]["\u201d')]?$/.test(text) ? text : `${text}.`);

/** The same, starting with a capital. */
export const capitalised = (text: string): string => `${text[0]!.toUpperCase()}${asSentence(text).slice(1)}`;

/** 1900 reads as "1,900" everywhere the owner looks. */
export const withCommas = (n: number): string => n.toLocaleString("en-US");

/** "21 of 1,900", or "21" when nobody counted what it was out of. */
export const ofTotal = (n: number, total: number | null): string => (total === null ? withCommas(n) : `${withCommas(n)} of ${withCommas(total)}`);
