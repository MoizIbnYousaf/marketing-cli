// mktg: "five thousand" and "5k" are the same claim as "5,000". Pure functions, no I/O.

const SMALL = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES: Readonly<Record<string, number>> = { hundred: 100, thousand: 1_000, k: 1_000, million: 1_000_000, m: 1_000_000, billion: 1_000_000_000 };

const WORD = [...SMALL, ...TENS, "hundred", "thousand", "million", "billion"].join("|");
const RUN_RE = new RegExp(String.raw`\b(?:${WORD})(?:[\s-]+(?:and\s+)?(?:${WORD}))*\b`, "gi");
const DIGITS_RE = /(\d[\d,]*(?:\.\d+)?)(?:\s*(k|m|hundred|thousand|million|billion)\b)?/gi;

const valueOf = (run: string): number => {
  let total = 0;
  let current = 0;
  for (const word of run.toLowerCase().split(/[\s-]+/)) {
    if (SMALL.includes(word)) current += SMALL.indexOf(word);
    else if (TENS.includes(word)) current += (TENS.indexOf(word) + 2) * 10;
    else if (word === "hundred") current = (current || 1) * 100;
    else if (word in SCALES) {
      total += (current || 1) * SCALES[word]!;
      current = 0;
    }
  }
  return total + current;
};

/** Numbers spelled out become digits. Values under `min` stay words: "one of them" is not a count. */
export const withDigits = (text: string, min: number): string =>
  text.replace(RUN_RE, (run) => (valueOf(run) >= min ? String(valueOf(run)) : run));

/** Every number in the text, however it is written. */
export const numbersIn = (text: string): readonly number[] =>
  Array.from(withDigits(text, 2).matchAll(DIGITS_RE), ([, digits, scale]) => Number(digits!.replace(/,/g, "")) * (scale ? SCALES[scale.toLowerCase()]! : 1));
