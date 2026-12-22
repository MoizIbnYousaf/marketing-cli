// mktg growth: small pieces of wording shared by the steps and the page.

/** Text from an input ends with one full stop, never two. */
export const asSentence = (text: string): string => (/[.!?]["\u201d')]?$/.test(text) ? text : `${text}.`);

/** The same, starting with a capital. */
export const capitalised = (text: string): string => `${text[0]!.toUpperCase()}${asSentence(text).slice(1)}`;
