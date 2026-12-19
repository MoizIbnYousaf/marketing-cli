// mktg email — Immutable versioned HTML email templates under brand/email-templates/
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ok, type CommandHandler, type CommandSchema, type CommandResult, type GlobalFlags } from "../types";
import { invalidArgs, notFound, validateResourceId } from "../core/errors";

export const schema: CommandSchema = {
  name: "email",
  description: "Manage versioned HTML email templates under brand/email-templates/ and run static QA checks",
  flags: [
    { name: "--file", type: "string", required: false, description: "HTML source file path for new/save" },
    { name: "--expected-version", type: "string", required: false, description: "Optimistic concurrency version check" },
  ],
  positional: { name: "subcommand", description: "new | save | list | versions | preview", required: true },
  subcommands: [
    { name: "list", description: "List saved email templates", flags: [], output: {}, examples: [{ args: "mktg email list --json", description: "List templates" }] },
    { name: "new", description: "Create v001 snapshot of an email template", flags: [], output: {}, examples: [{ args: "mktg email new launch --file draft.html --json", description: "Create template" }] },
    { name: "save", description: "Save next immutable version snapshot", flags: [], output: {}, examples: [{ args: "mktg email save launch --file v2.html --expected-version 1 --json", description: "Save next version" }] },
    { name: "versions", description: "List immutable versions for a template", flags: [], output: {}, examples: [{ args: "mktg email versions launch --json", description: "List versions" }] },
    { name: "preview", description: "Run static HTML email QA (alt text, empty href, em dashes, unfilled tokens)", flags: [], output: {}, examples: [{ args: "mktg email preview draft.html --json", description: "Check email HTML" }] },
  ],
  output: {},
  examples: [
    { args: "mktg email list --json", description: "List email templates" },
    { args: "mktg email preview draft.html --json", description: "Static QA check on email HTML" },
  ],
  vocabulary: ["email template", "email preview", "email versions", "html email qa"],
};

interface TemplateManifest {
  slug: string;
  latestVersion: number;
  versions: Array<{ version: number; file: string; sha256: string; savedAt: string }>;
}

const templatesRoot = (cwd: string) => join(cwd, "brand", "email-templates");

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf-8").digest("hex");
}

function inspectEmailHtml(html: string) {
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = imgs.filter((tag) => !/\balt\s*=\s*["'][^"']*["']/i.test(tag)).length;
  const emptyHref = (html.match(/href\s*=\s*["']\s*#?\s*["']/gi) ?? []).length;
  const emDashes = (html.match(/\u2014/g) ?? []).length;
  const tokens = Array.from(new Set(html.match(/\[(?:TO FILL OUT|NEED)[^\]]*\]|\{\{[^}]+\}\}/gi) ?? []));
  return {
    layoutNote: "Static HTML QA approximation only; does not certify Gmail/Outlook rendering.",
    imgCount: imgs.length,
    missingAlt,
    emptyHref,
    emDashes,
    unresolvedTokens: tokens,
    ok: missingAlt === 0 && emptyHref === 0 && emDashes === 0 && tokens.length === 0,
  };
}

export const handler: CommandHandler = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult> => {
  let filePath: string | undefined;
  let expectedVersion: number | undefined;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--file" && args[i + 1]) { filePath = args[++i]; continue; }
    if (a.startsWith("--file=")) { filePath = a.slice(7); continue; }
    if (a === "--expected-version" && args[i + 1]) { expectedVersion = Number(args[++i]); continue; }
    if (a.startsWith("--expected-version=")) { expectedVersion = Number(a.slice(19)); continue; }
    if (!a.startsWith("--")) positional.push(a);
  }

  const sub = positional[0];
  const root = templatesRoot(flags.cwd);

  if (sub === "list") {
    try {
      const dirs = await readdir(root, { withFileTypes: true });
      const items = [];
      for (const d of dirs) {
        if (!d.isDirectory()) continue;
        const mf = join(root, d.name, "manifest.json");
        if (await Bun.file(mf).exists()) {
          items.push(JSON.parse(await readFile(mf, "utf-8")) as TemplateManifest);
        }
      }
      return ok({ templates: items });
    } catch {
      return ok({ templates: [] });
    }
  }

  if (sub === "preview") {
    const target = filePath ?? positional[1];
    if (!target) return invalidArgs("Usage: mktg email preview <file|slug> --json");
    const candidate = target.startsWith("/") ? target : join(flags.cwd, target);
    let html: string;
    let source = candidate;
    if (await Bun.file(candidate).exists()) {
      html = await readFile(candidate, "utf-8");
    } else {
      const mf = join(root, target, "manifest.json");
      if (!(await Bun.file(mf).exists())) return notFound(`email file or template: ${target}`);
      const manifest = JSON.parse(await readFile(mf, "utf-8")) as TemplateManifest;
      const latest = manifest.versions[manifest.versions.length - 1];
      if (!latest) return notFound(`versions for template: ${target}`);
      source = join(root, target, latest.file);
      html = await readFile(source, "utf-8");
    }
    return ok({ source, ...inspectEmailHtml(html) });
  }

  if (sub === "versions") {
    const slug = positional[1];
    if (!slug) return invalidArgs("Usage: mktg email versions <slug> --json");
    const mf = join(root, slug, "manifest.json");
    if (!(await Bun.file(mf).exists())) return notFound(`email template: ${slug}`);
    return ok(JSON.parse(await readFile(mf, "utf-8")));
  }

  if (sub === "new" || sub === "save") {
    const slug = positional[1];
    if (!slug) return invalidArgs(`Usage: mktg email ${sub} <slug> --file <path> --json`);
    const idCheck = validateResourceId(slug, "email template");
    if (!idCheck.ok) return invalidArgs(idCheck.message);
    if (!filePath) return invalidArgs(`Missing --file for 'mktg email ${sub}'`);
    const srcPath = filePath.startsWith("/") ? filePath : join(flags.cwd, filePath);
    if (!(await Bun.file(srcPath).exists())) return notFound(`email source file: ${filePath}`);
    const html = await readFile(srcPath, "utf-8");
    const dir = join(root, slug);
    const mf = join(dir, "manifest.json");

    let manifest: TemplateManifest;
    if (await Bun.file(mf).exists()) {
      if (sub === "new") return invalidArgs(`Template '${slug}' already exists. Use 'mktg email save ${slug}'.`);
      manifest = JSON.parse(await readFile(mf, "utf-8")) as TemplateManifest;
      if (expectedVersion !== undefined && manifest.latestVersion !== expectedVersion) {
        return invalidArgs(`Version conflict: expected ${expectedVersion}, latest is ${manifest.latestVersion}`);
      }
    } else {
      manifest = { slug, latestVersion: 0, versions: [] };
    }

    const nextVer = manifest.latestVersion + 1;
    const versionFile = `v${String(nextVer).padStart(3, "0")}.html`;
    if (!flags.dryRun) {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, versionFile), html, "utf-8");
      manifest.latestVersion = nextVer;
      manifest.versions.push({ version: nextVer, file: versionFile, sha256: sha256(html), savedAt: new Date().toISOString() });
      await writeFile(mf, JSON.stringify(manifest, null, 2) + "\n", "utf-8");
    }
    return ok({ slug, version: nextVer, file: versionFile, dryRun: flags.dryRun, qa: inspectEmailHtml(html) });
  }

  return invalidArgs("Usage: mktg email <new|save|list|versions|preview> [args] [--json]");
};
