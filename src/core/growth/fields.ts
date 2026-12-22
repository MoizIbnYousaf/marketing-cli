// mktg growth: read typed fields out of untrusted JSON, collecting every
// problem at once so the agent fixes the input in one go.

import { rejectControlChars } from "../errors";
import { isDate } from "./dates";

const MAX_TEXT = 600;
/** "<paying cafes>" is a slot in the template from inputs.ts, not an answer. A link in angle brackets is. */
const UNFILLED_RE = /<(?!https?:)[a-z0-9][^<>]*>/i;

export type Fields = {
  readonly text: (key: string, hint: string) => string;
  readonly optionalText: (key: string) => string | null;
  readonly number: (key: string, hint: string, limits?: { min?: number }) => number;
  /** null is allowed and means "not known"; leaving the key out is an error. */
  readonly known: (key: string, hint: string) => number | null;
  readonly date: (key: string, fallback?: string) => string;
  readonly list: (key: string, hint: string) => readonly string[];
  readonly choice: <T extends string>(key: string, options: readonly T[]) => T;
  readonly object: (key: string, hint: string) => Fields;
  readonly has: (key: string) => boolean;
  readonly problems: readonly string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readFields = (raw: unknown, prefix = "", problems: string[] = []): Fields => {
  const source = isRecord(raw) ? raw : {};
  if (!isRecord(raw) && prefix === "") problems.push("the input must be a JSON object");
  const at = (key: string): string => `${prefix}${key}`;

  const cleanText = (key: string, value: unknown): string | null => {
    if (typeof value !== "string" || value.trim().length === 0) return null;
    const text = value.trim().replace(/\s+/g, " ");
    if (text.length > MAX_TEXT) {
      problems.push(`${at(key)} is ${text.length} characters; keep it under ${MAX_TEXT}`);
      return text;
    }
    const slot = UNFILLED_RE.exec(text);
    if (slot) problems.push(`${at(key)} still says ${slot[0]}, which is the example; write the real answer`);
    const check = rejectControlChars(text, at(key));
    if (!check.ok) problems.push(check.message);
    return text;
  };

  const isKnown = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

  return {
    text: (key, hint) => {
      const value = cleanText(key, source[key]);
      if (value === null) problems.push(`${at(key)} is missing: ${hint}`);
      return value ?? "";
    },
    optionalText: (key) => {
      if (source[key] === undefined || source[key] === null) return null;
      const value = cleanText(key, source[key]);
      if (value === null) problems.push(`${at(key)} must be text`);
      return value;
    },
    number: (key, hint, limits = {}) => {
      const value = source[key];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        problems.push(`${at(key)} must be a number: ${hint}`);
        return 0;
      }
      if (limits.min !== undefined && value < limits.min) problems.push(`${at(key)} must be ${limits.min} or more`);
      return value;
    },
    known: (key, hint) => {
      const value = source[key];
      if (value === null) return null;
      if (!isKnown(value)) {
        problems.push(`${at(key)} must be a number, or null when nobody knows: ${hint}`);
        return null;
      }
      return value;
    },
    date: (key, fallback) => {
      const value = source[key];
      if (value === undefined && fallback !== undefined) return fallback;
      if (!isDate(value)) {
        problems.push(`${at(key)} must be a real date written YYYY-MM-DD`);
        return fallback ?? "1970-01-01";
      }
      return value;
    },
    list: (key, hint) => {
      const value = source[key];
      if (!Array.isArray(value) || value.length === 0 || !value.every((v) => typeof v === "string" && v.trim().length > 0)) {
        problems.push(`${at(key)} must be a list of text: ${hint}`);
        return [];
      }
      return value.map((v: string) => v.trim());
    },
    choice: (key, options) => {
      const value = source[key];
      const match = options.find((option) => option === value);
      if (match === undefined) problems.push(`${at(key)} must be one of: ${options.join(", ")}`);
      return match ?? options[0]!;
    },
    object: (key, hint) => {
      const value = source[key];
      if (!isRecord(value)) problems.push(`${at(key)} is missing: ${hint}`);
      return readFields(isRecord(value) ? value : {}, `${at(key)}.`, problems);
    },
    has: (key) => source[key] !== undefined && source[key] !== null,
    problems,
  };
};
