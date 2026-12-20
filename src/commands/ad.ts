// mktg ad: Visual ad concept divergence, locked-asset SHA pins, sequential multi-backend hooks, and native-size QA
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { err, ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, notFound, parseJsonInput, rejectControlChars, sandboxPath, validateResourceId } from "../core/errors";
import { isEphemeralUrl } from "./brand";
import { loadClaimsBlacklist } from "./lint";

type AdBackend = "gemini" | "higgsfield" | "html" | "figma";
type AngleType = "problem" | "proof" | "contrast" | "outcome" | "identity" | "mechanism";

const PLACEMENT_SPECS: Readonly<Record<string, { width: number; height: number }>> = {
  "1080x1080": { width: 1080, height: 1080 },
  "1080x1350": { width: 1080, height: 1350 },
  "1080x1920": { width: 1080, height: 1920 },
  "1200x628": { width: 1200, height: 628 },
  "1200x1200": { width: 1200, height: 1200 },
  "feed-square": { width: 1080, height: 1080 },
  "feed-portrait": { width: 1080, height: 1350 },
  "story": { width: 1080, height: 1920 },
  "link-landscape": { width: 1200, height: 628 },
};

type LockedAsset = {
  path: string;
  sha256: string;
};

type AdConcept = {
  id: string;
  title: string;
  angleType: AngleType;
  premise: string;
  motivation: string;
  visualIdea: string;
  headline: string;
  body: string;
  cta: string;
  caption: string;
  outputPath?: string;
  editableUrl?: string;
  warnings: string[];
};

type AdPack = {
  schemaVersion: 1;
  campaign: string;
  status: "awaiting-direction" | "direction-confirmed";
  direction: string;
  backend: AdBackend;
  placements: string[];
  refs: string[];
  lockedAssets: LockedAsset[];
  concepts: AdConcept[];
  disclosures: string[];
  legalApproval: "not-claimed";
  createdAt: string;
  updatedAt: string;
};

export const schema: CommandSchema = {
  name: "ad",
  description: "Build divergent visual ad concepts with SHA-256 locked brand assets, sequential multi-backend render hooks, and native-size QA",
  flags: [
    { name: "--direction", type: "string", required: false, description: "1-sentence creative direction" },
    { name: "--confirm-direction", type: "boolean", required: false, description: "Confirm direction gate to allow rendering" },
    { name: "--backend", type: "string", required: false, description: "gemini | higgsfield | html | figma" },
    { name: "--placement", type: "string", required: false, description: "CSV placements (e.g. 1080x1080,1080x1350)" },
    { name: "--strict", type: "boolean", required: false, description: "Fail on warnings during check" },
    { name: "--force", type: "boolean", required: false, description: "Bypass unconfirmed direction gate" },
  ],
  positional: { name: "subcommand", description: "init | concept add | render | check | pack", required: true },
  subcommands: [
    { name: "init", description: "Scaffold marketing/ads/<campaign>/ad-pack.json with SHA-256 lockedAssets[]", flags: [], output: { status: "string", lockedAssets: "Array" }, examples: [{ args: "mktg ad init launch --direction 'Bold minimal product proof' --confirm-direction --json", description: "Init ad campaign" }] },
    { name: "concept", description: "concept add <campaign> with Jaccard divergence, caption length, claims, and em-dash checks", flags: [], output: { conceptId: "string", warnings: "string[]" }, examples: [{ args: "mktg ad concept add launch --id c1 --title 'Proof' --angle-type proof --premise '...' --json", description: "Add ad concept" }] },
    { name: "render", description: "Sequential isolated multi-backend render hook (gemini | higgsfield | html | figma)", flags: [], output: { rendered: "Array", failed: "Array" }, examples: [{ args: "mktg ad render launch --dry-run --json", description: "Preview render plan" }] },
    { name: "check", description: "Native-size PNG/JPEG/WebP QA, aspect ratio check, lockedAssets tamper check, copy lint", flags: [], output: { ok: "boolean", legalApproval: "string" }, examples: [{ args: "mktg ad check launch --strict --json", description: "Check ad pack" }] },
    { name: "pack", description: "Emit final reviewable handoff manifest (legalApproval: not-claimed)", flags: [], output: { legalApproval: "string", concepts: "Array" }, examples: [{ args: "mktg ad pack launch --json", description: "Export ad pack" }] },
  ],
  output: { ok: "boolean" },
  examples: [{ args: "mktg ad init launch --direction 'Clean demo proof' --json", description: "Initialize ad pack" }],
  vocabulary: ["ad", "visual ads", "ad pack", "ad concept", "creative qa", "native size"],
};

const adDir = (cwd: string, campaign: string) => join(cwd, "marketing", "ads", campaign);
const adPackPath = (cwd: string, campaign: string) => join(adDir(cwd, campaign), "ad-pack.json");
const sha256 = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex");

async function atomicWrite(path: string, content: string): Promise<void> {
  await mkdir(join(path, ".."), { recursive: true });
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writeFile(tmp, content, "utf8");
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/(?<=[.!?])\s+/).filter(Boolean).length;
}

/** Pure-TS PNG / JPEG / WebP header dimension reader (zero external deps). */
export function parseImageDimensions(buf: Buffer): { format: "png" | "jpeg" | "webp"; width: number; height: number } | null {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1]!;
      const len = buf.readUInt16BE(i + 2);
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)) {
        return { format: "jpeg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      if (len < 2) break;
      i += 2 + len;
    }
  }
  if (buf.length >= 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      const width = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      const height = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
      return { format: "webp", width, height };
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

function parseFlags(args: readonly string[]) {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  const boolFlags = new Set(["--confirm-direction", "--sequential", "--strict", "--force", "--dry-run", "--json"]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (!a.startsWith("--")) { positional.push(a); continue; }
    const eq = a.indexOf("=");
    if (eq !== -1) { flags.set(a.slice(0, eq), a.slice(eq + 1)); continue; }
    if (boolFlags.has(a) || !args[i + 1] || args[i + 1]!.startsWith("--")) {
      flags.set(a, true);
    } else {
      flags.set(a, args[++i]!);
    }
  }
  return { flags, positional };
}

const getStr = (m: Map<string, string | true>, k: string): string | undefined => {
  const v = m.get(k);
  return typeof v === "string" ? v : undefined;
};

export const handler: CommandHandler = async (args: readonly string[], gFlags: GlobalFlags): Promise<CommandResult> => {
  const { flags, positional } = parseFlags(args);
  const sub = positional[0];
  const cwd = gFlags.cwd;
  const dryRun = gFlags.dryRun || flags.get("--dry-run") === true;

  if (sub === "init") {
    const inputRes = gFlags.jsonInput ? parseJsonInput<Record<string, unknown>>(gFlags.jsonInput) : null;
    if (inputRes && !inputRes.ok) return invalidArgs(`Invalid --input JSON: ${inputRes.message}`);
    const payload = inputRes?.ok ? inputRes.data : {};

    const campaign = positional[1] ?? (typeof payload.campaign === "string" ? payload.campaign : undefined);
    if (!campaign) return invalidArgs("Usage: mktg ad init <campaign> --direction <text> [--backend gemini|higgsfield|html|figma] [--confirm-direction] --json");
    const idCheck = validateResourceId(campaign, "ad campaign");
    if (!idCheck.ok) return invalidArgs(idCheck.message);

    const direction = getStr(flags, "--direction") ?? (typeof payload.direction === "string" ? payload.direction : "");
    const backend = (getStr(flags, "--backend") ?? (typeof payload.backend === "string" ? payload.backend : "html")) as AdBackend;
    if (!["gemini", "higgsfield", "html", "figma"].includes(backend)) {
      return invalidArgs(`Invalid --backend '${backend}'. Valid: gemini, higgsfield, html, figma`);
    }
    const cc = rejectControlChars(direction, "direction");
    if (!cc.ok) return invalidArgs(cc.message);

    const placements = (getStr(flags, "--placement") ?? "1080x1080").split(",").map((s) => s.trim()).filter(Boolean);
    const refs = (getStr(flags, "--refs") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    for (const r of refs) {
      if (isEphemeralUrl(r)) {
        return err("EPHEMERAL_URL_REJECTED", `Refusing to store ephemeral signed reference URL: ${r}`, ["Use a canonical URL or local file."], 2);
      }
    }

    const assetArgs = (getStr(flags, "--brand-assets") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const lockedAssets: LockedAsset[] = [];
    for (const assetPath of assetArgs) {
      const check = assetPath.startsWith("/") ? { ok: true as const, path: resolve(assetPath) } : sandboxPath(cwd, assetPath);
      if (!check.ok) return invalidArgs(`Invalid brand asset path '${assetPath}': ${check.message}`);
      if (!(await Bun.file(check.path).exists())) return notFound(`brand asset: ${assetPath}`);
      lockedAssets.push({ path: assetPath, sha256: sha256(await readFile(check.path)) });
    }

    const confirmed = flags.get("--confirm-direction") === true || payload.confirmDirection === true;
    const now = new Date().toISOString();
    const pack: AdPack = {
      schemaVersion: 1,
      campaign,
      status: confirmed ? "direction-confirmed" : "awaiting-direction",
      direction,
      backend,
      placements,
      refs,
      lockedAssets,
      concepts: [],
      disclosures: [],
      legalApproval: "not-claimed",
      createdAt: now,
      updatedAt: now,
    };

    if (!dryRun) {
      const dir = adDir(cwd, campaign);
      await atomicWrite(join(dir, "ad-pack.json"), JSON.stringify(pack, null, 2) + "\n");
      await atomicWrite(
        join(dir, "direction.md"),
        `# Creative Direction: ${campaign}\n\n${direction || "[TO FILL OUT]"}\n\n- **Status:** ${pack.status}\n- **Backend:** ${backend}\n- **Placements:** ${placements.join(", ")}\n`,
      );
    }
    return ok({ campaign, status: pack.status, backend, lockedAssets, placements, legalApproval: "not-claimed", dryRun });
  }

  if (sub === "concept" && positional[1] === "add") {
    const campaign = positional[2];
    if (!campaign) return invalidArgs("Usage: mktg ad concept add <campaign> --id c1 --title <t> --angle-type proof --premise <p> --json");
    const pf = adPackPath(cwd, campaign);
    if (!(await Bun.file(pf).exists())) return notFound(`ad campaign: ${campaign}`);
    const pack = JSON.parse(await readFile(pf, "utf8")) as AdPack;

    const inputRes = gFlags.jsonInput ? parseJsonInput<Record<string, unknown>>(gFlags.jsonInput) : null;
    if (inputRes && !inputRes.ok) return invalidArgs(`Invalid --input JSON: ${inputRes.message}`);
    const payload = inputRes?.ok ? inputRes.data : {};

    const id = getStr(flags, "--id") ?? (typeof payload.id === "string" ? payload.id : `c${pack.concepts.length + 1}`);
    const idCheck = validateResourceId(id, "concept id");
    if (!idCheck.ok) return invalidArgs(idCheck.message);
    if (pack.concepts.some((c) => c.id === id)) return err("CONFLICT", `Concept '${id}' already exists in '${campaign}'`, [], 2);

    const angleType = (getStr(flags, "--angle-type") ?? (typeof payload.angleType === "string" ? payload.angleType : "proof")) as AngleType;
    if (!["problem", "proof", "contrast", "outcome", "identity", "mechanism"].includes(angleType)) {
      return invalidArgs(`Invalid --angle-type '${angleType}'`);
    }

    const concept: AdConcept = {
      id,
      title: getStr(flags, "--title") ?? String(payload.title ?? id),
      angleType,
      premise: getStr(flags, "--premise") ?? String(payload.premise ?? ""),
      motivation: getStr(flags, "--motivation") ?? String(payload.motivation ?? ""),
      visualIdea: getStr(flags, "--visual-idea") ?? String(payload.visualIdea ?? ""),
      headline: getStr(flags, "--headline") ?? String(payload.headline ?? ""),
      body: getStr(flags, "--body") ?? String(payload.body ?? ""),
      cta: getStr(flags, "--cta") ?? String(payload.cta ?? ""),
      caption: getStr(flags, "--caption") ?? String(payload.caption ?? ""),
      warnings: [],
    };

    const allCopy = `${concept.title} ${concept.premise} ${concept.visualIdea} ${concept.headline} ${concept.body} ${concept.cta} ${concept.caption}`;
    const cc = rejectControlChars(allCopy, "concept copy");
    if (!cc.ok) return invalidArgs(cc.message);
    if (allCopy.includes("\u2014")) return err("EM_DASH_ERROR", "Ad concept copy contains literal em dash (U+2014)", ["Remove em dashes from all copy fields."], 2);

    const claims = await loadClaimsBlacklist(cwd);
    for (const claim of claims) {
      if (allCopy.toLowerCase().includes(claim.toLowerCase())) {
        return err("CLAIMS_BLACKLIST", `Ad concept matches Claims Blacklist entry: "${claim}"`, ["Update copy to avoid blacklisted claims."], 2);
      }
    }

    const warnings: string[] = [];
    const newTokens = tokenize(`${concept.premise} ${concept.headline} ${concept.visualIdea}`);
    let maxJaccard = 0;
    for (const existing of pack.concepts) {
      const sim = jaccard(newTokens, tokenize(`${existing.premise} ${existing.headline} ${existing.visualIdea}`));
      if (sim > maxJaccard) maxJaccard = sim;
      if (sim > 0.65) {
        warnings.push(`High lexical overlap (Jaccard ${sim.toFixed(2)}) with concept '${existing.id}'; diversify angle instead of tweaking synonyms.`);
      }
    }

    // Check headline/body/CTA redundancy
    const hTok = tokenize(concept.headline);
    const bTok = tokenize(concept.body);
    const cTok = tokenize(concept.cta);
    if (hTok.size >= 3 && bTok.size >= 3 && jaccard(hTok, bTok) > 0.7) {
      warnings.push("Headline and body repeat >70% of tokens.");
    }
    if (hTok.size >= 2 && cTok.size >= 2 && jaccard(hTok, cTok) > 0.7) {
      warnings.push("Headline and CTA repeat >70% of tokens.");
    }

    if (countSentences(concept.caption) > 2) {
      warnings.push(`Caption has ${countSentences(concept.caption)} sentences (handoff max is 2).`);
    }

    concept.warnings = warnings;
    pack.concepts.push(concept);
    pack.updatedAt = new Date().toISOString();

    if (!dryRun) {
      await atomicWrite(pf, JSON.stringify(pack, null, 2) + "\n");
      const cDir = join(adDir(cwd, campaign), "concepts", id);
      await atomicWrite(join(cDir, "brief.md"), `# ${concept.title} (${concept.angleType})\n\n- **Premise:** ${concept.premise}\n- **Visual Idea:** ${concept.visualIdea}\n- **Headline:** ${concept.headline}\n- **CTA:** ${concept.cta}\n`);
      await atomicWrite(join(cDir, "prompt.json"), JSON.stringify({ backend: pack.backend, lockedAssets: pack.lockedAssets, concept }, null, 2) + "\n");
    }

    return ok({ campaign, conceptId: id, maxJaccard: Math.round(maxJaccard * 100) / 100, warnings, concept, dryRun });
  }

  if (sub === "render") {
    const campaign = positional[1];
    const onlyConcept = positional[2];
    if (!campaign) return invalidArgs("Usage: mktg ad render <campaign> [conceptId] [--backend gemini|higgsfield|html|figma] [--dry-run] --json");
    const pf = adPackPath(cwd, campaign);
    if (!(await Bun.file(pf).exists())) return notFound(`ad campaign: ${campaign}`);
    const pack = JSON.parse(await readFile(pf, "utf8")) as AdPack;
    if (pack.status !== "direction-confirmed" && flags.get("--force") !== true) {
      return err("DIRECTION_UNCONFIRMED", `Campaign '${campaign}' status is '${pack.status}'. Confirm direction before rendering.`, [`Re-init with --confirm-direction or pass --force`], 2);
    }

    const backend = (getStr(flags, "--backend") ?? pack.backend) as AdBackend;
    const targets = onlyConcept ? pack.concepts.filter((c) => c.id === onlyConcept) : pack.concepts;
    if (onlyConcept && targets.length === 0) return notFound(`concept '${onlyConcept}' in '${campaign}'`);

    const rendered: Array<{ id: string; backend: string; status: string; path?: string }> = [];
    const failed: Array<{ id: string; detail: string }> = [];

    for (const c of targets) {
      try {
        if (dryRun) {
          rendered.push({ id: c.id, backend, status: "dry-run" });
          continue;
        }
        if (backend === "figma") {
          rendered.push({ id: c.id, backend, status: "editable-handoff-required" });
          continue;
        }
        if (backend === "gemini" && !process.env.GEMINI_API_KEY) {
          failed.push({ id: c.id, detail: "GEMINI_API_KEY not set" });
          continue;
        }
        // Record render hook spec isolated per concept
        const outDir = join(adDir(cwd, campaign), "concepts", c.id);
        const specPath = join(outDir, "render-job.json");
        await atomicWrite(specPath, JSON.stringify({ backend, conceptId: c.id, lockedAssets: pack.lockedAssets, placements: pack.placements, generatedAt: new Date().toISOString() }, null, 2) + "\n");
        rendered.push({ id: c.id, backend, status: "queued", path: specPath });
      } catch (e) {
        failed.push({ id: c.id, detail: e instanceof Error ? e.message : String(e) });
      }
    }

    return ok({ campaign, backend, rendered, failed, partialFailure: failed.length > 0 && rendered.length > 0 });
  }

  if (sub === "check") {
    const campaign = positional[1];
    if (!campaign) return invalidArgs("Usage: mktg ad check <campaign> [--strict] --json");
    const pf = adPackPath(cwd, campaign);
    if (!(await Bun.file(pf).exists())) return notFound(`ad campaign: ${campaign}`);
    const pack = JSON.parse(await readFile(pf, "utf8")) as AdPack;
    const strict = flags.get("--strict") === true;
    const errors: string[] = [];
    const warnings: string[] = [];

    // Verify locked brand assets remain unmodified
    for (const la of pack.lockedAssets) {
      const full = la.path.startsWith("/") ? resolve(la.path) : resolve(cwd, la.path);
      if (!(await Bun.file(full).exists())) {
        errors.push(`Locked brand asset missing: ${la.path}`);
        continue;
      }
      const actual = sha256(await readFile(full));
      if (actual !== la.sha256) {
        errors.push(`Locked brand asset tampered (SHA-256 mismatch): ${la.path}`);
      }
    }

    const claims = await loadClaimsBlacklist(cwd);
    const assetChecks: Array<{ conceptId: string; path: string; width: number; height: number; matchesPlacement: boolean }> = [];

    for (const c of pack.concepts) {
      const text = `${c.title} ${c.premise} ${c.headline} ${c.body} ${c.cta} ${c.caption}`;
      if (text.includes("\u2014")) errors.push(`Concept '${c.id}' contains em dash (U+2014)`);
      for (const claim of claims) {
        if (text.toLowerCase().includes(claim.toLowerCase())) {
          errors.push(`Concept '${c.id}' matches Claims Blacklist: "${claim}"`);
        }
      }
      if (countSentences(c.caption) > 2) warnings.push(`Concept '${c.id}' caption exceeds 2 sentences`);
      if (c.outputPath) {
        const imgPath = c.outputPath.startsWith("/") ? resolve(c.outputPath) : resolve(cwd, c.outputPath);
        if (!(await Bun.file(imgPath).exists())) {
          errors.push(`Concept '${c.id}' output missing: ${c.outputPath}`);
          continue;
        }
        const dims = parseImageDimensions(await readFile(imgPath));
        if (!dims) {
          errors.push(`Concept '${c.id}' output is not a readable PNG/JPEG/WebP: ${c.outputPath}`);
          continue;
        }
        const targetSpec = PLACEMENT_SPECS[pack.placements[0] ?? "1080x1080"] ?? { width: 1080, height: 1080 };
        const expectedRatio = targetSpec.width / targetSpec.height;
        const actualRatio = dims.width / dims.height;
        const ratioDelta = Math.abs(actualRatio - expectedRatio) / expectedRatio;
        const matchesPlacement = dims.width >= targetSpec.width && dims.height >= targetSpec.height && ratioDelta <= 0.02;
        if (!matchesPlacement) {
          errors.push(`Concept '${c.id}' image ${dims.width}x${dims.height} does not meet ${targetSpec.width}x${targetSpec.height} (<=2% ratio tolerance)`);
        }
        assetChecks.push({ conceptId: c.id, path: c.outputPath, width: dims.width, height: dims.height, matchesPlacement });
      }
    }

    const failed = errors.length > 0 || (strict && warnings.length > 0);
    const report = {
      campaign,
      ok: !failed,
      legalApproval: "not-claimed",
      errors,
      warnings,
      assetChecks,
      manualQaChecklist: {
        photography: ["anatomy", "contact-points", "reflections", "skin-texture"],
        graphics: ["shape-hierarchy", "logo-exactness", "font-consistency"],
      },
    };
    if (failed) {
      return err("AD_CHECK_FAILED", `Ad check failed for '${campaign}'`, [...errors, ...warnings].slice(0, 8), 1);
    }
    return ok(report);
  }

  if (sub === "pack") {
    const campaign = positional[1];
    if (!campaign) return invalidArgs("Usage: mktg ad pack <campaign> [--out <dir>] --json");
    const pf = adPackPath(cwd, campaign);
    if (!(await Bun.file(pf).exists())) return notFound(`ad campaign: ${campaign}`);
    const pack = JSON.parse(await readFile(pf, "utf8")) as AdPack;
    const handoff = {
      campaign: pack.campaign,
      direction: pack.direction,
      status: pack.status,
      backend: pack.backend,
      placements: pack.placements,
      legalApproval: "not-claimed",
      disclosuresPending: pack.disclosures,
      lockedAssetCount: pack.lockedAssets.length,
      concepts: pack.concepts.map((c) => ({
        id: c.id,
        title: c.title,
        angleType: c.angleType,
        premise: c.premise,
        visualIdea: c.visualIdea,
        headline: c.headline,
        body: c.body,
        cta: c.cta,
        caption: c.caption,
        outputPath: c.outputPath ?? null,
        editableUrl: c.editableUrl ?? null,
        warnings: c.warnings,
      })),
    };
    const outArg = getStr(flags, "--out");
    if (outArg && !dryRun) {
      const outPath = outArg.startsWith("/") ? resolve(outArg) : resolve(cwd, outArg, "handoff.json");
      await atomicWrite(outPath, JSON.stringify(handoff, null, 2) + "\n");
    }
    return ok(handoff);
  }

  return invalidArgs("Usage: mktg ad <init|concept add|render|check|pack> [args] [--json]");
};
