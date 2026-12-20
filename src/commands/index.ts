// mktg index: Compiled local lookup index (.mktg/index.json) over brand/, refs, email, research, skills, and campaigns
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND_FILES, err, ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs } from "../core/errors";
import { isTemplateContent } from "../core/brand";
import { resolveManifest } from "../core/skills";

type IndexItemType = "brand" | "ref" | "email" | "research" | "skill" | "campaign";

type IndexItem = {
  id: string;
  type: IndexItemType;
  category: string;
  title: string;
  path: string;
  summary: string;
  sha256: string;
  freshness: "fresh" | "stale" | "template" | "retired" | "unknown";
  level?: string;
  tags: string[];
  epistemicCounts?: { documented: number; observed: number; inferred: number };
};

type CompiledIndex = {
  schemaVersion: 1;
  builtAt: string;
  rootHash: string;
  items: IndexItem[];
  summary: {
    total: number;
    staleBrandFiles: number;
    driftedRefs: number;
    brokenLocalTargets: number;
    byType: Record<IndexItemType, number>;
  };
};

export const schema: CommandSchema = {
  name: "index",
  description: "Build and query the local marketing index at .mktg/index.json",
  flags: [
    { name: "--check", type: "boolean", required: false, description: "Fail non-zero if .mktg/index.json is missing or stale vs disk hashes" },
    { name: "--type", type: "string", required: false, description: "Filter query by brand|ref|email|research|skill|campaign" },
    { name: "--category", type: "string", required: false, description: "Filter query by category" },
    { name: "--limit", type: "string", required: false, description: "Maximum results to return (default 20)" },
  ],
  positional: { name: "subcommand", description: "build (default) | query | status", required: false },
  subcommands: [
    { name: "build", description: "Compile .mktg/index.json from project files", flags: [{ name: "--check", type: "boolean", required: false, description: "Verify index freshness without rewriting" }], output: { rootHash: "string", summary: "object" }, examples: [{ args: "mktg index build --json", description: "Build local index" }] },
    { name: "query", description: "Keyword lookup across indexed marketing assets", flags: [], output: { matches: "Array<IndexItem>", readFull: "boolean" }, examples: [{ args: "mktg index query voice --type brand --json", description: "Query index" }] },
    { name: "status", description: "Compact index health snapshot", flags: [], output: { exists: "boolean", rootHash: "string", summary: "object" }, examples: [{ args: "mktg index status --json", description: "Check index health" }] },
  ],
  output: { rootHash: "string", summary: "object" },
  examples: [{ args: "mktg index status --json", description: "Inspect index status" }],
  vocabulary: ["index", "lookup", "search", "catalog", "brand index", "references index"],
};

const sha256 = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex");
const indexPath = (cwd: string) => join(cwd, ".mktg", "index.json");

function populateLevel(text: string, isTpl: boolean): string {
  if (isTpl || text.trim().length === 0) return "L0";
  const len = text.trim().length;
  const hasTags = /\[(Documented|Observed|Inferred)\]/i.test(text);
  if (len > 1500 && hasTags) return "L4";
  if (len > 800) return "L3";
  if (len > 250) return "L2";
  return "L1";
}

async function compileIndex(cwd: string): Promise<CompiledIndex> {
  const items: IndexItem[] = [];
  let staleBrandFiles = 0;
  let driftedRefs = 0;
  let brokenLocalTargets = 0;
  const now = Date.now();

  // 1. brand/*.md
  for (const name of BRAND_FILES) {
    const full = join(cwd, "brand", name);
    if (!(await Bun.file(full).exists())) continue;
    const text = await readFile(full, "utf8");
    const st = await stat(full);
    const ageDays = Math.floor((now - st.mtimeMs) / 86_400_000);
    const isTpl = isTemplateContent(name, text);
    const maxAge = name === "landscape.md" ? 14 : name === "keyword-plan.md" ? 90 : 30;
    const freshness: IndexItem["freshness"] = isTpl ? "template" : ageDays > maxAge ? "stale" : "fresh";
    if (freshness === "stale") staleBrandFiles++;
    const documented = (text.match(/\[Documented\]/gi) ?? []).length;
    const observed = (text.match(/\[Observed\]/gi) ?? []).length;
    const inferred = (text.match(/\[Inferred\]/gi) ?? []).length;
    items.push({
      id: `brand:${name}`,
      type: "brand",
      category: "brand-memory",
      title: name,
      path: `brand/${name}`,
      summary: text.split(/\r?\n/).find((l) => l.trim().startsWith("#"))?.replace(/^#+\s*/, "").trim() || name,
      sha256: sha256(text),
      freshness,
      level: populateLevel(text, isTpl),
      tags: ["brand", name.replace(/\.md$/, "")],
      epistemicCounts: { documented, observed, inferred },
    });
  }

  // 2. brand/references/index.json
  const refsIdxFile = join(cwd, "brand", "references", "index.json");
  if (await Bun.file(refsIdxFile).exists()) {
    try {
      const parsed = JSON.parse(await readFile(refsIdxFile, "utf8")) as {
        refs?: Array<{
          slug: string; title: string; category: string; sourceType: string; canonicalRef: string;
          cardFile: string; status: string; sha256: string; lastVerifiedAt?: string; staleAfterDays?: number;
          whenToUse?: string;
        }>;
      };
      for (const r of parsed.refs ?? []) {
        let freshness: IndexItem["freshness"] = r.status === "retired" ? "retired" : "fresh";
        if (r.status === "active") {
          const cardFull = join(cwd, r.cardFile);
          let targetHash = "";
          if (r.sourceType === "local-file") {
            const targetFull = join(cwd, r.canonicalRef);
            if (await Bun.file(targetFull).exists()) {
              targetHash = sha256(await readFile(targetFull));
            } else {
              brokenLocalTargets++;
              freshness = "stale";
            }
          }
          if (await Bun.file(cardFull).exists()) {
            const cardText = await readFile(cardFull, "utf8");
            const computed = sha256(`${cardText}||${targetHash}`);
            if (computed !== r.sha256) driftedRefs++;
          } else {
            driftedRefs++;
          }
          const ageDays = r.lastVerifiedAt ? Math.floor((now - Date.parse(r.lastVerifiedAt)) / 86_400_000) : 0;
          if (ageDays > (r.staleAfterDays ?? 90)) freshness = "stale";
        }
        items.push({
          id: `ref:${r.slug}`,
          type: "ref",
          category: r.category,
          title: r.title,
          path: r.cardFile,
          summary: r.whenToUse || r.canonicalRef,
          sha256: r.sha256,
          freshness,
          tags: ["ref", r.category, r.slug],
        });
      }
    } catch { /* ignore invalid refs index */ }
  }

  // 3. brand/email-templates/
  const emailRoot = join(cwd, "brand", "email-templates");
  try {
    const dirs = await readdir(emailRoot, { withFileTypes: true });
    for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
      if (!d.isDirectory()) continue;
      const mf = join(emailRoot, d.name, "manifest.json");
      if (!(await Bun.file(mf).exists())) continue;
      const raw = await readFile(mf, "utf8");
      const m = JSON.parse(raw) as { latestVersion?: number; versions?: Array<{ sha256?: string }> };
      items.push({
        id: `email:${d.name}`,
        type: "email",
        category: "assets-templates",
        title: d.name,
        path: `brand/email-templates/${d.name}/manifest.json`,
        summary: `Email template v${m.latestVersion ?? 0}`,
        sha256: m.versions?.[m.versions.length - 1]?.sha256 ?? sha256(raw),
        freshness: "fresh",
        tags: ["email", "template", d.name],
      });
    }
  } catch { /* none */ }

  // 4. brand/research/
  const researchRoot = join(cwd, "brand", "research");
  try {
    const dirs = await readdir(researchRoot, { withFileTypes: true });
    for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
      if (!d.isDirectory()) continue;
      const ep = join(researchRoot, d.name, "evidence-pack.json");
      if (!(await Bun.file(ep).exists())) continue;
      const raw = await readFile(ep, "utf8");
      const p = JSON.parse(raw) as { question?: string; depth?: string };
      items.push({
        id: `research:${d.name}`,
        type: "research",
        category: "audience-market",
        title: d.name,
        path: `brand/research/${d.name}/evidence-pack.md`,
        summary: p.question ?? `Research pack (${p.depth ?? "focused"})`,
        sha256: sha256(raw),
        freshness: "fresh",
        tags: ["research", d.name, p.depth ?? "focused"],
      });
    }
  } catch { /* none */ }

  // 5. brand/campaigns/
  const campRoot = join(cwd, "brand", "campaigns");
  try {
    const entries = await readdir(campRoot, { withFileTypes: true });
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(campRoot, e.name);
      if (e.isDirectory()) {
        items.push({
          id: `campaign:${e.name}`,
          type: "campaign",
          category: "planning-ops",
          title: e.name,
          path: `brand/campaigns/${e.name}`,
          summary: `Campaign directory ${e.name}`,
          sha256: sha256(e.name),
          freshness: "fresh",
          tags: ["campaign", e.name],
        });
      } else if (e.isFile() && e.name.endsWith(".md")) {
        const text = await readFile(p, "utf8");
        items.push({
          id: `campaign:${e.name}`,
          type: "campaign",
          category: "planning-ops",
          title: e.name,
          path: `brand/campaigns/${e.name}`,
          summary: text.split(/\r?\n/)[0]?.replace(/^#+\s*/, "") ?? e.name,
          sha256: sha256(text),
          freshness: "fresh",
          tags: ["campaign", e.name.replace(/\.md$/, "")],
        });
      }
    }
  } catch { /* none */ }

  // 6. skills/
  try {
    const manifest = await resolveManifest(cwd);
    for (const [name, entry] of Object.entries(manifest.skills).sort(([a], [b]) => a.localeCompare(b))) {
      items.push({
        id: `skill:${name}`,
        type: "skill",
        category: entry.category ?? "skill",
        title: name,
        path: `skills/${name}/SKILL.md`,
        summary: `reads:[${entry.reads.join(",")}] writes:[${entry.writes.join(",")}]`,
        sha256: sha256(JSON.stringify(entry)),
        freshness: "fresh",
        tags: ["skill", name, entry.category ?? "", ...entry.reads, ...entry.writes].filter(Boolean),
      });
    }
  } catch { /* skip if no manifest */ }

  const byType: Record<IndexItemType, number> = { brand: 0, ref: 0, email: 0, research: 0, skill: 0, campaign: 0 };
  for (const item of items) byType[item.type]++;

  const rootHash = sha256(items.map((i) => `${i.id}:${i.sha256}:${i.freshness}`).join("\n"));

  return {
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    rootHash,
    items,
    summary: {
      total: items.length,
      staleBrandFiles,
      driftedRefs,
      brokenLocalTargets,
      byType,
    },
  };
}

async function writeIndex(cwd: string, idx: CompiledIndex): Promise<void> {
  const path = indexPath(cwd);
  await mkdir(join(cwd, ".mktg"), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(idx, null, 2) + "\n", "utf8");
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

async function loadExistingIndex(cwd: string): Promise<CompiledIndex | null> {
  const path = indexPath(cwd);
  if (!(await Bun.file(path).exists())) return null;
  try {
    return JSON.parse(await readFile(path, "utf8")) as CompiledIndex;
  } catch {
    return null;
  }
}

export const handler: CommandHandler = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  let check = false;
  let typeFilter: string | undefined;
  let categoryFilter: string | undefined;
  let limit = 20;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--check") { check = true; continue; }
    if (a === "--type" && args[i + 1]) { typeFilter = args[++i]; continue; }
    if (a.startsWith("--type=")) { typeFilter = a.slice(7); continue; }
    if (a === "--category" && args[i + 1]) { categoryFilter = args[++i]; continue; }
    if (a.startsWith("--category=")) { categoryFilter = a.slice(11); continue; }
    if (a === "--limit" && args[i + 1]) { limit = Math.max(1, Number(args[++i]) || 20); continue; }
    if (a.startsWith("--limit=")) { limit = Math.max(1, Number(a.slice(8)) || 20); continue; }
    if (!a.startsWith("--")) positional.push(a);
  }

  const sub = positional[0] ?? "build";

  if (sub === "build") {
    const compiled = await compileIndex(flags.cwd);
    if (check) {
      const existing = await loadExistingIndex(flags.cwd);
      if (!existing) return err("INDEX_STALE", ".mktg/index.json does not exist", ["Run: mktg index build"], 1);
      if (existing.rootHash !== compiled.rootHash) {
        return err("INDEX_STALE", `.mktg/index.json is stale (indexed=${existing.rootHash.slice(0, 12)}, current=${compiled.rootHash.slice(0, 12)})`, ["Run: mktg index build"], 1);
      }
      return ok({ upToDate: true, rootHash: compiled.rootHash, summary: compiled.summary });
    }
    await writeIndex(flags.cwd, compiled);
    return ok({ path: ".mktg/index.json", builtAt: compiled.builtAt, rootHash: compiled.rootHash, summary: compiled.summary });
  }

  if (sub === "status") {
    const existing = await loadExistingIndex(flags.cwd);
    if (!existing) {
      return ok({ exists: false, rootHash: null, builtAt: null, summary: null });
    }
    const fresh = await compileIndex(flags.cwd);
    return ok({
      exists: true,
      upToDate: existing.rootHash === fresh.rootHash,
      builtAt: existing.builtAt,
      rootHash: existing.rootHash,
      summary: fresh.summary,
    });
  }

  if (sub === "query") {
    const term = positional.slice(1).join(" ").trim().toLowerCase();
    if (!term) return invalidArgs("Usage: mktg index query <term> [--type brand|ref|email|research|skill|campaign] [--json]");
    const compiled = await compileIndex(flags.cwd);
    const existing = await loadExistingIndex(flags.cwd);
    if (!existing || existing.rootHash !== compiled.rootHash) {
      await writeIndex(flags.cwd, compiled);
    }

    const words = term.split(/\s+/).filter(Boolean);
    const matches = compiled.items
      .filter((item) => (!typeFilter || item.type === typeFilter) && (!categoryFilter || item.category === categoryFilter))
      .map((item) => {
        const hay = `${item.title} ${item.path} ${item.summary} ${item.category} ${item.tags.join(" ")}`.toLowerCase();
        const score = words.reduce((s, w) => s + (hay.includes(w) ? (item.title.toLowerCase().includes(w) ? 3 : 1) : 0), 0);
        return { item, score };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.item.path.localeCompare(b.item.path))
      .slice(0, limit)
      .map((r) => ({ ...r.item, readFull: true }));

    return ok({ query: term, count: matches.length, matches, readFull: true });
  }

  return invalidArgs(`Unknown index subcommand: ${sub}`, ["Usage: mktg index <build|query|status> [args] --json"]);
};
