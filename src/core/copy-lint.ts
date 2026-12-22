import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { emptyWords, hasNumericClaim, hasProofClaim } from "./claim-lint";
import { readableText } from "./readable-text";

export type LintIssue = {
  readonly file: string;
  readonly line: number;
  readonly rule:
    | "em-dash"
    | "unresolved-markers"
    | "claims-blacklist"
    | "unsupported-claim"
    | "unattributed-numeric-claims"
    | "empty-words"
    | "draft-prefix-integrity"
    | "near-duplicate-sentences"
    | "meta-commentary-leak";
  readonly severity: "error" | "warn";
  readonly message: string;
  readonly snippet: string;
};

const UNRESOLVED_RE = /\[(?:TO FILL OUT|NEED[^\]]*)\]|\{\{[^}]+\}\}|\bTBD\b|\bTODO\b(?! (?:lists?|apps?)\b)|\blorem ipsum\b/gi;
const ATTRIBUTION_RE = /\[(?:Documented|Observed|Inferred|Calculated|Modeled|Reported|E-\d+|TO FILL OUT)\]|https?:\/\/|\S+\.(?:md|json|csv|pdf)\b|\bE-\d{3,}\b/i;
const META_COMMENTARY_RE = /\b(?:as requested in the prompt|i could not find|based on the brand guidelines provided|as an ai(?: language model)?|here is (?:your|the) revised draft|per your prompt instructions)\b/i;

const tokenize = (s: string): Set<string> =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );

const jaccard = (a: Set<string>, b: Set<string>): number => {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
};

export async function loadClaimsBlacklist(cwd: string): Promise<string[]> {
  const path = join(cwd, "brand", "landscape.md");
  if (!(await Bun.file(path).exists())) return [];
  const content = await readFile(path, "utf8");
  const match = content.match(/## Claims Blacklist\n([\s\S]*?)(?=\n## |\n*$)/);
  if (!match) return [];
  const lines = match[1]!.split("\n").filter((l) => l.trim().startsWith("|"));
  if (lines.length < 3) return [];
  const claims: string[] = [];
  for (const row of lines.slice(2)) {
    const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
    if (cells.length < 1) continue;
    const claim = cells[0]!;
    if (!claim || claim.startsWith("<!--") || claim.toLowerCase() === "wrong claim") continue;
    claims.push(claim);
  }
  return claims;
}

export function lintText(
  file: string,
  text: string,
  claims: readonly string[],
  opts: { strict?: boolean; status?: string | undefined } = {},
): LintIssue[] {
  const issues: LintIssue[] = [];
  const lines = readableText(file, text).split(/\r?\n/);
  const docStatus =
    opts.status ??
    text.match(/^status:\s*["']?([a-z-]+)["']?/im)?.[1]?.toLowerCase() ??
    "";

  const hasDraftPrefix = /^\s*#\s*\[Draft\]/im.test(text);
  const hasToFill = /\[TO FILL OUT\]/i.test(text);
  if (docStatus === "final" && (hasDraftPrefix || hasToFill)) {
    issues.push({
      file,
      line: 1,
      rule: "draft-prefix-integrity",
      severity: opts.strict ? "error" : "warn",
      message: "Document marked status: final still contains [Draft] prefix or [TO FILL OUT] markers",
      snippet: hasDraftPrefix ? "[Draft]" : "[TO FILL OUT]",
    });
  }

  const seenSentences: Array<{ line: number; text: string; tokens: Set<string> }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const lineNo = i + 1;
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (line.includes("\u2014")) {
      issues.push({
        file,
        line: lineNo,
        rule: "em-dash",
        severity: "error",
        message: "Literal em dash (U+2014) found",
        snippet: trimmed.slice(0, 120),
      });
    }

    UNRESOLVED_RE.lastIndex = 0;
    const markers = line.match(UNRESOLVED_RE);
    if (markers && markers.length > 0) {
      issues.push({
        file,
        line: lineNo,
        rule: "unresolved-markers",
        severity: opts.strict ? "error" : "warn",
        message: `Unresolved marker(s): ${Array.from(new Set(markers)).join(", ")}`,
        snippet: trimmed.slice(0, 120),
      });
    }

    const lower = line.toLowerCase();
    for (const claim of claims) {
      if (lower.includes(claim.toLowerCase())) {
        issues.push({
          file,
          line: lineNo,
          rule: "claims-blacklist",
          severity: "error",
          message: `Matches Claims Blacklist entry: "${claim}"`,
          snippet: trimmed.slice(0, 120),
        });
      }
    }

    // Headings count here: a headline is where "Trusted by 5,000 cafes" goes.
    const sourced = ATTRIBUTION_RE.test(line);
    if (!sourced && !trimmed.startsWith("```") && hasProofClaim(line)) {
      issues.push({
        file,
        line: lineNo,
        rule: "unsupported-claim",
        severity: "error",
        message:
          "Customer count or result with no source. Add the source on this line (URL, file, E-### or an epistemic tag) or remove the claim",
        snippet: trimmed.slice(0, 120),
      });
    } else if (!sourced && !trimmed.startsWith("#") && !trimmed.startsWith("```") && hasNumericClaim(line)) {
      issues.push({
        file,
        line: lineNo,
        rule: "unattributed-numeric-claims",
        severity: "warn",
        message: "Numeric claim lacks inline attribution (citation, path, URL, E-###, or epistemic tag)",
        snippet: trimmed.slice(0, 120),
      });
    }

    const empty = emptyWords(line);
    if (empty.length > 0) {
      issues.push({
        file,
        line: lineNo,
        rule: "empty-words",
        severity: "warn",
        message: `Says nothing, cut or replace: ${empty.join(", ")}`,
        snippet: trimmed.slice(0, 120),
      });
    }

    if (META_COMMENTARY_RE.test(line)) {
      issues.push({
        file,
        line: lineNo,
        rule: "meta-commentary-leak",
        severity: "warn",
        message: "Reader-facing copy may leak prompt or tool meta-commentary",
        snippet: trimmed.slice(0, 120),
      });
    }

    // Near-duplicate sentence check (skip markdown table separators & headings)
    if (!trimmed.startsWith("|") && !trimmed.startsWith("#") && !trimmed.startsWith("```")) {
      const parts = trimmed.split(/(?<=[.!?])\s+/);
      for (const part of parts) {
        const clean = part.trim();
        if (clean.length < 30) continue;
        const toks = tokenize(clean);
        if (toks.size < 5) continue;
        const dup = seenSentences.find((prev) => jaccard(prev.tokens, toks) >= 0.8);
        if (dup) {
          issues.push({
            file,
            line: lineNo,
            rule: "near-duplicate-sentences",
            severity: "warn",
            message: `Near-duplicate sentence repeats line ${dup.line}`,
            snippet: clean.slice(0, 120),
          });
        } else {
          seenSentences.push({ line: lineNo, text: clean, tokens: toks });
        }
      }
    }
  }

  return issues;
}
