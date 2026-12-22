// mktg growth: read typed fields out of untrusted JSON, collecting every
// problem at once so the agent fixes the input in one go.

import { rejectControlChars } from "../errors";
import { isDate } from "./dates";

const MAX_TEXT = 600;
/** "<paying members>" is a slot in the template from inputs.ts, not an answer. A link in angle brackets is. */
const UNFILLED_RE = /<(?!https?:)[a-z0-9][^<>]*>/i;
/** A yes is only worth something when a person gave it: not an agent, a skill, or a word that stands for nobody. */
const NOT_A_PERSON_RE = new RegExp(
  [
    String.raw`^(?:the |an? |your |my )?(?:ai |coding )?(?:agent|assistant|claude(?: code)?|codex|gemini|cursor|copilot|chatgpt|gpt[\w. -]*|opencode|ai|bot|me|myself|cmo|reviewer)$`,
    String.raw`^mktg\b|[\w]-(?:agent|reviewer|assistant|bot|analyst)$|^auto\b|\b(?:assumed|implied|simulated)\b`,
    String.raw`^(?:not\b.*|no|none|nobody|n\/?a|pending|unknown|tbd|yes|approved|ok)$`,
  ].join("|"),
  "i",
);

export type Fields = {
  readonly text: (key: string, hint: string) => string;
  readonly optionalText: (key: string) => string | null;
  /** The name of whoever said yes. An agent cannot say yes for the owner. */
  readonly person: (key: string, hint: string) => string;
  readonly number: (key: string, hint: string, limits?: { min?: number }) => number;
  /** null is allowed and means "not known"; leaving the key out is an error. */
  readonly known: (key: string, hint: string) => number | null;
  readonly date: (key: string, fallback?: string) => string;
  readonly list: (key: string, hint: string) => readonly string[];
  readonly optionalList: (key: string) => readonly string[];
  readonly choice: <T extends string>(key: string, options: readonly T[]) => T;
  readonly object: (key: string, hint: string) => Fields;
  readonly has: (key: string) => boolean;
  /** Read this last: a key nobody asked for by then is reported, so a typo is never dropped in silence. */
  readonly problems: readonly string[];
};

type Level = { readonly prefix: string; readonly keys: readonly string[]; readonly asked: Set<string> };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const unknownKeys = (levels: readonly Level[]): readonly string[] =>
  levels.flatMap(({ prefix, keys, asked }) =>
    keys.filter((key) => !asked.has(key)).map((key) => `${prefix}${key} is not a field here; use: ${[...asked].join(", ")}`));

export const readFields = (raw: unknown, prefix = "", found: string[] = [], levels: Level[] = []): Fields => {
  const source = isRecord(raw) ? raw : {};
  if (!isRecord(raw) && prefix === "") found.push("the input must be a JSON object");
  const asked = new Set<string>();
  levels.push({ prefix, keys: Object.keys(source), asked });
  const at = (key: string): string => `${prefix}${key}`;
  const take = (key: string): unknown => {
    asked.add(key);
    return source[key];
  };

  const cleanText = (key: string, value: unknown): string | null => {
    if (typeof value !== "string" || value.trim().length === 0) return null;
    const text = value.trim().replace(/\s+/g, " ");
    if (text.length > MAX_TEXT) {
      found.push(`${at(key)} is ${text.length} characters; keep it under ${MAX_TEXT}`);
      return text;
    }
    const slot = UNFILLED_RE.exec(text);
    if (slot) found.push(`${at(key)} still says ${slot[0]}, which is the example; write the real answer`);
    const check = rejectControlChars(text, at(key));
    if (!check.ok) found.push(check.message);
    return text;
  };

  const isKnown = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

  const text: Fields["text"] = (key, hint) => {
    const value = cleanText(key, take(key));
    if (value === null) found.push(`${at(key)} is missing: ${hint}`);
    return value ?? "";
  };

  const list: Fields["list"] = (key, hint) => {
    const value = take(key);
    if (!Array.isArray(value) || value.length === 0) {
      found.push(`${at(key)} must be a list of text: ${hint}`);
      return [];
    }
    const items = value.map((item) => cleanText(key, item));
    if (items.includes(null)) found.push(`${at(key)} must be a list of text: ${hint}`);
    return items.filter((item) => item !== null);
  };

  return {
    text,
    optionalText: (key) => {
      const raw = take(key);
      if (raw === undefined || raw === null) return null;
      const value = cleanText(key, raw);
      if (value === null) found.push(`${at(key)} must be text`);
      return value;
    },
    person: (key, hint) => {
      const value = text(key, hint);
      if (NOT_A_PERSON_RE.test(value)) found.push(`${at(key)} must be the name of the person who said yes, not the agent. Show them and wait`);
      return value;
    },
    number: (key, hint, limits = {}) => {
      const value = take(key);
      if (typeof value !== "number" || !Number.isFinite(value)) {
        found.push(`${at(key)} must be a number: ${hint}`);
        return 0;
      }
      if (limits.min !== undefined && value < limits.min) found.push(`${at(key)} must be ${limits.min} or more`);
      return value;
    },
    known: (key, hint) => {
      const value = take(key);
      if (value === null) return null;
      if (!isKnown(value)) {
        found.push(`${at(key)} must be a number, or null when nobody knows: ${hint}`);
        return null;
      }
      return value;
    },
    date: (key, fallback) => {
      const value = take(key);
      if (value === undefined && fallback !== undefined) return fallback;
      if (!isDate(value)) {
        found.push(`${at(key)} must be a real date written YYYY-MM-DD`);
        return fallback ?? "1970-01-01";
      }
      return value;
    },
    list,
    optionalList: (key) => {
      const value = take(key);
      return value === undefined || value === null || (Array.isArray(value) && value.length === 0) ? [] : list(key, "leave it out when there are none");
    },
    choice: (key, options) => {
      const value = take(key);
      const match = options.find((option) => option === value);
      if (match === undefined) found.push(`${at(key)} must be one of: ${options.join(", ")}`);
      return match ?? options[0]!;
    },
    object: (key, hint) => {
      const value = take(key);
      if (!isRecord(value)) found.push(`${at(key)} is missing: ${hint}`);
      return readFields(isRecord(value) ? value : {}, `${at(key)}.`, found, levels);
    },
    has: (key) => {
      const value = take(key);
      return value !== undefined && value !== null;
    },
    get problems() {
      return [...found, ...unknownKeys(levels)];
    },
  };
};
