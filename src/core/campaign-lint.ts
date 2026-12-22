// Local campaign review. Validate what the caller supplies, without treating a
// calendar file as evidence of an external write.
import { readFile, stat } from "node:fs/promises";
import { type CommandResult, type CommandSchema, type GlobalFlags, err, ok } from "../types";
import { invalidArgs, ioError, parseJsonInput, rejectControlChars, validatePathInput } from "./errors";
import { lintText, loadClaimsBlacklist } from "./copy-lint";

export const campaignSchema: CommandSchema = {
  name: "campaign",
  description:
    "Check a local JSON calendar for duplicate copy, channel counts, account mismatches, dates, thread lengths and missing assets",
  flags: [
    { name: "--strict", type: "boolean", required: false, description: "Fail on any issue. Omit to see the full report." },
  ],
  positional: {
    name: "file",
    required: false,
    description: "Project-relative JSON file or use --input. See docs/campaign-review.md.",
  },
  output: {
    ok: "boolean",
    scope: "string",
    total: "number",
    messages: "number",
    channels: "object",
    statuses: "object",
    timezone: "string",
    scheduled: "object",
    assets: "number",
    errorCount: "number",
    warningCount: "number",
    issues: "Array<{row, rule, severity, message}>",
  },
  examples: [
    { args: "mktg lint campaign marketing/calendar.json --json", description: "Audit a calendar without network access" },
  ],
};

type Dict = Record<string, unknown>;
type Issue = { row: number | null; rule: string; severity: "error" | "warn"; message: string };
const isRecord = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && !!v.trim() && rejectControlChars(v).ok;
const validDay = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const instant =
  /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const channelLimit = new Map([
  ["x", 280],
  ["linkedin", 3000],
  ["threads", 500],
  ["bluesky", 300],
  ["mastodon", 500],
]);
const states = new Set(["scheduled", "planned", "draft", "publishing", "published", "error"]);
const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const profile = (s: string) => s.trim().replace(/\/+$/, "");
const add = (bucket: Map<string, number>, key: string) => bucket.set(key, (bucket.get(key) ?? 0) + 1);
const overlap = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const token of a) if (b.has(token)) n++;
  return n / (a.size + b.size - n);
};

// Standard-post estimate. Do not claim to reproduce provider validation, which
// can vary with account tier, Unicode segmentation and instance settings.
const textSize = (text: string, channel: string) => {
  if (channel !== "x") return Array.from(text).length;
  let n = 0;
  for (const ch of text.normalize("NFC").replace(/https?:\/\/\S+/gi, "x".repeat(23))) {
    const cp = ch.codePointAt(0)!;
    n +=
      cp <= 0x10ff || (cp >= 0x2000 && cp <= 0x200d) || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037)
        ? 1
        : 2;
  }
  return n;
};

async function readCampaign(paths: readonly string[], flags: GlobalFlags): Promise<CommandResult<Dict>> {
  if (paths.length + Number(flags.jsonInput !== undefined) !== 1) return invalidArgs("Supply one JSON file or --input.");
  let raw = flags.jsonInput;
  if (raw === undefined) {
    const file = validatePathInput(flags.cwd, paths[0]!);
    if (!file.ok) return invalidArgs(file.message);
    try {
      const info = await stat(file.path);
      if (!info.isFile() || info.size > 65536) return invalidArgs("Use a regular campaign file up to 64 KiB.");
      raw = await readFile(file.path, "utf8");
    } catch {
      return ioError(paths[0]!, "Cannot read the campaign file.");
    }
  }
  const parsed = parseJsonInput<unknown>(raw);
  if (!parsed.ok) return invalidArgs(parsed.message);
  const data = Array.isArray(parsed.data) ? { posts: parsed.data } : parsed.data;
  if (!isRecord(data) || !Array.isArray(data.posts) || !data.posts.length)
    return invalidArgs("Expected a nonempty posts array.");
  return ok(data);
}

export async function checkCampaign(paths: readonly string[], flags: GlobalFlags, strict: boolean): Promise<CommandResult> {
  const input = await readCampaign(paths, flags);
  if (!input.ok) return input;
  const data = input.data,
    rows = data.posts as unknown[];
  const timezone = data.timezone ?? "UTC";
  if (!str(timezone)) return invalidArgs("Provide an IANA timezone such as America/Toronto.");
  let clock: Intl.DateTimeFormat;
  try {
    clock = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    return invalidArgs("Unknown timezone. Use an IANA timezone such as America/Toronto.");
  }
  const expected = data.expected ?? {};
  if (!isRecord(expected)) return invalidArgs("expected must be an object.");
  const issues: Issue[] = [];
  const ids = new Map<string, number>(),
    slots = new Map<string, number>();
  const channels = new Map<string, number>(),
    statuses = new Map<string, number>();
  const dates: string[] = [],
    assets = new Set<string>();
  const prior: { row: number; text: string; words: Set<string>; channel: string; hook: string }[] = [];
  const claims = await loadClaimsBlacklist(flags.cwd);
  let messages = 0;
  const report = (row: number | null, rule: string, message: string, severity: Issue["severity"] = "error") =>
    issues.push({ row, rule, severity, message });

  for (const [i, post] of rows.entries()) {
    const row = i + 1;
    if (!isRecord(post)) {
      report(row, "record", "Use a post object.");
      continue;
    }
    if (post.id !== undefined) {
      if (!str(post.id) && !Number.isSafeInteger(post.id)) report(row, "id", "Use a string or integer ID.");
      else {
        const id = String(post.id);
        if (ids.has(id)) report(row, "duplicate-id", "Also present in row " + ids.get(id));
        ids.set(id, row);
      }
    }
    const channel = str(post.channel) ? post.channel.trim().toLowerCase() : "";
    const status = str(post.status) ? post.status.trim().toLowerCase() : "";
    if (!channelLimit.has(channel)) report(row, "channel", "Use x, linkedin, mastodon, bluesky or threads.");
    else add(channels, channel);
    if (!states.has(status)) report(row, "status", "Set draft, planned, scheduled, publishing, published or error.");
    else add(statuses, status);
    const account = str(post.account) ? profile(post.account) : "";
    if (!account) report(row, "account", "Specify the connected account or profile URL.");
    if (post.targetAccount !== undefined && (!str(post.targetAccount) || account !== profile(post.targetAccount))) {
      report(
        row,
        "account-mismatch",
        "Connected and intended accounts differ. Verify the profile before scheduling.",
        status === "draft" ? "warn" : "error",
      );
    }
    if (post.scheduledAt != null) {
      const time = str(post.scheduledAt) ? post.scheduledAt : "";
      if (status === "draft")
        report(row, "draft-date", "A plain draft must have no scheduledAt. Use planned for an inert calendar date.");
      if (!instant.test(time) || !validDay(time.slice(0, 10)) || !Number.isFinite(Date.parse(time))) {
        report(row, "date", "Use a real ISO 8601 date and time with timezone.");
      } else if (status === "scheduled") {
        const parts = Object.fromEntries(clock.formatToParts(Date.parse(time)).map((x) => [x.type, x.value]));
        dates.push([parts.year, parts.month, parts.day].join("-"));
        const key = JSON.stringify([channel, account, Date.parse(time)]);
        if (slots.has(key)) report(row, "duplicate-slot", "Same account and instant as row " + slots.get(key));
        slots.set(key, row);
      }
    } else if (status === "scheduled" || status === "planned")
      report(row, "missing-date", "A scheduled or planned entry needs scheduledAt.");
    const parts = typeof post.copy === "string" ? [post.copy] : post.copy;
    if (!Array.isArray(parts) || !parts.length || !parts.every(str)) {
      report(row, "copy", "Provide nonempty copy or an array of thread parts.");
      continue;
    }
    messages += parts.length;
    for (const [part, body] of parts.entries()) {
      const limit = channelLimit.get(channel);
      if (limit && textSize(body, channel) > limit)
        report(
          row,
          "length",
          "Part " + (part + 1) + " exceeds the estimated standard limit of " + limit + ". Review in the composer.",
          "warn",
        );
      for (const finding of lintText("post", body, claims)) {
        report(
          row,
          finding.rule,
          "Part " + (part + 1) + ", line " + finding.line + ". " + finding.message,
          finding.severity,
        );
      }
    }
    const text = norm(parts.join(" ")) || parts.join(" ").trim();
    const hook = norm(parts[0]!.split("\n")[0]!);
    const words = new Set(text.split(" "));
    const same = prior.find((p) => p.channel === channel && p.text === text);
    if (same) report(row, "duplicate-copy", "Repeats copy from row " + same.row + " on this channel.");
    else {
      const match = prior.find(
        (p) =>
          p.channel === channel &&
          ((hook.length >= 24 && p.hook === hook) ||
            (words.size >= 8 && p.words.size >= 8 && overlap(words, p.words) >= 0.78)),
      );
      if (match) report(row, "similar-copy", "Compare the opening or wording with row " + match.row + ".", "warn");
    }
    prior.push({ row, channel, text, words, hook });
    if (post.media == null || post.media === "") continue;
    const files = Array.isArray(post.media) ? post.media : [post.media];
    for (const name of files) {
      if (!str(name)) {
        report(row, "media", "Use a project-relative file path.");
        continue;
      }
      const check = validatePathInput(flags.cwd, name);
      if (!check.ok) {
        report(row, "media-path", check.message);
        continue;
      }
      const info = await stat(check.path).catch(() => null);
      if (!info?.isFile() || !info.size) report(row, "missing-media", "Attachment is missing, empty or not a regular file.");
      else assets.add(check.path);
    }
  }
  dates.sort();
  const scheduled = { firstDate: dates[0] ?? null, lastDate: dates.at(-1) ?? null, activeDays: new Set(dates).size };
  for (const [field, value] of Object.entries(expected)) {
    if (field === "channels" || field === "statuses") {
      if (!isRecord(value)) return invalidArgs("Expected counts must be an object.");
      const counts = field === "channels" ? channels : statuses;
      for (const [key, n] of Object.entries(value)) {
        if (!(field === "channels" ? channelLimit : states).has(key) || !Number.isSafeInteger(n) || Number(n) < 0)
          return invalidArgs("Use known lowercase keys and non-negative integer counts.");
        if ((counts.get(key) ?? 0) !== n)
          report(null, "count-mismatch", key + " expected " + n + ", found " + (counts.get(key) ?? 0) + ".");
      }
    } else if (field === "total" || field === "activeDays" || field === "messages") {
      if (!Number.isSafeInteger(value) || Number(value) < 0) return invalidArgs("Expected a non-negative count.");
      const actual = field === "total" ? rows.length : field === "messages" ? messages : scheduled.activeDays;
      if (value !== actual) report(null, "count-mismatch", field + " expected " + value + ", found " + actual + ".");
    } else if (field === "firstDate" || field === "lastDate") {
      if (!str(value) || !validDay(value)) return invalidArgs("Use YYYY-MM-DD for expected schedule dates.");
      if (value !== scheduled[field])
        report(null, "date-mismatch", field + " expected " + value + ", found " + scheduled[field] + ".");
    } else return invalidArgs("Unexpected campaign expectation. See mktg lint campaign --help.");
  }
  const errorCount = issues.filter((it) => it.severity === "error").length;
  if (strict && issues.length)
    return err(
      "CAMPAIGN_REVIEW_FAILED",
      issues.length + " campaign issue(s). Omit --strict for the full local report.",
      issues.slice(0, 5).map((it) => (it.row ? "Row " + it.row : "Campaign") + " [" + it.rule + "] " + it.message),
      4,
    );
  return ok({
    ok: errorCount === 0,
    scope: "local-manifest",
    total: rows.length,
    messages,
    channels: Object.fromEntries(channels),
    statuses: Object.fromEntries(statuses),
    timezone,
    scheduled,
    assets: assets.size,
    errorCount,
    warningCount: issues.length - errorCount,
    issues,
  });
}
