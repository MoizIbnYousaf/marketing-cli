// mktg: line checks for claims that need proof and for words that say nothing.
// Used by copy-lint.ts. Pure functions, no I/O.

import { withDigits } from "./number-words";

const NUM = String.raw`\d[\d,.]*\s*(?:k|m|thousand|million|billion|hundred)?\b\+?`;
const ABOUT = String.raw`(?:over|more than|nearly|almost|about|around|some)\s+`;
const MANY = String.raw`(?:tens of |hundreds of )?(?:dozens|hundreds|thousands|millions)\b`;
const PEOPLE =
  "customers|users|teams|companies|businesses|brands|subscribers|founders|creators|marketers|developers|agencies|clients|members";

/** "Trusted by 5,000 cafes", "loved by thousands of founders". */
const ENDORSED_RE = new RegExp(
  String.raw`\b(?:trusted|loved|chosen|recommended|preferred)\s+by\s+(?:${ABOUT})?(?:${NUM}|${MANY})`,
  "i",
);
/** "Used by 5,000 owners". Named buyers only: "used by 3 commands" is about software. */
const USED_BY_RE = new RegExp(
  String.raw`\b(?:used|picked|adopted|backed)\s+by\s+(?:${ABOUT})?(?:${NUM}|${MANY})\s+(?:of\s+)?(?:[a-z-]+\s+)?(?:${PEOPLE}|owners|people|shops|stores|restaurants|cafes|studios|schools|freelancers|startups|readers|families)\b`,
  "i",
);
/** "40 Toronto cafes pay for it", "thousands of cafes trust us". Group 1 is what comes before the number. */
const BUYERS_ACT_RE = new RegExp(
  String.raw`^(.*?)(?<![\d$.,-])(?!0\b)(?:${NUM}|${MANY}(?:\s+of)?)\s+(?:(?!(?:who|that|to|can|could|will|may|might|should|must)\b)[\w-]+\s+){1,4}?(?:trust|use|love|choose|chose|pay for|rely on|depend on|run on|switched to)\s+(?:us|it|this|our)\b`,
  "i",
);
/** "340 teams", "12,000+ happy customers". Group 1 is what comes before the number. */
const HEADCOUNT_RE = new RegExp(String.raw`^(.*?)(?<![\d$.,-])(?!0\b)${NUM}\s+(?:[a-z-]+\s+)?(?:${PEOPLE})\b(.*)$`, "i");
/** "Hundreds of teams", "dozens of small studios". Group 1 is what comes before. */
const CROWD_RE = new RegExp(String.raw`^(.*?)\b${MANY}\s+of\s+(?:[a-z-]+\s+){0,2}(?:${PEOPLE}|owners|shops|stores|restaurants|cafes|studios|schools|freelancers|startups|families)\b(.*)$`, "i");
/** A count that is a limit, an instruction or a step, not a statement about who already bought. */
const NOT_A_HEADCOUNT_BEFORE =
  /\b(?:first|next|last|up to|under|below|fewer than|less than|at least|at most|minimum(?: of)?|maximum(?: of)?|per|every|each|for|of|to|with|from|find|get|reach|interview|ask|email|call|contact|recruit|invite|pick|choose|list|if|when|until|after|once|your|say|suppose|imagine|picture)\s+(?:your\s+|the\s+|our\s+)?(?:first\s+)?$|[<>=≤≥~]\s*$/i;
const NOT_A_HEADCOUNT_AFTER = /^\s*(?:included|max\b|maximum|limit|per\b|or (?:fewer|less|more)|\/)/i;

const RESULT_VERB =
  "sav(?:e(?! rate)|es|ed|ing)|cut(?:s|ting)?|reduc(?:e|es|ed|ing)|increas(?:e|es|ed|ing)|boost(?:s|ed|ing)?|improv(?:e|es|ed|ing)|grow(?:s|ing)?|grew|lift(?:s|ed|ing)?|rais(?:e|es|ed|ing)|lower(?:s|ed|ing)?|slash(?:es|ed|ing)?";
const COMPARED = "faster|cheaper|quicker|better|easier|more|less|fewer|higher|lower|longer|shorter";
const RESULT_RES: readonly RegExp[] = [
  // "saves cafes 30%", "increase your conversions by 40%", "cut food waste 18%"
  new RegExp(String.raw`\b(?:${RESULT_VERB})\b[^.!?|]{0,40}?\b\d[\d.]*(?:%(?!\s+(?:confidence|power|sure))|x\b)`, "i"),
  // "25% more replies", "3x faster"
  new RegExp(String.raw`\b\d[\d.]*(?:%|x)\s+(?:${COMPARED})\b`, "i"),
];
/** "Save 20% when you pay yearly" is a price. */
const DISCOUNT_RE = /\b(?:annual(?:ly)?|yearly|billed|discount|coupon|promo|code|checkout|off)\b/i;
/** "Goal: increase trials by 20%" is a target, not a promise about the product. */
const TARGET_RE = /\b(?:goal|target|objective|aim|hypothesis|threshold)\b/i;

const isHeadcount = (line: string): boolean => {
  const match = HEADCOUNT_RE.exec(line) ?? CROWD_RE.exec(line);
  return match !== null && !NOT_A_HEADCOUNT_BEFORE.test(match[1]!) && !NOT_A_HEADCOUNT_AFTER.test(match[2]!);
};

/** Words this small are often not counts: "one of them", "two ways". */
const SMALLEST_COUNT_IN_WORDS = 10;

/** True when the line says how many customers there are. */
export const countsCustomers = (raw: string): boolean => {
  const line = withDigits(raw, SMALLEST_COUNT_IN_WORDS);
  const act = BUYERS_ACT_RE.exec(line);
  return ENDORSED_RE.test(line) || USED_BY_RE.test(line) || isHeadcount(line) || (act !== null && !NOT_A_HEADCOUNT_BEFORE.test(act[1]!));
};

/** True when the line states a customer count or a result as fact. The caller checks for a source. */
export const hasProofClaim = (line: string): boolean =>
  countsCustomers(line) || (!DISCOUNT_RE.test(line) && !TARGET_RE.test(line) && RESULT_RES.some((re) => re.test(line)));

/** A sum presented as an outcome. A plain price ("$9 a month") is not one. */
const MONEY_CLAIM_RE =
  /\$\d[\d,.]*\s*(?:k|m|b|thousand|million|billion)\b|\b(?:earned|made|raised|saved|saves|saving)\b[^.!?|]{0,30}\$\d|\$\d[\d,.]*[^.!?|]{0,20}\b(?:revenue|mrr|arr|profit|in sales|saved|raised)\b/i;
const RATIO_CLAIM_RE = /\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?x\b/i;

export const hasNumericClaim = (line: string): boolean =>
  (RATIO_CLAIM_RE.test(line) && !DISCOUNT_RE.test(line)) || MONEY_CLAIM_RE.test(line);

/**
 * The filler and vocabulary tables of skills/cmo/references/ai-slop-patterns.md.
 * tests/copy-lint-claims.test.ts fails when that list gains a phrase this one lacks.
 */
const EMPTY_WORDS_RE = new RegExp(
  [
    "here['\u2019]s (?:why|the thing)",
    "let me explain",
    "(?<![\\w'\u2019] )think about it", // not "I'll think about it"
    "the reality is",
    "in other words",
    "it(?:['\u2019]s| is) worth noting",
    "at the end of the day",
    "delv(?:e|es|ed|ing)",
    "tapestry",
    "nuanced",
    "multifaceted",
    "leverag(?:e|es|ed|ing)(?! ratio)",
    "streamlin(?:e|es|ed|ing)",
    "supercharg(?:e|es|ed|ing)",
    "unleash(?:es|ed|ing)?",
    "game[- ]chang(?:er|ers|ing)",
    "cutting[- ]edge",
    // Not "unlock the door" or a phone.
    "unlock(?:s|ed|ing)? (?:\\w+ ){0,2}(?:growth|insights?|potential|value|power|success|revenue|opportunit\\w+)",
    // Not brand/landscape.md or its "Market Landscape" title, a page in landscape, or a real landscape.
    "(?:competitive|digital|marketing|business|industry|content|media|tech|technology|ai|modern|current|changing|evolving|today['\u2019]s) landscape(?![-./\\w])",
  ]
    .map((phrase) => `\\b${phrase}\\b`)
    .join("|"),
  "gi",
);

/** Every empty word on the line, lower case, once each. */
export const emptyWords = (line: string): readonly string[] =>
  Array.from(new Set(Array.from(line.matchAll(EMPTY_WORDS_RE), (m) => m[0].toLowerCase())));
