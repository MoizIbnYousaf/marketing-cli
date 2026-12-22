// mktg growth: finished work may claim only what the owner agreed is proven.
// What a rule can judge is refused. The rest is listed, for a person to judge.

import { stat } from "node:fs/promises";
import { countsCustomers, hasProofClaim } from "../claim-lint";
import { lintText, loadClaimsBlacklist } from "../copy-lint";
import { numbersIn } from "../number-words";
import { canReadCopy, isCodePage, readableText } from "../readable-text";
import { validateCompletionWrites } from "../run-flags";
import { ruledOutWord } from "./moves";
import type { Business, Outcome } from "./types";

const RECORD_RE = /(?:^|\/)marketing\/growth\.(?:json|md)$/i;
const MAX_PROBLEMS = 8;
const MAX_CLAIMS = 12;
const MAX_LINE = 160;

/** Prices and lengths of time sit beside a customer count without being one. */
const NOT_A_COUNT_RE = /[$€£]\s?\d[\d,.]*|\b\d+(?:\.\d+)?[- ](?:days?|weeks?|months?|years?|hours?|minutes?|seconds?)\b/gi;
/** Lines a reader could ask "is that true?" about: numbers, superlatives, promises, quoted people. */
const CLAIM_RE = /\d|\b(?:best|fastest|cheapest|easiest|leading|number one|the only|guarantee\w*|promis\w+|sav(?:e|es|ing)|never|always|in half|half the|twice|doubles?|triples?)\b|["\u201c][^"\u201d]{15,}["\u201d]/i;

/** "Acme Corp uses it": a named customer, which is true or it is not. */
const NAMED_CUSTOMER_RE = /(?:^|[.!?]\s+)(?:[A-Z][\w&.-]*\s+){1,4}(?:uses?|trusts?|chose|switched to|relies on|loves?)\b/;

/** A line of program, not of copy: numbers in it are not claims. */
const CODE_LINE_RE = /[{};=]|^(?:import|export|const|let|return|function|type)\b/;

const isAgreed = (line: string, proof: string): boolean => {
  const proven = new Set(numbersIn(proof));
  const claimed = numbersIn(line.replace(NOT_A_COUNT_RE, " "));
  return claimed.length > 0 && claimed.every((n) => proven.has(n));
};

/** Refuses missing files, copy errors and customer counts outside the proof. Returns the lines that still make a claim. */
export const checkFinished = async (cwd: string, files: readonly string[], proof: string, business: Business | null): Promise<Outcome<readonly string[]>> => {
  const real = await validateCompletionWrites(cwd, files);
  if (!real.ok) return { ok: false, message: real.message.replace("Invalid --writes: ", "") };
  for (const file of files) {
    const info = await stat(`${cwd}/${file}`);
    if (!info.isFile()) return { ok: false, message: `${file} is a folder; list the files in it` };
    if (info.size === 0) return { ok: false, message: `${file} is empty` };
    if (RECORD_RE.test(file)) return { ok: false, message: `${file} is the record of the work, not the work` };
  }
  const banned = await loadClaimsBlacklist(cwd);
  const problems: string[] = [];
  const claims: string[] = [];
  for (const file of files.filter(canReadCopy)) {
    const text = await Bun.file(`${cwd}/${file}`).text();
    for (const issue of lintText(file, text, banned, { strict: true })) {
      if (issue.severity === "error" && issue.rule !== "unsupported-claim") problems.push(`${file}:${issue.line} ${issue.message}`);
    }
    for (const [i, raw] of readableText(file, text).split(/\r?\n/).entries()) {
      const line = raw.trim();
      const word = ruledOutWord(line, business);
      if (word) problems.push(`${file}:${i + 1} says "${word}", which the owner ruled out. Reword it, or ask them`);
      // A link proves a result. It does not prove a number of customers the owner never gave.
      const unproven = countsCustomers(line) || (hasProofClaim(line) && !/https?:\/\//.test(line));
      if (unproven && !isAgreed(line, proof)) {
        problems.push(`${file}:${i + 1} "${line.slice(0, MAX_LINE)}" is not in the agreed proof ("${proof}"). Take it out, or agree the message again with its proof`);
      } else if ((CLAIM_RE.test(line) || NAMED_CUSTOMER_RE.test(line)) && !(isCodePage(file) && CODE_LINE_RE.test(line))) {
        claims.push(line.slice(0, MAX_LINE));
      }
    }
  }
  if (problems.length > 0) return { ok: false, message: problems.slice(0, MAX_PROBLEMS).join("; ") };
  return { ok: true, value: [...new Set(claims)].slice(0, MAX_CLAIMS) };
};
