// mktg brand — Brand memory management
import { err, ok, BRAND_FILES, BRAND_APPEND_FILES, type CommandHandler, type CommandSchema, type BrandBundle, type GlobalFlags, type CommandResult } from "../types";
import { isKeyOf } from "../core/routing";
import { invalidArgs, ioError, notFound, parseJsonInput, rejectControlChars, sandboxPath, validateResourceId } from "../core/errors";
import { getBrandStatus, exportBrand, importBrand, diffBrand, appendLearning, isTemplateContent, type LearningEntry } from "../core/brand";
import { resolveManifest } from "../core/skills";
import { createHash, randomBytes } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";

const SUBCOMMANDS = {
  "export": "Export brand memory as portable JSON bundle",
  "import": "Import brand memory from a JSON bundle",
  "update": "Write brand files from raw JSON payload via --input",
  "freshness": "Check brand file freshness against skill review intervals",
  "diff": "Show brand file changes since the last brand diff, then record the current state as the new baseline (--dry-run compares without recording). The baseline is per project: any caller's diff resets it for everyone",
  "append-learning": "Append a structured learning entry to brand/learnings.md",
  "claims": "Extract Claims Blacklist from landscape.md as structured JSON",
  "evidence": "Audit epistemic evidence tags ([Documented], [Observed], [Inferred]) across brand/ files",
  "kit": "Parse creative-kit.md into structured brand tokens (colors, typography, visual)",
  "delete": "Delete a brand file and warn about dependent skills",
  "reset": "Wipe .mktg/ execution state (plan, publish, compete snapshots)",
  "refs": "Manage canonical brand references (list | scan | add | update | rename | retire | verify)",
  "research": "Scaffold and validate 4-table research evidence packs (init | check | blind-review-packet)",
} as const;

export const schema: CommandSchema = {
  name: "brand",
  description: "Brand memory management: export, import, refs, research, and freshness",
  flags: [
    { name: "--file", type: "string", required: false, description: "Path to brand bundle JSON file (for import)" },
  ],
  positional: { name: "subcommand", description: "Subcommand to run", required: true },
  subcommands: Object.entries(SUBCOMMANDS).map(([name, description]) => ({
    name,
    description,
    flags: name === "import"
      ? [
          { name: "--file", type: "string" as const, required: true, description: "Path to brand bundle JSON" },
          { name: "--confirm", type: "boolean" as const, required: true, description: "Confirm overwrite of brand/ files" },
        ]
      : name === "delete"
        ? [{ name: "--confirm", type: "boolean" as const, required: true, description: "Confirm deletion (omit with --dry-run to preview)" }]
        : name === "reset"
          ? [
              { name: "--confirm", type: "boolean" as const, required: true, description: "Confirm wiping .mktg/ execution state" },
              { name: "--include-learnings", type: "boolean" as const, required: false, description: "Also clear learnings.md entries" },
            ]
          : [],
    output: name === "diff"
      ? {
          baselineTimestamp: "string | null — when the baseline being compared against was recorded (the previous brand diff); null on the first run, when every existing file is reported as 'added'",
          changes: "Array<{file, status}> — status: 'added' | 'modified' | 'deleted' | 'unchanged' per brand file, compared with the baseline",
          hasChanges: "boolean — true when any file is not 'unchanged'",
          baselineSaved: "boolean — true when this run wrote the current hashes to .mktg/brand-hashes.json as the next baseline; false with --dry-run, or when there is no brand file and no baseline",
          baselineWarning: "string | null — set when .mktg/brand-hashes.json exists but is not valid JSON or not the {version: 1, timestamp, hashes} shape: it was ignored (baselineTimestamp null, every file 'added') and replaced unless --dry-run. A baseline path that is a symlink or not a regular file is never read or written: the command exits 1 with IO_ERROR",
        }
      : name === "evidence"
        ? {
            source: "string",
            summary: "object",
            files: "Array<{file, exists, documented, observed, inferred, total, emDashes, unattributedTags}>",
            strictPassed: "boolean",
          }
        : name === "refs"
          ? {
              refs: "Array<BrandRefEntry>",
              verified: "boolean",
            }
          : name === "research"
            ? {
                slug: "string",
                ok: "boolean",
              }
            : {},
    examples: [{ args: `mktg brand ${name} --json`, description }],
  })),
  output: {},
  examples: [
    { args: "mktg brand export --json", description: "Export brand memory" },
    { args: "mktg brand import --file bundle.json --json", description: "Import brand memory" },
    { args: "mktg brand freshness --json", description: "Check file freshness" },
    { args: "mktg brand append-learning --input '{...}' --json", description: "Append a learning entry" },
    { args: "mktg brand claims --json", description: "Extract Claims Blacklist from landscape.md" },
    { args: "mktg brand kit --json", description: "Parse creative-kit.md into structured tokens" },
    { args: "mktg brand kit get colors --json", description: "Get just the color palette" },
    { args: "mktg brand delete voice-profile.md --confirm --json", description: "Delete a brand file (warns about dependent skills)" },
    { args: "mktg brand delete voice-profile.md --dry-run --json", description: "Preview brand file deletion without deleting" },
    { args: "mktg brand reset --confirm --json", description: "Wipe .mktg/ execution state" },
    { args: "mktg brand reset --confirm --include-learnings --json", description: "Wipe .mktg/ and clear learnings.md entries" },
    { args: "mktg brand refs list --json", description: "List canonical brand references" },
    { args: "mktg brand refs scan --json", description: "Discover local candidate reference files (read-only)" },
    { args: "mktg brand evidence --strict --json", description: "Strict epistemic audit across brand/ files" },
    { args: "mktg brand research init q1-pricing --question 'Why did churn rise?' --json", description: "Scaffold 4-table research evidence pack" },
  ],
  vocabulary: ["brand export", "brand import", "brand freshness", "brand diff", "brand memory", "brand append-learning", "learning", "brand claims", "claims blacklist", "brand kit", "brand tokens", "colors", "typography", "visual style", "brand delete", "brand reset", "delete brand file", "reset execution state", "clear mktg state", "brand refs", "references", "research", "evidence pack", "blind review", "epistemic"],
};

const handleExport = async (_args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const bundle = await exportBrand(flags.cwd);
  return ok(bundle);
};

const handleDiff = async (_args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const result = await diffBrand(flags.cwd, { save: !flags.dryRun });
  if ("ok" in result) return ioError(result.path, result.reason);
  return ok(result);
};

const handleImport = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  // Extract --file and --confirm flags
  let filePath: string | undefined;
  let confirm = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--confirm") { confirm = true; continue; }
    if (args[i] === "--file" && args[i + 1]) { filePath = args[i + 1]; i++; continue; }
    if (args[i]?.startsWith("--file=")) { filePath = args[i]!.slice(7); continue; }
  }

  if (!filePath) {
    return invalidArgs("Missing --file argument", [
      "Usage: mktg brand import --file <path> --confirm --json",
      "Example: mktg brand import --file brand-bundle.json --confirm",
    ]);
  }

  // Destructive: require --confirm or --dry-run
  if (!confirm && !flags.dryRun) {
    return invalidArgs("brand import overwrites existing brand files — pass --confirm to proceed, or --dry-run to preview", [
      "mktg brand import --file bundle.json --confirm",
      "mktg brand import --file bundle.json --dry-run",
    ]);
  }

  // Read file
  const resolvedPath = filePath.startsWith("/") ? filePath : join(flags.cwd, filePath);
  const file = Bun.file(resolvedPath);
  if (!(await file.exists())) {
    return notFound(`Bundle file: ${filePath}`, [
      "Verify the file path is correct",
      "Export first: mktg brand export --json > bundle.json",
    ]);
  }

  const raw = await file.text();
  const parsed = parseJsonInput<BrandBundle>(raw);
  if (!parsed.ok) {
    return invalidArgs(`Invalid bundle: ${parsed.message}`, [
      "Bundle must be valid JSON from 'mktg brand export --json'",
    ]);
  }

  const bundle = parsed.data;
  if (bundle.version !== 1) {
    return invalidArgs(`Unsupported bundle version: ${bundle.version}`, [
      "Expected version 1",
    ]);
  }

  const result = await importBrand(flags.cwd, bundle, flags.dryRun);
  return ok({
    ...result,
    source: filePath,
    dryRun: flags.dryRun,
  });
};

const handleFreshness = async (_args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const cwd = flags.cwd;
  const manifest = await resolveManifest(cwd);

  // Compute per-file review intervals from manifest writers
  const reviewIntervals = new Map<string, { interval: number; writers: string[] }>();
  for (const file of BRAND_FILES) {
    const writers = Object.entries(manifest.skills)
      .filter(([_, entry]) => entry.writes.includes(file))
      .map(([name, entry]) => ({ skill: name, reviewIntervalDays: entry.review_interval_days }));
    const interval = writers.length > 0
      ? Math.min(...writers.map(w => w.reviewIntervalDays))
      : 30;
    reviewIntervals.set(file, { interval, writers: writers.map(w => w.skill) });
  }

  // Get statuses with the most restrictive review interval per file
  // getBrandStatus now handles template detection in core
  const brandStatuses = await getBrandStatus(cwd);

  // Re-assess freshness using per-file review intervals from manifest
  const files = brandStatuses.map((status) => {
    const { interval, writers } = reviewIntervals.get(status.file) ?? { interval: 30, writers: [] };

    // Override freshness with manifest-aware interval (core uses default 30 days)
    let freshness = status.freshness;
    if (status.exists && freshness === "current" && status.ageDays !== null && status.ageDays > interval) {
      freshness = "stale";
    }

    return {
      file: status.file,
      exists: status.exists,
      ageDays: status.ageDays,
      reviewIntervalDays: interval,
      freshness,
      writers,
      remediation: freshness !== "current" && writers.length > 0
        ? `Run /${writers[0]!}` : null,
    };
  });

  return ok({
    files,
    summary: {
      total: files.length,
      current: files.filter(f => f.freshness === "current").length,
      stale: files.filter(f => f.freshness === "stale").length,
      template: files.filter(f => f.freshness === "template").length,
      missing: files.filter(f => f.freshness === "missing").length,
    },
    nextAction: files.find(f => f.freshness !== "current")?.remediation ?? null,
  });
};

// brand update --input '{"voice-profile.md": "# Voice...", "audience.md": "# Audience..."}'
// Accepts a JSON object mapping brand file names to content strings.
// Only writes valid brand file names — rejects unknown files.
const handleUpdate = async (_args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const raw = flags.jsonInput;
  if (!raw) {
    return invalidArgs("Missing --input flag with JSON payload", [
      'Usage: mktg brand update --input \'{"voice-profile.md": "# Voice Profile\\n..."}\'',
      "Payload is a JSON object mapping brand file names to content strings",
    ]);
  }

  const parsed = parseJsonInput<Record<string, string>>(raw);
  if (!parsed.ok) {
    return invalidArgs(`Invalid JSON payload: ${parsed.message}`, [
      "Payload must be a JSON object: {\"filename.md\": \"content\"}",
    ]);
  }

  const payload = parsed.data;
  const brandFileSet = new Set(BRAND_FILES as readonly string[]);
  const written: string[] = [];
  const rejected: string[] = [];

  const brandDir = join(flags.cwd, "brand");
  if (!flags.dryRun) {
    await mkdir(brandDir, { recursive: true });
  }

  for (const [fileName, content] of Object.entries(payload)) {
    if (!brandFileSet.has(fileName)) {
      rejected.push(fileName);
      continue;
    }
    if (typeof content !== "string") {
      rejected.push(fileName);
      continue;
    }
    const cc = rejectControlChars(content, fileName);
    if (!cc.ok) {
      return invalidArgs(cc.message);
    }
    if (!flags.dryRun) {
      await writeFile(join(brandDir, fileName), content);
    }
    written.push(fileName);
  }

  return ok({
    written,
    rejected,
    dryRun: flags.dryRun,
    brandDir,
  });
};

const handleAppendLearning = async (_args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const raw = flags.jsonInput;
  if (!raw) {
    return invalidArgs("Missing --input flag with JSON learning entry", [
      'Usage: mktg brand append-learning --input \'{"action":"...","result":"...","learning":"...","nextStep":"..."}\' --json',
      "Date is auto-filled to today if missing",
    ]);
  }

  const parsed = parseJsonInput<LearningEntry>(raw);
  if (!parsed.ok) {
    return invalidArgs(`Invalid JSON payload: ${parsed.message}`, [
      'Payload: {"action":"...","result":"...","learning":"...","nextStep":"..."}',
    ]);
  }

  const entry: LearningEntry = {
    date: parsed.data.date || new Date().toISOString().split("T")[0]!,
    action: parsed.data.action,
    result: parsed.data.result,
    learning: parsed.data.learning,
    nextStep: parsed.data.nextStep,
  };
  for (const [k, v] of Object.entries(entry)) {
    if (typeof v === "string") {
      const cc = rejectControlChars(v, k);
      if (!cc.ok) return invalidArgs(cc.message);
    }
  }

  const result = await appendLearning(flags.cwd, entry, flags.dryRun);
  if (!result.ok) {
    return invalidArgs(`Learning validation failed: ${result.message}`, [
      "All fields (action, result, learning, nextStep) are required",
      "Fields cannot contain pipe characters (|)",
    ]);
  }

  return ok({
    appended: result.row,
    file: "brand/learnings.md",
    dryRun: flags.dryRun,
  });
};

/** Parse a markdown table section into structured rows */
const parseMarkdownTable = (section: string): Array<{ claim: string; whyWrong: string; whatToSayInstead: string }> => {
  const lines = section.split("\n").filter(l => l.trim().startsWith("|"));
  // Need at least header + separator + 1 data row
  if (lines.length < 3) return [];

  // Skip header (line 0) and separator (line 1)
  const dataRows = lines.slice(2);
  const claims: Array<{ claim: string; whyWrong: string; whatToSayInstead: string }> = [];

  for (const row of dataRows) {
    const cells = row.split("|").map(c => c.trim()).filter(c => c.length > 0);
    if (cells.length < 3) continue;
    const [claim, whyWrong, whatToSayInstead] = cells as [string, string, string];
    // Skip template placeholders and HTML comments
    if (claim!.startsWith("<!--") || !claim || claim === "wrong claim") continue;
    claims.push({ claim: claim!, whyWrong: whyWrong!, whatToSayInstead: whatToSayInstead! });
  }

  return claims;
};

const handleClaims = async (_args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const brandDir = join(flags.cwd, "brand");
  const landscapePath = join(brandDir, "landscape.md");
  const bunFile = Bun.file(landscapePath);

  if (!(await bunFile.exists())) {
    // Check if brand dir exists at all
    const brandDirFile = Bun.file(join(brandDir, "voice-profile.md"));
    if (!(await brandDirFile.exists())) {
      return notFound("brand/ directory", [
        "Run: mktg init",
        "This scaffolds the brand/ directory with template files",
      ]);
    }
    return ok({ claims: [], source: "landscape.md", freshness: "missing" as const });
  }

  const content = await bunFile.text();

  // Check if template
  if (isTemplateContent("landscape.md", content)) {
    return ok({ claims: [], source: "landscape.md", freshness: "template" as const });
  }

  // Extract ## Claims Blacklist section
  const sectionMatch = content.match(/## Claims Blacklist\n([\s\S]*?)(?=\n## |\n*$)/);
  const section = sectionMatch?.[1] ?? "";
  const claims = parseMarkdownTable(section);

  // Assess freshness
  const fileStat = await bunFile.stat();
  const ageDays = Math.max(0, Math.floor((Date.now() - fileStat.mtimeMs) / (1000 * 60 * 60 * 24)));
  const freshness = ageDays <= 14 ? "fresh" : "stale";

  return ok({ claims, source: "landscape.md", freshness, ageDays });
};

const ATTRIBUTION_HINT_RE = /https?:\/\/|\S+\.(?:md|json|csv|pdf|txt)\b|\bE-\d{3,}\b|\[TO FILL OUT\]|\(source:/i;

const handleEvidence = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  let strict = false;
  let includeRefs = false;
  let includeResearch = false;
  let filterFiles: string[] | null = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--strict") { strict = true; continue; }
    if (a === "--include-refs") { includeRefs = true; continue; }
    if (a === "--include-research") { includeResearch = true; continue; }
    if (a === "--files" && args[i + 1]) {
      filterFiles = args[++i]!.split(",").map((s) => s.trim()).filter(Boolean);
      continue;
    }
    if (a.startsWith("--files=")) {
      filterFiles = a.slice(8).split(",").map((s) => s.trim()).filter(Boolean);
      continue;
    }
  }

  const brandDir = join(flags.cwd, "brand");
  const targetPaths: Array<{ label: string; fullPath: string; isAppendOnly: boolean; isCoreBrand: boolean }> = [];
  const appendSet = new Set<string>(BRAND_APPEND_FILES);

  for (const name of BRAND_FILES) {
    if (filterFiles && !filterFiles.includes(name) && !filterFiles.includes(`brand/${name}`)) continue;
    targetPaths.push({
      label: name,
      fullPath: join(brandDir, name),
      isAppendOnly: appendSet.has(name),
      isCoreBrand: true,
    });
  }

  if (includeRefs) {
    const refsDir = join(brandDir, "references");
    try {
      const entries = await readdir(refsDir);
      for (const e of entries.sort()) {
        if (e.endsWith(".md")) {
          targetPaths.push({
            label: `references/${e}`,
            fullPath: join(refsDir, e),
            isAppendOnly: false,
            isCoreBrand: false,
          });
        }
      }
    } catch { /* no references dir */ }
  }

  if (includeResearch) {
    const researchDir = join(brandDir, "research");
    try {
      const dirs = await readdir(researchDir, { withFileTypes: true });
      for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
        if (!d.isDirectory()) continue;
        const ep = join(researchDir, d.name, "evidence-pack.md");
        if (await Bun.file(ep).exists()) {
          targetPaths.push({
            label: `research/${d.name}/evidence-pack.md`,
            fullPath: ep,
            isAppendOnly: false,
            isCoreBrand: false,
          });
        }
      }
    } catch { /* no research dir */ }
  }

  const files: Array<{
    file: string;
    exists: boolean;
    documented: number;
    observed: number;
    inferred: number;
    total: number;
    emDashes: number;
    unattributedTags: Array<{ line: number; tag: string; snippet: string }>;
    untaggedPopulated: boolean;
  }> = [];

  for (const item of targetPaths) {
    const bunFile = Bun.file(item.fullPath);
    if (!(await bunFile.exists())) {
      files.push({ file: item.label, exists: false, documented: 0, observed: 0, inferred: 0, total: 0, emDashes: 0, unattributedTags: [], untaggedPopulated: false });
      continue;
    }
    const text = await bunFile.text();
    const documented = (text.match(/\[Documented\]/gi) ?? []).length;
    const observed = (text.match(/\[Observed\]/gi) ?? []).length;
    const inferred = (text.match(/\[Inferred\]/gi) ?? []).length;
    const emDashes = (text.match(/\u2014/g) ?? []).length;
    const total = documented + observed + inferred;

    const unattributedTags: Array<{ line: number; tag: string; snippet: string }> = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const tagMatch = line.match(/\[(Documented|Observed|Inferred)\]/i);
      if (tagMatch && !ATTRIBUTION_HINT_RE.test(line)) {
        unattributedTags.push({ line: i + 1, tag: tagMatch[1]!, snippet: line.trim().slice(0, 120) });
      }
    }

    const isTpl = item.isCoreBrand && isTemplateContent(item.label as (typeof BRAND_FILES)[number], text);
    const untaggedPopulated = !item.isAppendOnly && !isTpl && text.trim().length > 0 && total === 0;

    files.push({
      file: item.label,
      exists: true,
      documented,
      observed,
      inferred,
      total,
      emDashes,
      unattributedTags,
      untaggedPopulated,
    });
  }

  const summary = files.reduce(
    (acc, f) => ({
      presentFiles: acc.presentFiles + (f.exists ? 1 : 0),
      taggedFiles: acc.taggedFiles + (f.total > 0 ? 1 : 0),
      documented: acc.documented + f.documented,
      observed: acc.observed + f.observed,
      inferred: acc.inferred + f.inferred,
      emDashes: acc.emDashes + f.emDashes,
      unattributedCount: acc.unattributedCount + f.unattributedTags.length,
      unattributedDocumented: acc.unattributedDocumented + f.unattributedTags.filter((u) => u.tag.toLowerCase() === "documented").length,
      untaggedPopulatedFiles: acc.untaggedPopulatedFiles + (f.untaggedPopulated ? 1 : 0),
    }),
    { presentFiles: 0, taggedFiles: 0, documented: 0, observed: 0, inferred: 0, emDashes: 0, unattributedCount: 0, unattributedDocumented: 0, untaggedPopulatedFiles: 0 },
  );

  const strictErrors: string[] = [];
  if (strict) {
    if (summary.emDashes > 0) strictErrors.push(`Found ${summary.emDashes} em dash(es)`);
    if (summary.untaggedPopulatedFiles > 0) strictErrors.push(`${summary.untaggedPopulatedFiles} populated file(s) have 0 epistemic tags`);
    if (summary.unattributedDocumented > 0) strictErrors.push(`${summary.unattributedDocumented} [Documented] claim(s) lack source attribution`);
  }

  if (strict && strictErrors.length > 0) {
    return err("EVIDENCE_STRICT_FAILED", `Brand evidence strict check failed: ${strictErrors.join("; ")}`, strictErrors, 1);
  }

  return ok({ source: "brand/", summary, files, strictPassed: strictErrors.length === 0 });
};

// ─── Kit: parse creative-kit.md into structured brand tokens ───

/** Extract a hex color from a markdown line like "- **Primary:** #6366F1 (indigo)" */
const extractHex = (line: string): string | null => {
  const match = line.match(/#([0-9a-fA-F]{6})\b/);
  return match ? `#${match[1]}` : null;
};

/** Extract the text value after the bold label: "- **Primary:** value here" → "value here" */
const extractValue = (line: string): string | null => {
  const match = line.match(/\*\*[^*]+\*\*:?\s*(.+)/);
  if (!match) return null;
  const val = match[1]!.replace(/<!--.*?-->/g, "").trim();
  return val.length > 0 ? val : null;
};

/** Extract a section by ## heading from markdown content */
const extractSection = (content: string, heading: string): string => {
  const regex = new RegExp(`## ${heading}\\n([\\s\\S]*?)(?=\\n## |$)`);
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
};

type KitTokens = {
  colors: { primary: string | null; secondary: string | null; accent: string | null; background: string | null };
  typography: { headings: string | null; body: string | null; code: string | null };
  visual: { mood: string | null; photography: string | null; icons: string | null };
  visualBrandStyle: {
    primaryAesthetic: string | null;
    lighting: string | null;
    backgrounds: string | null;
    composition: string | null;
    mood: string | null;
    avoid: string | null;
    referencePrompts: string | null;
  };
};

const parseCreativeKit = (content: string): KitTokens => {
  const colorsSection = extractSection(content, "Brand Colors");
  const typographySection = extractSection(content, "Typography");
  const visualSection = extractSection(content, "Visual Style");
  const vbsSection = extractSection(content, "Visual Brand Style");

  const colorsLines = colorsSection.split("\n");
  const typographyLines = typographySection.split("\n");
  const visualLines = visualSection.split("\n");
  const vbsLines = vbsSection.split("\n");

  const findLine = (lines: string[], key: string): string =>
    lines.find(l => l.toLowerCase().includes(key.toLowerCase())) ?? "";

  return {
    colors: {
      primary: extractHex(findLine(colorsLines, "primary")) ?? extractValue(findLine(colorsLines, "primary")),
      secondary: extractHex(findLine(colorsLines, "secondary")) ?? extractValue(findLine(colorsLines, "secondary")),
      accent: extractHex(findLine(colorsLines, "accent")) ?? extractValue(findLine(colorsLines, "accent")),
      background: extractHex(findLine(colorsLines, "background")) ?? extractValue(findLine(colorsLines, "background")),
    },
    typography: {
      headings: extractValue(findLine(typographyLines, "heading")),
      body: extractValue(findLine(typographyLines, "body")),
      code: extractValue(findLine(typographyLines, "code")),
    },
    visual: {
      mood: extractValue(findLine(visualLines, "mood")),
      photography: extractValue(findLine(visualLines, "photography")),
      icons: extractValue(findLine(visualLines, "icon")),
    },
    visualBrandStyle: {
      primaryAesthetic: extractValue(findLine(vbsLines, "primary aesthetic")),
      lighting: extractValue(findLine(vbsLines, "lighting")),
      backgrounds: extractValue(findLine(vbsLines, "background")),
      composition: extractValue(findLine(vbsLines, "composition")),
      mood: extractValue(findLine(vbsLines, "mood")),
      avoid: extractValue(findLine(vbsLines, "avoid")),
      referencePrompts: extractValue(findLine(vbsLines, "reference prompt")),
    },
  };
};

const KIT_SECTIONS = ["colors", "typography", "visual", "visualBrandStyle"] as const;
type KitSection = (typeof KIT_SECTIONS)[number];

const handleKit = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  const brandDir = join(flags.cwd, "brand");
  const kitPath = join(brandDir, "creative-kit.md");
  const bunFile = Bun.file(kitPath);

  if (!(await bunFile.exists())) {
    const brandDirFile = Bun.file(join(brandDir, "voice-profile.md"));
    if (!(await brandDirFile.exists())) {
      return notFound("brand/ directory", [
        "Run: mktg init",
        "This scaffolds the brand/ directory with template files",
      ]);
    }
    return notFound("brand/creative-kit.md", [
      "Run: mktg init (scaffolds template)",
      "Or: mktg brand update --input '{\"creative-kit.md\": \"# Creative Kit\\n...\"}'"
    ]);
  }

  const content = await bunFile.text();

  // Check if template
  if (isTemplateContent("creative-kit.md", content)) {
    return ok({
      tokens: null,
      source: "creative-kit.md",
      freshness: "template" as const,
      completeness: 0,
      message: "creative-kit.md is still a template. Run /creative or /brand-kit-playground to populate it.",
    });
  }

  const tokens = parseCreativeKit(content);

  // Compute completeness: count non-null fields
  const allFields = [
    ...Object.values(tokens.colors),
    ...Object.values(tokens.typography),
    ...Object.values(tokens.visual),
    ...Object.values(tokens.visualBrandStyle),
  ];
  const filled = allFields.filter(v => v !== null).length;
  const completeness = Math.round((filled / allFields.length) * 100);

  // Handle "get" subcommand: mktg brand kit get colors
  const getIdx = args.indexOf("get");
  if (getIdx !== -1) {
    const section = args[getIdx + 1];
    if (!section) {
      return invalidArgs("Missing section name after 'get'", [
        `Valid sections: ${KIT_SECTIONS.join(", ")}`,
        "Usage: mktg brand kit get colors --json",
      ]);
    }
    if (!KIT_SECTIONS.includes(section as KitSection)) {
      return invalidArgs(`Unknown kit section: ${section}`, [
        `Valid sections: ${KIT_SECTIONS.join(", ")}`,
      ]);
    }
    return ok({
      section,
      data: tokens[section as KitSection],
      source: "creative-kit.md",
      completeness,
    });
  }

  // Assess freshness
  const fileStat = await bunFile.stat();
  const ageDays = Math.max(0, Math.floor((Date.now() - fileStat.mtimeMs) / (1000 * 60 * 60 * 24)));

  return ok({
    tokens,
    source: "creative-kit.md",
    freshness: ageDays <= 90 ? "current" : "stale",
    ageDays,
    completeness,
  });
};

const handleDelete = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  // Extract file name and --confirm flag
  let fileName: string | undefined;
  let confirm = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--confirm") { confirm = true; continue; }
    if (!args[i]?.startsWith("--")) { fileName = args[i]; continue; }
  }

  if (!fileName) {
    return invalidArgs("Missing brand file name", [
      "Usage: mktg brand delete <file> --confirm --json",
      `Valid files: ${BRAND_FILES.join(", ")}`,
    ]);
  }

  const cc = rejectControlChars(fileName, "brand file");
  if (!cc.ok) return invalidArgs(cc.message);

  // Validate resource ID
  const idCheck = validateResourceId(fileName, "brand file");
  if (!idCheck.ok) {
    return invalidArgs(idCheck.message, [
      `Valid files: ${BRAND_FILES.join(", ")}`,
    ]);
  }

  // Check it is a valid brand file
  const brandFileSet = new Set(BRAND_FILES as readonly string[]);
  if (!brandFileSet.has(fileName)) {
    return invalidArgs(`'${fileName}' is not a valid brand file`, [
      `Valid files: ${BRAND_FILES.join(", ")}`,
    ]);
  }

  const brandDir = join(flags.cwd, "brand");
  const filePath = join(brandDir, fileName);
  const fileExists = await Bun.file(filePath).exists();

  if (!fileExists) {
    return notFound(`brand/${fileName}`, [
      "Run: mktg brand freshness --json to see which files exist",
    ]);
  }

  // Find dependent skills from manifest
  const manifest = await resolveManifest(flags.cwd);
  const dependentSkills = Object.entries(manifest.skills)
    .filter(([_, entry]) => entry.reads.includes(fileName!))
    .map(([name]) => name);

  // Destructive: require --confirm or --dry-run
  if (!confirm && !flags.dryRun) {
    return invalidArgs(
      `brand delete is destructive — pass --confirm to proceed, or --dry-run to preview`,
      [
        `mktg brand delete ${fileName} --confirm`,
        `mktg brand delete ${fileName} --dry-run`,
        ...(dependentSkills.length > 0
          ? [`Warning: ${dependentSkills.length} skill(s) read this file: ${dependentSkills.join(", ")}`]
          : []),
      ],
    );
  }

  if (!flags.dryRun) {
    await unlink(filePath);
  }

  return ok({
    deleted: `brand/${fileName}`,
    dependentSkills,
    dryRun: flags.dryRun,
  });
};

const handleReset = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  let confirm = false;
  let includeLearnings = false;
  for (const arg of args) {
    if (arg === "--confirm") { confirm = true; continue; }
    if (arg === "--include-learnings") { includeLearnings = true; continue; }
  }

  // Destructive: require --confirm or --dry-run
  if (!confirm && !flags.dryRun) {
    return invalidArgs(
      "brand reset is destructive — pass --confirm to proceed, or --dry-run to preview",
      [
        "mktg brand reset --confirm",
        "mktg brand reset --dry-run",
        "mktg brand reset --confirm --include-learnings  (also clears learnings.md entries)",
      ],
    );
  }

  const mktgDir = join(flags.cwd, ".mktg");
  const cleared: string[] = [];

  // Bun.file().exists() returns false for directories; use stat instead
  let mktgDirExists = false;
  try {
    const s = await stat(mktgDir);
    mktgDirExists = s.isDirectory();
  } catch {
    mktgDirExists = false;
  }

  if (mktgDirExists) {
    cleared.push(".mktg/");
    if (!flags.dryRun) {
      await rm(mktgDir, { recursive: true, force: true });
    }
  }

  if (includeLearnings) {
    const learningsPath = join(flags.cwd, "brand", "learnings.md");
    const learningsExists = await Bun.file(learningsPath).exists();
    if (learningsExists) {
      cleared.push("brand/learnings.md");
      if (!flags.dryRun) {
        await writeFile(learningsPath, "# Learnings\n\n| Date | Action | Result | Learning | Next Step |\n|------|--------|--------|----------|----------|\n");
      }
    }
  }

  return ok({
    cleared,
    dryRun: flags.dryRun,
    includedLearnings: includeLearnings,
  });
};

// ─── Refs: canonical local references under brand/references/ ───

const REF_CATEGORIES = [
  "brand-design",
  "product-info",
  "audience-market",
  "customer-data",
  "planning-ops",
  "performance-revenue",
  "assets-templates",
] as const;

type RefCategory = (typeof REF_CATEGORIES)[number];

type BrandRefEntry = {
  slug: string;
  title: string;
  category: RefCategory;
  sourceType: "local-file" | "url" | "inline-rule";
  canonicalRef: string;
  cardFile: string;
  visibility: string;
  status: "active" | "retired";
  owner: string;
  sha256: string;
  lastVerifiedAt: string;
  staleAfterDays: number;
  whenToUse: string;
  howToUse: string;
  replacedBy: string | null;
  retireReason?: string;
  history?: Array<{ canonicalRef: string; title: string; updatedAt: string; sha256: string }>;
};

type BrandRefsIndex = {
  schemaVersion: 1;
  refs: BrandRefEntry[];
  idempotencyKeys?: Record<string, { slug: string; payloadHash: string }>;
};

const EPHEMERAL_URL_PARAM_RE = /(?:^|[?&])(x-amz-signature|x-amz-credential|x-amz-security-token|signature|sig|token|sv|api_key|access_token|awsaccesskeyid|googleaccessid|expires)=/i;

export function isEphemeralUrl(input: string): boolean {
  if (!/^https?:\/\//i.test(input)) return false;
  return EPHEMERAL_URL_PARAM_RE.test(input);
}

function canonicalizeRef(source: string): string {
  if (/^https?:\/\//i.test(source)) {
    try {
      const u = new URL(source);
      for (const key of Array.from(u.searchParams.keys())) {
        if (/^utm_/i.test(key) || key === "fbclid" || key === "gclid" || key === "ref") {
          u.searchParams.delete(key);
        }
      }
      u.searchParams.sort();
      const s = u.toString();
      return s.endsWith("/") && u.pathname !== "/" ? s.slice(0, -1) : s;
    } catch {
      return source.trim();
    }
  }
  return source.trim().replace(/^\.\//, "");
}

function sha256Hex(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

async function atomicWriteFile(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writeFile(tmp, content, "utf8");
    await rename(tmp, filePath);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

const refsDir = (cwd: string) => join(cwd, "brand", "references");
const refsIndexPath = (cwd: string) => join(refsDir(cwd), "index.json");

async function loadRefsIndex(cwd: string): Promise<BrandRefsIndex> {
  const path = refsIndexPath(cwd);
  if (!(await Bun.file(path).exists())) return { schemaVersion: 1, refs: [], idempotencyKeys: {} };
  const raw = JSON.parse(await readFile(path, "utf8")) as BrandRefsIndex;
  return { schemaVersion: 1, refs: Array.isArray(raw.refs) ? raw.refs : [], idempotencyKeys: raw.idempotencyKeys ?? {} };
}

async function computeRefHash(cwd: string, cardContent: string, entry: Pick<BrandRefEntry, "sourceType" | "canonicalRef">, allowExternal = false): Promise<{ sha: string; targetExists: boolean }> {
  let targetHash = "";
  let targetExists = true;
  if (entry.sourceType === "local-file") {
    let targetPath: string | null = null;
    if (allowExternal && entry.canonicalRef.startsWith("/")) {
      targetPath = resolve(entry.canonicalRef);
    } else {
      const check = sandboxPath(cwd, entry.canonicalRef);
      targetPath = check.ok ? check.path : null;
    }
    if (targetPath && (await Bun.file(targetPath).exists())) {
      targetHash = sha256Hex(await readFile(targetPath));
    } else {
      targetExists = false;
    }
  }
  return { sha: sha256Hex(`${cardContent}||${targetHash}`), targetExists };
}

function renderRefCard(entry: Omit<BrandRefEntry, "sha256">): string {
  return [
    "---",
    `slug: ${entry.slug}`,
    `title: ${JSON.stringify(entry.title)}`,
    `category: ${entry.category}`,
    `sourceType: ${entry.sourceType}`,
    `canonicalRef: ${JSON.stringify(entry.canonicalRef)}`,
    `status: ${entry.status}`,
    `owner: ${entry.owner}`,
    `lastVerifiedAt: ${entry.lastVerifiedAt}`,
    `staleAfterDays: ${entry.staleAfterDays}`,
    ...(entry.replacedBy ? [`replacedBy: ${entry.replacedBy}`] : []),
    "---",
    "",
    `# ${entry.title}`,
    "",
    `- **Canonical Source:** ${entry.canonicalRef}`,
    `- **Category:** ${entry.category}`,
    `- **When to Use:** ${entry.whenToUse || "[TO FILL OUT]"}`,
    `- **How to Use:** ${entry.howToUse || "[TO FILL OUT]"}`,
    ...(entry.retireReason ? [`- **Retired Reason:** ${entry.retireReason}`] : []),
    "",
  ].join("\n");
}

function parseFlagMap(args: readonly string[]): { flags: Map<string, string | true>; positional: string[] } {
  const map = new Map<string, string | true>();
  const positional: string[] = [];
  const boolFlags = new Set(["--write", "--allow-external", "--strict", "--confirm", "--dry-run", "--json", "--require-blind-review"]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (!a.startsWith("--")) { positional.push(a); continue; }
    const eqIdx = a.indexOf("=");
    if (eqIdx !== -1) {
      map.set(a.slice(0, eqIdx), a.slice(eqIdx + 1));
    } else if (boolFlags.has(a) || !args[i + 1] || args[i + 1]!.startsWith("--")) {
      map.set(a, true);
    } else {
      map.set(a, args[++i]!);
    }
  }
  return { flags: map, positional };
}

const strFlag = (m: Map<string, string | true>, key: string): string | undefined => {
  const v = m.get(key);
  return typeof v === "string" ? v : undefined;
};

const handleRefs = async (args: readonly string[], gFlags: GlobalFlags): Promise<CommandResult> => {
  const { flags, positional } = parseFlagMap(args);
  const action = positional[0];
  const cwd = gFlags.cwd;

  if (!action) {
    return invalidArgs("Missing refs subcommand", ["Usage: mktg brand refs <list|scan|add|update|rename|retire|verify> [args] --json"]);
  }

  if (action === "list") {
    const idx = await loadRefsIndex(cwd);
    const catFilter = strFlag(flags, "--category");
    const statusFilter = strFlag(flags, "--status");
    const now = Date.now();
    const out = [];
    for (const r of idx.refs) {
      const ageDays = Math.max(0, Math.floor((now - Date.parse(r.lastVerifiedAt || new Date().toISOString())) / 86_400_000));
      const isStale = r.status === "active" && ageDays > (r.staleAfterDays || 90);
      if (catFilter && r.category !== catFilter) continue;
      if (statusFilter === "stale" && !isStale) continue;
      if (statusFilter && statusFilter !== "stale" && r.status !== statusFilter) continue;
      let targetExists = true;
      if (r.sourceType === "local-file") {
        const check = sandboxPath(cwd, r.canonicalRef);
        targetExists = check.ok ? await Bun.file(check.path).exists() : false;
      }
      out.push({ ...r, ageDays, isStale, targetExists });
    }
    return ok({ refs: out, count: out.length });
  }

  if (action === "scan") {
    const writeMode = flags.get("--write") === true && !gFlags.dryRun;
    const allowExternal = flags.get("--allow-external") === true;
    const roots = positional.slice(1).length > 0 ? positional.slice(1) : ["brand", "docs", "marketing"];
    const idx = await loadRefsIndex(cwd);
    const known = new Set(idx.refs.map((r) => canonicalizeRef(r.canonicalRef)));
    const candidates: Array<{ path: string; suggestedCategory: RefCategory; alreadyRegistered: boolean }> = [];
    const seen = new Set<string>();

    const classify = (p: string): RefCategory => {
      const l = p.toLowerCase();
      if (/voice|creative-kit|brand|design|style|logo|token/.test(l)) return "brand-design";
      if (/persona|audience|icp|competitor|landscape|market/.test(l)) return "audience-market";
      if (/position|faq|product|catalog|pricing|offer/.test(l)) return "product-info";
      if (/analytics|metric|attribution|revenue|experiment|keyword/.test(l)) return "performance-revenue";
      if (/template|email|asset|license|rights/.test(l)) return "assets-templates";
      if (/crm|support|customer|ticket/.test(l)) return "customer-data";
      return "planning-ops";
    };

    const walk = async (relRoot: string, fullDir: string, depth: number): Promise<void> => {
      if (depth > 3) return;
      let entries;
      try { entries = await readdir(fullDir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (e.name.startsWith(".") || e.name === "node_modules" || e.name === "references") continue;
        const childFull = join(fullDir, e.name);
        const childRel = `${relRoot}/${e.name}`.replace(/\/+/g, "/");
        if (e.isDirectory()) {
          await walk(childRel, childFull, depth + 1);
        } else if (/\.(md|json|txt)$/i.test(e.name) && !seen.has(childRel)) {
          seen.add(childRel);
          candidates.push({
            path: childRel,
            suggestedCategory: classify(childRel),
            alreadyRegistered: known.has(canonicalizeRef(childRel)),
          });
        }
      }
    };

    for (const rootArg of roots) {
      let fullRoot: string | null = null;
      if (allowExternal && rootArg.startsWith("/")) {
        fullRoot = resolve(rootArg);
      } else {
        const check = sandboxPath(cwd, rootArg);
        if (check.ok) fullRoot = check.path;
      }
      if (!fullRoot) continue;
      await walk(rootArg.replace(/^\.\//, ""), fullRoot, 0);
    }

    const added: string[] = [];
    if (writeMode) {
      for (const c of candidates) {
        if (c.alreadyRegistered) continue;
        const slug = c.path.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
        if (!slug || idx.refs.some((r) => r.slug === slug)) continue;
        const cardFile = `brand/references/${slug}.md`;
        const base: Omit<BrandRefEntry, "sha256"> = {
          slug,
          title: slug,
          category: c.suggestedCategory,
          sourceType: "local-file",
          canonicalRef: c.path,
          cardFile,
          visibility: "team",
          status: "active",
          owner: "brand",
          lastVerifiedAt: new Date().toISOString(),
          staleAfterDays: 90,
          whenToUse: "Reference discovered by brand refs scan.",
          howToUse: "Read full file before drafting.",
          replacedBy: null,
        };
        const cardContent = renderRefCard(base);
        const { sha } = await computeRefHash(cwd, cardContent, base, allowExternal);
        await atomicWriteFile(join(cwd, cardFile), cardContent);
        idx.refs.push({ ...base, sha256: sha });
        added.push(slug);
      }
      if (added.length > 0) await atomicWriteFile(refsIndexPath(cwd), JSON.stringify(idx, null, 2) + "\n");
    }

    return ok({ readOnly: !writeMode, candidates, added });
  }

  if (action === "add") {
    const rawInput = gFlags.jsonInput ? parseJsonInput<Record<string, unknown>>(gFlags.jsonInput) : null;
    if (rawInput && !rawInput.ok) return invalidArgs(`Invalid --input JSON: ${rawInput.message}`);
    const inputObj = rawInput?.ok ? rawInput.data : {};

    const slug = positional[1] ?? (typeof inputObj.slug === "string" ? inputObj.slug : undefined);
    if (!slug) return invalidArgs("Usage: mktg brand refs add <slug> --title <t> --category <cat> --source <ref> [--json]");
    const idCheck = validateResourceId(slug, "reference slug");
    if (!idCheck.ok) return invalidArgs(idCheck.message);

    const title = strFlag(flags, "--title") ?? (typeof inputObj.title === "string" ? inputObj.title : slug);
    const category = (strFlag(flags, "--category") ?? (typeof inputObj.category === "string" ? inputObj.category : "")) as RefCategory;
    const rawSource = strFlag(flags, "--source") ?? (typeof inputObj.source === "string" ? inputObj.source : "");
    const whenToUse = strFlag(flags, "--when") ?? (typeof inputObj.when === "string" ? inputObj.when : "");
    const howToUse = strFlag(flags, "--how") ?? (typeof inputObj.how === "string" ? inputObj.how : "");
    const owner = strFlag(flags, "--owner") ?? (typeof inputObj.owner === "string" ? inputObj.owner : "brand");
    const staleAfterDays = Number(strFlag(flags, "--stale-days") ?? inputObj.staleAfterDays ?? 90);
    const idempotencyKey = strFlag(flags, "--idempotency-key") ?? (typeof inputObj.idempotencyKey === "string" ? inputObj.idempotencyKey : undefined);
    const allowExternal = flags.get("--allow-external") === true;

    for (const [k, v] of [["title", title], ["source", rawSource], ["when", whenToUse], ["how", howToUse], ["owner", owner]] as const) {
      const cc = rejectControlChars(v, k);
      if (!cc.ok) return invalidArgs(cc.message);
    }
    if (!REF_CATEGORIES.includes(category)) {
      return invalidArgs(`Invalid category '${category}'. Valid: ${REF_CATEGORIES.join(", ")}`);
    }
    if (!rawSource) return invalidArgs("Missing --source <url|path|inline:...>");
    if (isEphemeralUrl(rawSource)) {
      return err("EPHEMERAL_URL_REJECTED", `Refusing to persist ephemeral or signed URL: ${rawSource}`, ["Use a canonical non-signed URL or local file path."], 2);
    }

    const sourceType: BrandRefEntry["sourceType"] = /^https?:\/\//i.test(rawSource)
      ? "url"
      : rawSource.startsWith("inline:")
        ? "inline-rule"
        : "local-file";
    const canonicalRef = sourceType === "inline-rule" ? rawSource : canonicalizeRef(rawSource);

    if (sourceType === "local-file" && !allowExternal) {
      const sp = sandboxPath(cwd, canonicalRef);
      if (!sp.ok) return invalidArgs(`Invalid local source path '${canonicalRef}': ${sp.message}`);
    }

    const payloadHash = sha256Hex(JSON.stringify({ slug, title, category, canonicalRef, whenToUse, howToUse, owner, staleAfterDays }));
    const idx = await loadRefsIndex(cwd);

    if (idempotencyKey && idx.idempotencyKeys?.[idempotencyKey]) {
      const prev = idx.idempotencyKeys[idempotencyKey]!;
      if (prev.payloadHash === payloadHash) {
        const existing = idx.refs.find((r) => r.slug === prev.slug);
        if (existing) return ok({ ref: existing, replayed: true, dryRun: gFlags.dryRun });
      }
      return err("IDEMPOTENCY_CONFLICT", `Idempotency key '${idempotencyKey}' already used with different payload`, ["Use a new --idempotency-key or match the original payload."], 2);
    }

    if (idx.refs.some((r) => r.slug === slug)) {
      return err("CONFLICT", `Reference '${slug}' already exists`, [`Use: mktg brand refs update ${slug}`], 2);
    }
    const dup = idx.refs.find((r) => r.status === "active" && canonicalizeRef(r.canonicalRef) === canonicalRef && sourceType !== "inline-rule");
    if (dup) {
      return err("CONFLICT", `Canonical source already registered under '${dup.slug}'`, [`Use: mktg brand refs update ${dup.slug}`], 2);
    }

    const cardFile = `brand/references/${slug}.md`;
    const base: Omit<BrandRefEntry, "sha256"> = {
      slug,
      title,
      category,
      sourceType,
      canonicalRef,
      cardFile,
      visibility: "team",
      status: "active",
      owner,
      lastVerifiedAt: new Date().toISOString(),
      staleAfterDays: Number.isFinite(staleAfterDays) && staleAfterDays > 0 ? staleAfterDays : 90,
      whenToUse,
      howToUse,
      replacedBy: null,
    };
    const cardContent = renderRefCard(base);
    const { sha, targetExists } = await computeRefHash(cwd, cardContent, base, allowExternal);
    const entry: BrandRefEntry = { ...base, sha256: sha };

    if (!gFlags.dryRun) {
      const cardFull = join(cwd, cardFile);
      await atomicWriteFile(cardFull, cardContent);
      // Read-back hash verification
      const readBack = await readFile(cardFull, "utf8");
      const verify = await computeRefHash(cwd, readBack, base, allowExternal);
      if (verify.sha !== sha) {
        return ioError(cardFile, "Read-back SHA-256 verification failed");
      }
      idx.refs.push(entry);
      if (idempotencyKey) {
        idx.idempotencyKeys = idx.idempotencyKeys ?? {};
        idx.idempotencyKeys[idempotencyKey] = { slug, payloadHash };
      }
      await atomicWriteFile(refsIndexPath(cwd), JSON.stringify(idx, null, 2) + "\n");
    }

    return ok({ ref: entry, targetExists, replayed: false, dryRun: gFlags.dryRun });
  }

  if (action === "update" || action === "rename") {
    const slug = positional[1];
    if (!slug) return invalidArgs(`Usage: mktg brand refs ${action} <slug> [--expected-sha <sha>] --json`);
    const idx = await loadRefsIndex(cwd);
    const entryIdx = idx.refs.findIndex((r) => r.slug === slug);
    if (entryIdx === -1) return notFound(`brand reference: ${slug}`);
    const entry = idx.refs[entryIdx]!;
    const expectedSha = strFlag(flags, "--expected-sha");
    if (expectedSha && expectedSha !== entry.sha256) {
      return err("CONFLICT", `SHA mismatch for '${slug}': expected ${expectedSha}, current is ${entry.sha256}`, [`Re-read with: mktg brand refs list --json`], 2);
    }

    const newTitle = action === "rename" ? (positional[2] ?? strFlag(flags, "--title")) : strFlag(flags, "--title");
    if (action === "rename" && !newTitle) return invalidArgs("Usage: mktg brand refs rename <slug> <new-title> --expected-sha <sha>");

    const newSource = strFlag(flags, "--source");
    if (newSource && isEphemeralUrl(newSource)) {
      return err("EPHEMERAL_URL_REJECTED", `Refusing to persist ephemeral or signed URL: ${newSource}`, ["Use a canonical non-signed URL or local file path."], 2);
    }

    const allowExternal = flags.get("--allow-external") === true;
    const updatedSource = newSource ? canonicalizeRef(newSource) : entry.canonicalRef;
    const updatedSourceType: BrandRefEntry["sourceType"] = newSource
      ? (/^https?:\/\//i.test(newSource) ? "url" : newSource.startsWith("inline:") ? "inline-rule" : "local-file")
      : entry.sourceType;
    if (newSource && updatedSourceType === "local-file" && !allowExternal) {
      const sp = sandboxPath(cwd, updatedSource);
      if (!sp.ok) return invalidArgs(`Invalid local source path '${updatedSource}': ${sp.message}`);
    }

    const history = [...(entry.history ?? []), { canonicalRef: entry.canonicalRef, title: entry.title, updatedAt: new Date().toISOString(), sha256: entry.sha256 }];
    const base: Omit<BrandRefEntry, "sha256"> = {
      ...entry,
      title: newTitle ?? entry.title,
      canonicalRef: updatedSource,
      sourceType: updatedSourceType,
      whenToUse: strFlag(flags, "--when") ?? entry.whenToUse,
      howToUse: strFlag(flags, "--how") ?? entry.howToUse,
      lastVerifiedAt: new Date().toISOString(),
      history,
    };
    const cardContent = renderRefCard(base);
    const { sha } = await computeRefHash(cwd, cardContent, base, allowExternal);
    const nextEntry: BrandRefEntry = { ...base, sha256: sha };

    if (!gFlags.dryRun) {
      await atomicWriteFile(join(cwd, entry.cardFile), cardContent);
      idx.refs[entryIdx] = nextEntry;
      await atomicWriteFile(refsIndexPath(cwd), JSON.stringify(idx, null, 2) + "\n");
    }
    return ok({ ref: nextEntry, dryRun: gFlags.dryRun });
  }

  if (action === "retire") {
    const slug = positional[1];
    if (!slug) return invalidArgs("Usage: mktg brand refs retire <slug> [--replaced-by <slug>] [--reason <text>] --confirm");
    if (flags.get("--confirm") !== true && !gFlags.dryRun) {
      return invalidArgs("refs retire requires --confirm (or --dry-run to preview)");
    }
    const idx = await loadRefsIndex(cwd);
    const entryIdx = idx.refs.findIndex((r) => r.slug === slug);
    if (entryIdx === -1) return notFound(`brand reference: ${slug}`);
    const entry = idx.refs[entryIdx]!;
    const base: Omit<BrandRefEntry, "sha256"> = {
      ...entry,
      status: "retired",
      replacedBy: strFlag(flags, "--replaced-by") ?? null,
      retireReason: strFlag(flags, "--reason") ?? "retired",
      lastVerifiedAt: new Date().toISOString(),
    };
    const cardContent = renderRefCard(base);
    const { sha } = await computeRefHash(cwd, cardContent, base);
    const nextEntry: BrandRefEntry = { ...base, sha256: sha };
    if (!gFlags.dryRun) {
      await atomicWriteFile(join(cwd, entry.cardFile), cardContent);
      idx.refs[entryIdx] = nextEntry;
      await atomicWriteFile(refsIndexPath(cwd), JSON.stringify(idx, null, 2) + "\n");
    }
    return ok({ ref: nextEntry, dryRun: gFlags.dryRun });
  }

  if (action === "verify") {
    const strict = flags.get("--strict") === true;
    const idx = await loadRefsIndex(cwd);
    const issues: Array<{ slug: string; code: string; message: string }> = [];
    const registeredCards = new Set(idx.refs.map((r) => r.cardFile));

    for (const r of idx.refs) {
      if (isEphemeralUrl(r.canonicalRef)) {
        issues.push({ slug: r.slug, code: "EPHEMERAL_URL", message: "Canonical ref contains ephemeral signed query params" });
      }
      if (r.status !== "active") continue;
      const cardFull = join(cwd, r.cardFile);
      if (!(await Bun.file(cardFull).exists())) {
        issues.push({ slug: r.slug, code: "MISSING_CARD", message: `Card file missing: ${r.cardFile}` });
        continue;
      }
      const cardText = await readFile(cardFull, "utf8");
      const { sha, targetExists } = await computeRefHash(cwd, cardText, r);
      if (!targetExists) {
        issues.push({ slug: r.slug, code: "MISSING_TARGET", message: `Local target missing: ${r.canonicalRef}` });
      } else if (sha !== r.sha256) {
        issues.push({ slug: r.slug, code: "DRIFTED", message: `SHA-256 drifted (indexed=${r.sha256.slice(0, 12)}, actual=${sha.slice(0, 12)})` });
      }
      const ageDays = Math.max(0, Math.floor((Date.now() - Date.parse(r.lastVerifiedAt || "1970-01-01")) / 86_400_000));
      if (ageDays > (r.staleAfterDays || 90)) {
        issues.push({ slug: r.slug, code: "STALE", message: `Reference is ${ageDays}d old (limit ${r.staleAfterDays || 90}d)` });
      }
    }

    try {
      const files = await readdir(refsDir(cwd));
      for (const f of files) {
        if (f.endsWith(".md") && !registeredCards.has(`brand/references/${f}`)) {
          issues.push({ slug: f, code: "ORPHAN_CARD", message: `Card brand/references/${f} missing from index.json` });
        }
      }
    } catch { /* no refs dir yet */ }

    const verified = issues.length === 0;
    if (strict && !verified) {
      return err("REFS_VERIFY_FAILED", `Brand refs verification failed with ${issues.length} issue(s)`, issues.slice(0, 5).map((i) => `${i.slug}: [${i.code}] ${i.message}`), 1);
    }
    return ok({ verified, count: idx.refs.length, issues });
  }

  return invalidArgs(`Unknown refs subcommand: ${action}`, ["Valid: list, scan, add, update, rename, retire, verify"]);
};

// ─── Research: 4-table evidence pack scaffold + validation + blind-review packet ───

const RESEARCH_CATEGORIES = [
  "general-discovery",
  "brand-messaging",
  "customer-buyer",
  "market-demand",
  "competitive",
  "channel-performance",
  "social-listening",
  "media-coverage",
  "user-research",
  "product-research",
  "product-analytics",
  "industry-regulatory",
  "financial-commercial",
] as const;

type EvidencePackJson = {
  slug: string;
  question: string;
  depth: "focused" | "full";
  window: string;
  completionCriteria: string[];
  sources: Array<{
    sourceId: string;
    name: string;
    category: string;
    linkOrPath: string;
    questionAnswered: string;
    populationAndWindow: string;
    accessLimits: string;
    status: "used" | "partial" | "unavailable" | "out-of-scope";
    reason: string;
  }>;
  evidence: Array<{
    evidenceId: string;
    sourceId: string;
    originalLink: string;
    locator: string;
    recordDate: string;
    question: string;
    observation: string;
    supportsOrContradicts: string;
    limitations: string;
    canonicalFactKey: string;
  }>;
  findings: Array<{
    findingId: string;
    question: string;
    finding: string;
    basis: "Documented" | "Observed" | "Reported" | "Calculated" | "Modeled" | "Inferred";
    evidenceIds: string[];
    formulaAndAssumptions: string;
    caveats: string;
    status: "final" | "interim";
  }>;
  gaps: Array<{
    gapId: string;
    affectedFindingId: string;
    issueType: "gap" | "contradiction" | "bias-check" | "blind-review";
    whatChecked: string;
    effectOnAnswer: string;
    stakeholderToAsk: string;
    nextStep: string;
  }>;
};

const renderEvidencePackMd = (pack: EvidencePackJson): string => [
  `# Research Evidence Pack: ${pack.slug}`,
  "",
  `- **Question:** ${pack.question}`,
  `- **Depth:** ${pack.depth}`,
  `- **Window:** ${pack.window}`,
  "",
  "## 1. Source list",
  "",
  "| sourceId | name | category | linkOrPath | questionAnswered | populationAndWindow | accessLimits | status | reason |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...pack.sources.map((s) => `| ${s.sourceId} | ${s.name} | ${s.category} | ${s.linkOrPath} | ${s.questionAnswered} | ${s.populationAndWindow} | ${s.accessLimits} | ${s.status} | ${s.reason} |`),
  "",
  "## 2. Evidence by source",
  "",
  "| evidenceId | sourceId | originalLink | locator | recordDate | question | observation | supportsOrContradicts | limitations | canonicalFactKey |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...pack.evidence.map((e) => `| ${e.evidenceId} | ${e.sourceId} | ${e.originalLink} | ${e.locator} | ${e.recordDate} | ${e.question} | ${e.observation} | ${e.supportsOrContradicts} | ${e.limitations} | ${e.canonicalFactKey} |`),
  "",
  "## 3. Questions and findings",
  "",
  "| findingId | question | finding | basis | evidenceIds | formulaAndAssumptions | caveats | status |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...pack.findings.map((f) => `| ${f.findingId} | ${f.question} | ${f.finding} | ${f.basis} | ${f.evidenceIds.join(", ")} | ${f.formulaAndAssumptions} | ${f.caveats} | ${f.status} |`),
  "",
  "## 4. Gaps and checks",
  "",
  "| gapId | affectedFindingId | issueType | whatChecked | effectOnAnswer | stakeholderToAsk | nextStep |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...pack.gaps.map((g) => `| ${g.gapId} | ${g.affectedFindingId} | ${g.issueType} | ${g.whatChecked} | ${g.effectOnAnswer} | ${g.stakeholderToAsk} | ${g.nextStep} |`),
  "",
].join("\n");

const handleResearch = async (args: readonly string[], gFlags: GlobalFlags): Promise<CommandResult> => {
  const { flags, positional } = parseFlagMap(args);
  const action = positional[0];
  const slug = positional[1];
  const cwd = gFlags.cwd;

  if (!action || !slug) {
    return invalidArgs("Usage: mktg brand research <init|check|blind-review-packet> <slug> [flags] --json");
  }
  const idCheck = validateResourceId(slug, "research slug");
  if (!idCheck.ok) return invalidArgs(idCheck.message);

  const dir = join(cwd, "brand", "research", slug);
  const packJsonPath = join(dir, "evidence-pack.json");
  const packMdPath = join(dir, "evidence-pack.md");

  if (action === "init") {
    const question = strFlag(flags, "--question") ?? "[TO FILL OUT]";
    const depth = (strFlag(flags, "--depth") === "full" ? "full" : "focused") as "focused" | "full";
    const windowStr = strFlag(flags, "--window") ?? "[TO FILL OUT]";
    const cc = rejectControlChars(question, "question");
    if (!cc.ok) return invalidArgs(cc.message);

    const inventory = {
      schemaVersion: 1,
      slug,
      categories: RESEARCH_CATEGORIES.map((category) => ({ category, status: "out-of-scope", notes: "" })),
    };
    const pack: EvidencePackJson = {
      slug,
      question,
      depth,
      window: windowStr,
      completionCriteria: ["Every finding cites valid evidenceIds", "Duplicate canonicalFactKey rows deduplicated"],
      sources: [],
      evidence: [],
      findings: [],
      gaps: [],
    };
    if (!gFlags.dryRun) {
      await mkdir(dir, { recursive: true });
      await atomicWriteFile(join(dir, "sources-inventory.json"), JSON.stringify(inventory, null, 2) + "\n");
      await atomicWriteFile(packJsonPath, JSON.stringify(pack, null, 2) + "\n");
      await atomicWriteFile(packMdPath, renderEvidencePackMd(pack));
    }
    return ok({ slug, dir: `brand/research/${slug}`, depth, dryRun: gFlags.dryRun, files: ["sources-inventory.json", "evidence-pack.json", "evidence-pack.md"] });
  }

  if (action === "check") {
    if (!(await Bun.file(packJsonPath).exists())) return notFound(`research pack: ${slug}`);
    const pack = JSON.parse(await readFile(packJsonPath, "utf8")) as EvidencePackJson;
    const mdText = (await Bun.file(packMdPath).exists()) ? await readFile(packMdPath, "utf8") : "";
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const heading of ["## 1. Source list", "## 2. Evidence by source", "## 3. Questions and findings", "## 4. Gaps and checks"]) {
      if (mdText && !mdText.includes(heading)) errors.push(`Missing table section: ${heading}`);
    }
    if (mdText.includes("\u2014")) errors.push("evidence-pack.md contains literal em dash (U+2014)");

    const evidenceIds = new Set(pack.evidence.map((e) => e.evidenceId));
    const factKeyCounts = new Map<string, number>();
    for (const ev of pack.evidence) {
      if (ev.canonicalFactKey) {
        factKeyCounts.set(ev.canonicalFactKey, (factKeyCounts.get(ev.canonicalFactKey) ?? 0) + 1);
      }
    }
    const duplicateFactKeys = Array.from(factKeyCounts.entries()).filter(([, c]) => c > 1).map(([k, count]) => ({ canonicalFactKey: k, count }));
    if (duplicateFactKeys.length > 0) {
      warnings.push(`Duplicate canonicalFactKey(s) detected (count each fact once): ${duplicateFactKeys.map((d) => `${d.canonicalFactKey}(x${d.count})`).join(", ")}`);
    }

    for (const f of pack.findings) {
      for (const refId of f.evidenceIds) {
        if (!evidenceIds.has(refId)) {
          errors.push(`Finding ${f.findingId} references unknown evidenceId '${refId}'`);
        }
      }
      if ((f.basis === "Calculated" || f.basis === "Modeled") && !f.formulaAndAssumptions.trim()) {
        errors.push(`Finding ${f.findingId} (${f.basis}) requires non-empty formulaAndAssumptions`);
      }
    }

    const requireBlind = flags.get("--require-blind-review") === true || pack.depth === "full";
    const blindReviewExists = await Bun.file(join(dir, "blind-review.md")).exists();
    if (requireBlind && !blindReviewExists && (flags.get("--require-blind-review") === true || flags.get("--strict") === true)) {
      errors.push("blind-review.md is required for full or --require-blind-review research packs");
    }

    const strict = flags.get("--strict") === true;
    const failed = errors.length > 0 || (strict && warnings.length > 0);
    if (failed) {
      return err("RESEARCH_CHECK_FAILED", `Research pack '${slug}' failed validation`, [...errors, ...warnings].slice(0, 8), 1);
    }
    return ok({ slug, ok: true, errors, warnings, duplicateFactKeys, blindReviewExists });
  }

  if (action === "blind-review-packet") {
    if (!(await Bun.file(packJsonPath).exists())) return notFound(`research pack: ${slug}`);
    const pack = JSON.parse(await readFile(packJsonPath, "utf8")) as EvidencePackJson;
    const targetFindingId = strFlag(flags, "--finding");
    let evidenceRows = pack.evidence;
    if (targetFindingId) {
      const finding = pack.findings.find((f) => f.findingId === targetFindingId);
      if (!finding) return notFound(`finding '${targetFindingId}' in research pack '${slug}'`);
      const idSet = new Set(finding.evidenceIds);
      evidenceRows = pack.evidence.filter((e) => idSet.has(e.evidenceId));
    }
    // Intentionally strip team conclusions, findings, synthesis, and gaps to prevent confirmation bias
    return ok({
      slug,
      question: pack.question,
      window: pack.window,
      completionCriteria: pack.completionCriteria,
      filteredByFindingId: targetFindingId ?? null,
      rawEvidence: evidenceRows.map((e) => ({
        evidenceId: e.evidenceId,
        sourceId: e.sourceId,
        originalLink: e.originalLink,
        locator: e.locator,
        recordDate: e.recordDate,
        observation: e.observation,
        limitations: e.limitations,
      })),
      strippedFields: ["findings", "gaps", "synthesis", "conclusions"],
    });
  }

  return invalidArgs(`Unknown research subcommand: ${action}`, ["Valid: init, check, blind-review-packet"]);
};

export const handler: CommandHandler = async (args, flags) => {
  const nonFlagArgs = args.filter(a => !a.startsWith("--"));
  const subcommand = nonFlagArgs[0];
  if (!subcommand) {
    return invalidArgs("Missing subcommand", [
      `Valid: ${Object.keys(SUBCOMMANDS).join(", ")}`,
      "Usage: mktg brand <subcommand> [args]",
    ]);
  }
  if (!isKeyOf(SUBCOMMANDS, subcommand)) {
    return invalidArgs(`Unknown subcommand: brand ${subcommand}`, [
      ...Object.keys(SUBCOMMANDS).map(s => `mktg brand ${s}`),
    ]);
  }
  // Pass remaining args (including flags) to subcommand handlers
  const subArgs = args.slice(args.indexOf(subcommand) + 1);
  switch (subcommand) {
    case "export": return handleExport(subArgs, flags);
    case "import": return handleImport(subArgs, flags);
    case "update": return handleUpdate(subArgs, flags);
    case "freshness": return handleFreshness(subArgs, flags);
    case "diff": return handleDiff(subArgs, flags);
    case "append-learning": return handleAppendLearning(subArgs, flags);
    case "claims": return handleClaims(subArgs, flags);
    case "evidence": return handleEvidence(subArgs, flags);
    case "kit": return handleKit(subArgs, flags);
    case "delete": return handleDelete(subArgs, flags);
    case "reset": return handleReset(subArgs, flags);
    case "refs": return handleRefs(subArgs, flags);
    case "research": return handleResearch(subArgs, flags);
    default: return invalidArgs(`Unknown subcommand: brand ${subcommand}`);
  }
};
