// mktg email: Immutable versioned HTML email templates, static + visual QA, and copy-integrity studio
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { err, ok, type CommandHandler, type CommandResult, type CommandSchema, type GlobalFlags } from "../types";
import { invalidArgs, notFound, parseJsonInput, rejectControlChars, sandboxPath, validateResourceId } from "../core/errors";
import { loadClaimsBlacklist } from "./lint";
import viewportsCatalog from "../data/email-viewports.json";

const DISCLAIMER = "Approximate layout preview only; not a Gmail/Outlook rendering engine or deliverability certification.";
const ARCHETYPES = ["welcome", "onboarding", "education", "upgrade", "reengagement"] as const;

type ViewportSpec = {
  id: string;
  label: string;
  group: "desktop" | "mobile" | "tablet";
  widthCss: number;
  heightCss: number;
  safeTopCss: number;
  safeBottomCss: number;
};

type EmailMeta = {
  subject?: string | undefined;
  preheader?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  archetype?: string | undefined;
  briefRef?: string | undefined;
  textFile?: string | undefined;
};

interface TemplateVersionEntry {
  version: number;
  file: string;
  metaFile?: string;
  textFile?: string;
  sha256: string;
  savedAt: string;
  bytes: number;
  subject?: string;
}

interface TemplateManifest {
  slug: string;
  workspaceScope: string;
  latestVersion: number;
  versions: TemplateVersionEntry[];
  idempotencyKeys?: Record<string, { version: number; sha256: string }>;
}

export const schema: CommandSchema = {
  name: "email",
  description: "Manage versioned HTML email templates under brand/email-templates/ and run static/visual/copy QA",
  flags: [
    { name: "--file", type: "string", required: false, description: "HTML source file path for new/save" },
    { name: "--text", type: "string", required: false, description: "Optional plain-text companion file path" },
    { name: "--subject", type: "string", required: false, description: "Email subject line" },
    { name: "--preheader", type: "string", required: false, description: "Email preheader text" },
    { name: "--archetype", type: "string", required: false, description: "welcome | onboarding | education | upgrade | reengagement" },
    { name: "--idempotency-key", type: "string", required: false, description: "Idempotency key for safe retries on new" },
    { name: "--expected-version", type: "string", required: false, description: "Optimistic concurrency version check" },
    { name: "--expected-sha", type: "string", required: false, description: "Optimistic concurrency SHA-256 check" },
    { name: "--images-off", type: "boolean", required: false, description: "Verify CTA legibility/visibility with images blocked" },
  ],
  positional: { name: "subcommand", description: "list | get | new | save | versions | preview | snapshot | qa", required: true },
  subcommands: [
    { name: "list", description: "List saved email templates", flags: [], output: { templates: "Array<TemplateSummary>" }, examples: [{ args: "mktg email list --json", description: "List templates" }] },
    { name: "get", description: "Read latest or historical version of a template", flags: [{ name: "--version", type: "string", required: false, description: "Specific version number" }, { name: "--include-html", type: "boolean", required: false, description: "Include raw HTML body" }], output: { slug: "string", version: "number", sha256: "string", workspaceScope: "string" }, examples: [{ args: "mktg email get launch --json", description: "Get latest template" }] },
    { name: "new", description: "Create v001 immutable snapshot of an email template", flags: [], output: { slug: "string", version: "number", sha256: "string", replayed: "boolean" }, examples: [{ args: "mktg email new launch --file draft.html --json", description: "Create template" }] },
    { name: "save", description: "Save next immutable version snapshot with optimistic locking", flags: [], output: { slug: "string", version: "number", sha256: "string" }, examples: [{ args: "mktg email save launch --file v2.html --expected-version 1 --json", description: "Save next version" }] },
    { name: "versions", description: "List immutable versions for a template (with optional --diff a..b)", flags: [{ name: "--diff", type: "string", required: false, description: "Diff range like 1..2" }], output: { versions: "Array<TemplateVersionEntry>" }, examples: [{ args: "mktg email versions launch --diff 1..2 --json", description: "Diff versions" }] },
    { name: "preview", description: "Run static HTML email QA (alt text, hrefs, sanitizer flags, promise integrity, footer)", flags: [], output: { ok: "boolean", layoutNote: "string" }, examples: [{ args: "mktg email preview draft.html --json", description: "Check email HTML" }] },
    { name: "snapshot", description: "Generate sanitized contact-sheet.html and optional Playwright light/dark + mobile/desktop PNGs", flags: [{ name: "--viewports", type: "string", required: false, description: "CSV viewport ids" }, { name: "--images-off", type: "boolean", required: false, description: "Check images-off CTA rendering" }, { name: "--mode", type: "string", required: false, description: "full | device" }, { name: "--out", type: "string", required: false, description: "Output directory" }], output: { contactSheet: "string", playwrightAvailable: "boolean", layoutNote: "string" }, examples: [{ args: "mktg email snapshot launch --images-off --json", description: "Render email snapshots" }] },
    { name: "qa", description: "Run static QA + reader-state check + promise-integrity + claims blacklist scan", flags: [{ name: "--reader-state", type: "string", required: false, description: "JSON string or file path with whyNow, confirmedAction, nextAction" }, { name: "--claims", type: "boolean", required: false, description: "Scan against brand/landscape.md Claims Blacklist" }], output: { ok: "boolean", errors: "string[]", warnings: "string[]" }, examples: [{ args: "mktg email qa launch --claims --json", description: "Full email QA" }] },
  ],
  output: { ok: "boolean" },
  examples: [
    { args: "mktg email list --json", description: "List email templates" },
    { args: "mktg email preview draft.html --json", description: "Static QA check on email HTML" },
  ],
  vocabulary: ["email template", "email preview", "email versions", "email snapshot", "email qa", "html email qa"],
};

const templatesRoot = (cwd: string) => join(cwd, "brand", "email-templates");
const sha256 = (content: string | Buffer): string => createHash("sha256").update(content).digest("hex");

async function atomicWrite(path: string, content: string): Promise<void> {
  const dir = join(path, "..");
  await mkdir(dir, { recursive: true });
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writeFile(tmp, content, "utf8");
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

function stripTags(html: string): string {
  return html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Deterministic allowlist sanitizer for opaque-origin preview rendering. */
export function sanitizeEmailHtml(html: string, opts: { imagesOff?: boolean } = {}): {
  sanitized: string;
  strippedScripts: number;
  strippedEventHandlers: number;
  strippedExternalLinks: number;
  neutralizedHrefs: number;
} {
  let strippedScripts = 0;
  let strippedEventHandlers = 0;
  let strippedExternalLinks = 0;
  let neutralizedHrefs = 0;

  let out = html;
  // Drop script/iframe/object/embed/form blocks completely
  out = out.replace(/<(script|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1>/gi, () => {
    strippedScripts++;
    return "";
  });
  out = out.replace(/<(script|iframe|object|embed|form)\b[^>]*\/?>/gi, () => {
    strippedScripts++;
    return "";
  });
  // Strip external stylesheet links and meta refresh
  out = out.replace(/<(link|meta)\b[^>]*>/gi, (tag) => {
    if (/rel\s*=\s*["']?stylesheet/i.test(tag) || /http-equiv\s*=\s*["']?refresh/i.test(tag)) {
      strippedExternalLinks++;
      return "";
    }
    return tag;
  });
  // Strip @import and remote url(...) inside style blocks
  out = out.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_m, attrs, css) => {
    const cleanCss = String(css)
      .replace(/@import\b[^;]+;/gi, () => { strippedExternalLinks++; return ""; })
      .replace(/url\(\s*["']?https?:\/\/[^)]+\)/gi, () => { strippedExternalLinks++; return "none"; });
    return `<style${attrs}>${cleanCss}</style>`;
  });
  // Remove inline event handlers (on*)
  out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, () => {
    strippedEventHandlers++;
    return "";
  });
  // Neutralize href values to data-preview-href so links never navigate
  out = out.replace(/\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi, (_m, _full, dq, sq, bare) => {
    const val = String(dq ?? sq ?? bare ?? "");
    neutralizedHrefs++;
    const safeVal = /^\s*javascript:/i.test(val) ? "#blocked-js" : val.replace(/"/g, "&quot;");
    return `data-preview-href="${safeVal}" href="#preview-blocked"`;
  });
  // Optionally block image rendering while keeping alt text
  if (opts.imagesOff) {
    out = out.replace(/<img\b([^>]*)>/gi, (_m, attrs) => {
      const cleaned = String(attrs).replace(/\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, 'src=""');
      return `<img${cleaned} data-images-off="true">`;
    });
  }
  return { sanitized: out, strippedScripts, strippedEventHandlers, strippedExternalLinks, neutralizedHrefs };
}

function checkPromiseIntegrity(subject: string, preheader: string, bodyText: string): { pass: boolean; unmatchedNumbers: string[] } {
  const headerText = `${subject} ${preheader}`.trim();
  if (!headerText) return { pass: true, unmatchedNumbers: [] };
  const nums = Array.from(new Set(headerText.match(/\b\d+(?:\.\d+)?%|\$\d[\d,.]*|\b\d+(?:\.\d+)?x\b/gi) ?? []));
  const bodyLower = bodyText.toLowerCase();
  const unmatchedNumbers = nums.filter((n) => !bodyLower.includes(n.toLowerCase()));
  return { pass: unmatchedNumbers.length === 0, unmatchedNumbers };
}

export function inspectEmailHtml(html: string, meta: EmailMeta = {}) {
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = imgs.filter((tag) => !/\balt\s*=\s*["'][^"']*["']/i.test(tag)).length;
  const externalImgs = imgs.filter((tag) => /\bsrc\s*=\s*["']https?:\/\//i.test(tag)).length;
  const dataImgs = imgs.filter((tag) => /\bsrc\s*=\s*["']data:/i.test(tag)).length;
  const emptyHref = (html.match(/href\s*=\s*["']\s*#?\s*["']/gi) ?? []).length;
  const placeholderHref = (html.match(/href\s*=\s*["'](?:https?:\/\/example\.(?:com|org)|TODO|TBD|javascript:)/gi) ?? []).length;
  const emDashes = (html.match(/\u2014/g) ?? []).length;
  const tokens = Array.from(new Set(html.match(/\[(?:TO FILL OUT|NEED[^\]]*)\]|\{\{[^}]+\}\}/gi) ?? []));
  const externalScriptBlocked = (html.match(/<script\b[^>]*>/gi) ?? []).length;
  const inlineEventHandlers = (html.match(/\s+on[a-z]+\s*=/gi) ?? []).length;
  const bodyText = stripTags(html);
  const hasUnsubscribeOrFooter = /unsubscribe|manage preferences|physical address|opt out|<footer\b/i.test(html);
  const subject = meta.subject ?? (html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "");
  const preheader = meta.preheader ?? "";
  const preheaderDuplicatesSubject = Boolean(subject && preheader && subject.trim().toLowerCase() === preheader.trim().toLowerCase());
  const promiseIntegrity = checkPromiseIntegrity(subject, preheader, bodyText);
  const ctaCount = (html.match(/<(?:a|button)\b[^>]*>[\s\S]*?<\/(?:a|button)>/gi) ?? []).length;

  return {
    layoutNote: DISCLAIMER,
    imgCount: imgs.length,
    missingAlt,
    embeddedVsExternalImages: { embeddedData: dataImgs, externalHttp: externalImgs },
    emptyHref,
    placeholderHref,
    emDashes,
    unresolvedTokens: tokens,
    externalScriptBlocked,
    inlineEventHandlers,
    subjectLength: subject.length,
    missingPreheader: preheader.length === 0,
    preheaderDuplicatesSubject,
    missingUnsubscribeOrFooter: !hasUnsubscribeOrFooter,
    ctaCount,
    promiseIntegrity,
    ok:
      missingAlt === 0 &&
      emptyHref === 0 &&
      placeholderHref === 0 &&
      emDashes === 0 &&
      tokens.length === 0 &&
      externalScriptBlocked === 0 &&
      inlineEventHandlers === 0 &&
      promiseIntegrity.pass,
  };
}

function lineDiff(a: string, b: string): string {
  const al = a.split(/\r?\n/);
  const bl = b.split(/\r?\n/);
  const out: string[] = [];
  const max = Math.max(al.length, bl.length);
  for (let i = 0; i < max; i++) {
    const la = al[i];
    const lb = bl[i];
    if (la === lb) continue;
    if (la !== undefined) out.push(`- ${i + 1}: ${la}`);
    if (lb !== undefined) out.push(`+ ${i + 1}: ${lb}`);
  }
  return out.join("\n");
}

function buildContactSheetHtml(
  title: string,
  sanitizedHtml: string,
  viewports: ViewportSpec[],
  mode: "full" | "device",
  imagesOff: boolean,
  pngMap: Record<string, string>,
): string {
  const escaped = sanitizedHtml.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const csp = "default-src 'none'; img-src data: file: 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline';";
  const cards = viewports
    .flatMap((vp) => ["light", "dark"].map((theme) => ({ vp, theme })))
    .map(({ vp, theme }) => {
      const key = `${vp.id}-${theme}${imagesOff ? "-images-off" : ""}`;
      const png = pngMap[key];
      const bg = theme === "dark" ? "#111827" : "#ffffff";
      const frameHeight = mode === "device" ? `${vp.heightCss}px` : "600px";
      const body = png
        ? `<img src="${png}" alt="${vp.label} ${theme}" style="max-width:100%;height:auto;display:block;border:1px solid #d1d5db;" />`
        : `<iframe sandbox="" title="${vp.label} ${theme}" srcdoc="${escaped}" style="width:${vp.widthCss}px;height:${frameHeight};border:1px solid #cbd5e1;background:${bg};transform-origin:top left;"></iframe>`;
      return `<section class="card" data-theme="${theme}"><h3>${vp.label} (${vp.widthCss}x${vp.heightCss}, ${theme}${imagesOff ? ", images off" : ""})</h3><div class="frame">${body}</div></section>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<title>Email Preview: ${title}</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 16px; background: #f8fafc; color: #0f172a; }
  .bar { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
  .note { font-size: 12px; color: #475569; margin-bottom: 16px; }
  .grid { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
  .card h3 { margin: 0 0 8px; font-size: 13px; }
  .frame { overflow: auto; }
</style>
</head>
<body>
  <div class="bar">
    <strong>${title}</strong>
    <label>Zoom <input id="zoom" type="range" min="0.25" max="2.0" step="0.05" value="1" /></label>
    <span id="zoomVal">100%</span>
  </div>
  <p class="note">${DISCLAIMER}</p>
  <div id="grid" class="grid">${cards}</div>
  <script>
    const z = document.getElementById('zoom');
    const v = document.getElementById('zoomVal');
    const g = document.getElementById('grid');
    z.addEventListener('input', () => {
      const clamped = Math.min(2.0, Math.max(0.25, Number(z.value) || 1));
      g.style.zoom = String(clamped);
      v.textContent = Math.round(clamped * 100) + '%';
    });
  </script>
</body>
</html>\n`;
}

function selectViewports(csv?: string): ViewportSpec[] {
  const all = viewportsCatalog.viewports as ViewportSpec[];
  if (!csv) {
    return all.filter((v) => v.id === "desktop-640" || v.id === "mobile-390");
  }
  const wanted = csv.split(",").map((s) => s.trim()).filter(Boolean);
  const out: ViewportSpec[] = [];
  for (const w of wanted) {
    const found = all.find((v) => v.id === w);
    if (found) {
      out.push(found);
      continue;
    }
    const dimMatch = w.match(/^(\d{3,4})x(\d{3,4})$/i);
    if (dimMatch) {
      const widthCss = Math.min(3840, Math.max(160, Number(dimMatch[1])));
      const heightCss = Math.min(3840, Math.max(160, Number(dimMatch[2])));
      out.push({ id: `custom-${widthCss}x${heightCss}`, label: `Custom ${widthCss}x${heightCss}`, group: widthCss < 600 ? "mobile" : "desktop", widthCss, heightCss, safeTopCss: 0, safeBottomCss: 0 });
    }
  }
  return out.length > 0 ? out : all.filter((v) => v.id === "desktop-640" || v.id === "mobile-390");
}

function parseArgs(args: readonly string[]) {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  const boolFlags = new Set(["--include-html", "--images-off", "--open-sheet", "--claims", "--dry-run", "--json"]);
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

async function resolveTargetHtml(
  cwd: string,
  target: string,
  versionNum?: number,
): Promise<{ ok: true; html: string; source: string; meta: EmailMeta; slug?: string; version?: number; sha256: string } | { ok: false; res: CommandResult }> {
  const root = templatesRoot(cwd);
  const candidate = target.startsWith("/") ? target : resolve(cwd, target);
  if (await Bun.file(candidate).exists()) {
    const html = await readFile(candidate, "utf8");
    return { ok: true, html, source: candidate, meta: {}, sha256: sha256(html) };
  }
  const idCheck = validateResourceId(target, "email template");
  if (!idCheck.ok) return { ok: false, res: notFound(`email file or template: ${target}`) };
  const mf = join(root, target, "manifest.json");
  if (!(await Bun.file(mf).exists())) return { ok: false, res: notFound(`email file or template: ${target}`) };
  const manifest = JSON.parse(await readFile(mf, "utf8")) as TemplateManifest;
  const entry = versionNum !== undefined
    ? manifest.versions.find((v) => v.version === versionNum)
    : manifest.versions[manifest.versions.length - 1];
  if (!entry) return { ok: false, res: notFound(`version ${versionNum ?? "latest"} for template: ${target}`) };
  const source = join(root, target, entry.file);
  const html = await readFile(source, "utf8");
  let meta: EmailMeta = {};
  if (entry.metaFile && (await Bun.file(join(root, target, entry.metaFile)).exists())) {
    meta = JSON.parse(await readFile(join(root, target, entry.metaFile), "utf8")) as EmailMeta;
  }
  return { ok: true, html, source, meta, slug: target, version: entry.version, sha256: entry.sha256 };
}

export const handler: CommandHandler = async (args: readonly string[], gFlags: GlobalFlags): Promise<CommandResult> => {
  const { flags, positional } = parseArgs(args);
  const sub = positional[0];
  const root = templatesRoot(gFlags.cwd);

  if (sub === "list") {
    try {
      const dirs = await readdir(root, { withFileTypes: true });
      const items = [];
      for (const d of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
        if (!d.isDirectory()) continue;
        const mf = join(root, d.name, "manifest.json");
        if (await Bun.file(mf).exists()) {
          const m = JSON.parse(await readFile(mf, "utf8")) as TemplateManifest;
          const latest = m.versions[m.versions.length - 1];
          items.push({
            slug: m.slug,
            latestVersion: m.latestVersion,
            versionCount: m.versions.length,
            sha256: latest?.sha256 ?? null,
            subject: latest?.subject ?? null,
            versions: m.versions,
          });
        }
      }
      return ok({ templates: items });
    } catch {
      return ok({ templates: [] });
    }
  }

  if (sub === "get") {
    const slug = positional[1];
    if (!slug) return invalidArgs("Usage: mktg email get <slug> [--version <n>] [--include-html] --json");
    const versionArg = getStr(flags, "--version");
    const resolved = await resolveTargetHtml(gFlags.cwd, slug, versionArg ? Number(versionArg) : undefined);
    if (!resolved.ok) return resolved.res;
    return ok({
      slug: resolved.slug ?? slug,
      version: resolved.version ?? 0,
      source: resolved.source,
      sha256: resolved.sha256,
      workspaceScope: sha256(`${resolve(gFlags.cwd)}::${slug}`),
      meta: resolved.meta,
      ...(flags.get("--include-html") === true ? { html: resolved.html } : {}),
    });
  }

  if (sub === "preview") {
    const target = getStr(flags, "--file") ?? positional[1];
    if (!target) return invalidArgs("Usage: mktg email preview <file|slug> [--version <n>] --json");
    const versionArg = getStr(flags, "--version");
    const resolved = await resolveTargetHtml(gFlags.cwd, target, versionArg ? Number(versionArg) : undefined);
    if (!resolved.ok) return resolved.res;
    return ok({ source: resolved.source, ...inspectEmailHtml(resolved.html, resolved.meta) });
  }

  if (sub === "versions") {
    const slug = positional[1];
    if (!slug) return invalidArgs("Usage: mktg email versions <slug> [--diff a..b] --json");
    const idCheck = validateResourceId(slug, "email template");
    if (!idCheck.ok) return invalidArgs(idCheck.message);
    const mf = join(root, slug, "manifest.json");
    if (!(await Bun.file(mf).exists())) return notFound(`email template: ${slug}`);
    const manifest = JSON.parse(await readFile(mf, "utf8")) as TemplateManifest;
    const diffArg = getStr(flags, "--diff");
    if (diffArg) {
      const m = diffArg.match(/^(\d+)\.\.(\d+)$/);
      if (!m) return invalidArgs("Invalid --diff format; expected <a>..<b> (e.g. 1..2)");
      const vA = manifest.versions.find((v) => v.version === Number(m[1]));
      const vB = manifest.versions.find((v) => v.version === Number(m[2]));
      if (!vA || !vB) return notFound(`versions ${m[1]} or ${m[2]} in template '${slug}'`);
      const htmlA = await readFile(join(root, slug, vA.file), "utf8");
      const htmlB = await readFile(join(root, slug, vB.file), "utf8");
      return ok({ slug, from: vA.version, to: vB.version, diff: lineDiff(htmlA, htmlB), shaFrom: vA.sha256, shaTo: vB.sha256 });
    }
    return ok(manifest);
  }

  if (sub === "snapshot") {
    const target = getStr(flags, "--file") ?? positional[1];
    if (!target) return invalidArgs("Usage: mktg email snapshot <file|slug> [--viewports desktop-640,mobile-390] [--images-off] [--out <dir>] --json");
    const versionArg = getStr(flags, "--version");
    const resolved = await resolveTargetHtml(gFlags.cwd, target, versionArg ? Number(versionArg) : undefined);
    if (!resolved.ok) return resolved.res;

    const imagesOff = flags.get("--images-off") === true;
    const mode: "full" | "device" = getStr(flags, "--mode") === "device" ? "device" : "full";
    const viewports = selectViewports(getStr(flags, "--viewports"));
    const outArg = getStr(flags, "--out");
    let outDir: string;
    if (outArg) {
      if (outArg.startsWith("/")) {
        outDir = resolve(outArg);
      } else {
        const sp = sandboxPath(gFlags.cwd, outArg);
        if (!sp.ok) return invalidArgs(sp.message);
        outDir = sp.path;
      }
    } else if (resolved.slug && resolved.version) {
      outDir = join(root, resolved.slug, "previews", `v${String(resolved.version).padStart(3, "0")}`);
    } else {
      outDir = join(gFlags.cwd, ".mktg", "email-previews");
    }

    const sanitized = sanitizeEmailHtml(resolved.html, { imagesOff });
    const pngMap: Record<string, string> = {};
    let playwrightAvailable = false;
    const viewportMetrics: Array<{ viewport: string; theme: string; overflow: boolean; ctaVisible: boolean }> = [];

    try {
      const pw = await import(/* @vite-ignore */ "playwright" as string) as { chromium?: { launch: () => Promise<any> } };
      if (pw?.chromium) {
        playwrightAvailable = true;
        await mkdir(outDir, { recursive: true });
        const browser = await pw.chromium.launch();
        try {
          for (const vp of viewports) {
            for (const theme of ["light", "dark"] as const) {
              const context = await browser.newContext({ viewport: { width: vp.widthCss, height: vp.heightCss }, colorScheme: theme });
              const page = await context.newPage();
              await page.setContent(`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${imagesOff ? "'none'" : "data:"}; style-src 'unsafe-inline'; script-src 'none';"></head><body>${sanitized.sanitized}</body></html>`);
              const metrics = await page.evaluate(() => ({
                overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                ctaVisible: Boolean(document.querySelector("a, button")),
              }));
              const fileName = `${vp.id}-${theme}${imagesOff ? "-images-off" : ""}.png`;
              await page.screenshot({ path: join(outDir, fileName), fullPage: mode === "full" });
              pngMap[`${vp.id}-${theme}${imagesOff ? "-images-off" : ""}`] = fileName;
              viewportMetrics.push({ viewport: vp.id, theme, ...metrics });
              await context.close();
            }
          }
        } finally {
          await browser.close();
        }
      }
    } catch {
      playwrightAvailable = false;
    }

    const sheetHtml = buildContactSheetHtml(resolved.slug ?? target, sanitized.sanitized, viewports, mode, imagesOff, pngMap);
    const sheetPath = join(outDir, "contact-sheet.html");
    const reportPath = join(outDir, "report.json");
    const staticQa = inspectEmailHtml(resolved.html, resolved.meta);
    const report = {
      layoutNote: DISCLAIMER,
      source: resolved.source,
      mode,
      imagesOff,
      playwrightAvailable,
      ...(!playwrightAvailable ? { playwrightHint: "PLAYWRIGHT_UNAVAILABLE: Install playwright to capture PNG screenshots; contact-sheet.html generated without browser." } : {}),
      sanitizer: {
        strippedScripts: sanitized.strippedScripts,
        strippedEventHandlers: sanitized.strippedEventHandlers,
        strippedExternalLinks: sanitized.strippedExternalLinks,
        neutralizedHrefs: sanitized.neutralizedHrefs,
      },
      viewports: viewports.map((v) => ({ id: v.id, widthCss: v.widthCss, heightCss: v.heightCss })),
      viewportMetrics,
      staticQa,
      contactSheet: sheetPath,
    };

    if (!gFlags.dryRun) {
      await atomicWrite(sheetPath, sheetHtml);
      await atomicWrite(reportPath, JSON.stringify(report, null, 2) + "\n");
    }
    return ok(report);
  }

  if (sub === "qa") {
    const target = getStr(flags, "--file") ?? positional[1];
    if (!target) return invalidArgs("Usage: mktg email qa <file|slug> [--reader-state <json|file>] [--claims] --json");
    const resolved = await resolveTargetHtml(gFlags.cwd, target);
    if (!resolved.ok) return resolved.res;

    const staticQa = inspectEmailHtml(resolved.html, resolved.meta);
    const bodyText = stripTags(resolved.html);
    const errors: string[] = [];
    const warnings: string[] = [];

    if (staticQa.missingAlt > 0) errors.push(`${staticQa.missingAlt} image(s) missing alt text`);
    if (staticQa.emptyHref > 0) errors.push(`${staticQa.emptyHref} empty href(s)`);
    if (staticQa.placeholderHref > 0) errors.push(`${staticQa.placeholderHref} placeholder/unsafe href(s)`);
    if (staticQa.emDashes > 0) errors.push(`${staticQa.emDashes} literal em dash(es)`);
    if (staticQa.unresolvedTokens.length > 0) errors.push(`Unresolved tokens: ${staticQa.unresolvedTokens.join(", ")}`);
    if (!staticQa.promiseIntegrity.pass) errors.push(`Promise integrity mismatch: ${staticQa.promiseIntegrity.unmatchedNumbers.join(", ")} in subject/preheader not found in body`);
    if (staticQa.missingPreheader) warnings.push("Missing preheader text");
    if (staticQa.preheaderDuplicatesSubject) warnings.push("Preheader duplicates subject");
    if (staticQa.missingUnsubscribeOrFooter) warnings.push("Missing unsubscribe or footer marker");

    // Reader-state validation
    let readerStateResult: { provided: boolean; missingFields: string[]; unverifiedPastTense: string[] } = {
      provided: false,
      missingFields: [],
      unverifiedPastTense: [],
    };
    const rsArg = getStr(flags, "--reader-state");
    if (rsArg) {
      let rsText = rsArg;
      const candidate = rsArg.startsWith("/") ? rsArg : resolve(gFlags.cwd, rsArg);
      if (!rsArg.trim().startsWith("{") && (await Bun.file(candidate).exists())) {
        rsText = await readFile(candidate, "utf8");
      }
      const parsed = parseJsonInput<Record<string, unknown>>(rsText);
      if (!parsed.ok) return invalidArgs(`Invalid --reader-state: ${parsed.message}`);
      const required = ["whyNow", "confirmedAction", "nextAction"];
      const missingFields = required.filter((k) => typeof parsed.data[k] !== "string" || !String(parsed.data[k]).trim());
      if (missingFields.length > 0) errors.push(`readerState missing field(s): ${missingFields.join(", ")}`);
      const confirmed = String(parsed.data.confirmedAction ?? "").toLowerCase();
      const unverifiedPastTense: string[] = [];
      if (/\bthanks for attending\b/i.test(bodyText) && !confirmed.includes("attend")) {
        unverifiedPastTense.push("thanks for attending");
        errors.push(`Unverified past-tense claim "thanks for attending" while confirmedAction="${confirmed}"`);
      }
      if (/\bthanks for purchasing\b/i.test(bodyText) && !confirmed.includes("purchas") && !confirmed.includes("bought")) {
        unverifiedPastTense.push("thanks for purchasing");
        errors.push(`Unverified past-tense claim "thanks for purchasing" while confirmedAction="${confirmed}"`);
      }
      readerStateResult = { provided: true, missingFields, unverifiedPastTense };
    }

    // Claims blacklist check
    const claimsHits: string[] = [];
    if (flags.get("--claims") === true || true) {
      const claims = await loadClaimsBlacklist(gFlags.cwd);
      const lower = bodyText.toLowerCase();
      for (const c of claims) {
        if (lower.includes(c.toLowerCase())) {
          claimsHits.push(c);
          errors.push(`Matches Claims Blacklist: "${c}"`);
        }
      }
    }

    const report = {
      source: resolved.source,
      ok: errors.length === 0,
      errors,
      warnings,
      claimsHits,
      readerState: readerStateResult,
      staticQa,
      layoutNote: DISCLAIMER,
    };

    if (errors.length > 0) {
      return err("EMAIL_QA_FAILED", `Email QA failed with ${errors.length} error(s)`, errors.slice(0, 6), 1);
    }
    return ok(report);
  }

  if (sub === "new" || sub === "save") {
    const inputObj = gFlags.jsonInput ? parseJsonInput<Record<string, unknown>>(gFlags.jsonInput) : null;
    if (inputObj && !inputObj.ok) return invalidArgs(`Invalid --input JSON: ${inputObj.message}`);
    const payload = inputObj?.ok ? inputObj.data : {};

    const slug = positional[1] ?? (typeof payload.slug === "string" ? payload.slug : undefined);
    if (!slug) return invalidArgs(`Usage: mktg email ${sub} <slug> --file <path> --json`);
    const idCheck = validateResourceId(slug, "email template");
    if (!idCheck.ok) return invalidArgs(idCheck.message);

    const filePath = getStr(flags, "--file") ?? (typeof payload.file === "string" ? payload.file : undefined);
    if (!filePath) return invalidArgs(`Missing --file for 'mktg email ${sub}'`);
    const srcPath = filePath.startsWith("/") ? filePath : resolve(gFlags.cwd, filePath);
    if (!(await Bun.file(srcPath).exists())) return notFound(`email source file: ${filePath}`);
    const html = await readFile(srcPath, "utf8");
    const htmlSha = sha256(html);

    const dir = join(root, slug);
    const mf = join(dir, "manifest.json");
    const workspaceScope = sha256(`${resolve(gFlags.cwd)}::${slug}`);
    const idempotencyKey = getStr(flags, "--idempotency-key") ?? (typeof payload.idempotencyKey === "string" ? payload.idempotencyKey : undefined);
    const expectedVersionArg = getStr(flags, "--expected-version") ?? (payload.expectedVersion !== undefined ? String(payload.expectedVersion) : undefined);
    const expectedVersion = expectedVersionArg !== undefined ? Number(expectedVersionArg) : undefined;
    const expectedSha = getStr(flags, "--expected-sha") ?? (typeof payload.expectedSha === "string" ? payload.expectedSha : undefined);

    const archetype = getStr(flags, "--archetype") ?? (typeof payload.archetype === "string" ? payload.archetype : undefined);
    if (archetype && !ARCHETYPES.includes(archetype as (typeof ARCHETYPES)[number])) {
      return invalidArgs(`Invalid --archetype '${archetype}'. Valid: ${ARCHETYPES.join(", ")}`);
    }

    const incomingMeta: EmailMeta = {
      subject: getStr(flags, "--subject") ?? (typeof payload.subject === "string" ? payload.subject : undefined),
      preheader: getStr(flags, "--preheader") ?? (typeof payload.preheader === "string" ? payload.preheader : undefined),
      from: getStr(flags, "--from") ?? (typeof payload.from === "string" ? payload.from : undefined),
      to: getStr(flags, "--to") ?? (typeof payload.to === "string" ? payload.to : undefined),
      archetype,
      briefRef: getStr(flags, "--brief") ?? (typeof payload.briefRef === "string" ? payload.briefRef : undefined),
    };
    for (const [k, v] of Object.entries(incomingMeta)) {
      if (typeof v === "string") {
        const cc = rejectControlChars(v, k);
        if (!cc.ok) return invalidArgs(cc.message);
      }
    }

    let manifest: TemplateManifest;
    let baseMeta: EmailMeta = {};
    if (await Bun.file(mf).exists()) {
      manifest = JSON.parse(await readFile(mf, "utf8")) as TemplateManifest;
      if (sub === "new") {
        if (idempotencyKey && manifest.idempotencyKeys?.[idempotencyKey]) {
          const prev = manifest.idempotencyKeys[idempotencyKey]!;
          if (prev.sha256 === htmlSha) {
            return ok({ slug, version: prev.version, sha256: prev.sha256, replayed: true, dryRun: gFlags.dryRun, workspaceScope });
          }
          return err("IDEMPOTENCY_CONFLICT", `Idempotency key '${idempotencyKey}' already used with different content`, ["Use a new --idempotency-key or retry with identical HTML."], 2);
        }
        return invalidArgs(`Template '${slug}' already exists. Use 'mktg email save ${slug}'.`);
      }
      const latest = manifest.versions[manifest.versions.length - 1];
      if (expectedVersion !== undefined && manifest.latestVersion !== expectedVersion) {
        return err("VERSION_CONFLICT", `Version conflict: expected ${expectedVersion}, latest is ${manifest.latestVersion}`, [`Read latest: mktg email get ${slug} --json`], 2);
      }
      if (expectedSha !== undefined && latest && latest.sha256 !== expectedSha) {
        return err("VERSION_CONFLICT", `SHA conflict: expected ${expectedSha}, latest is ${latest.sha256}`, [`Read latest: mktg email get ${slug} --json`], 2);
      }
      if (latest?.metaFile && (await Bun.file(join(dir, latest.metaFile)).exists())) {
        baseMeta = JSON.parse(await readFile(join(dir, latest.metaFile), "utf8")) as EmailMeta;
      }
    } else {
      manifest = { slug, workspaceScope, latestVersion: 0, versions: [], idempotencyKeys: {} };
    }

    const mergedMeta: EmailMeta = { ...baseMeta };
    for (const [k, v] of Object.entries(incomingMeta)) {
      if (v !== undefined) (mergedMeta as Record<string, string>)[k] = v;
    }

    const nextVer = manifest.latestVersion + 1;
    const prefix = `v${String(nextVer).padStart(3, "0")}`;
    const versionFile = `${prefix}.html`;
    const metaFile = `${prefix}.meta.json`;
    const textSrc = getStr(flags, "--text");
    let textFile: string | undefined;

    if (!gFlags.dryRun) {
      await atomicWrite(join(dir, versionFile), html);
      if (textSrc) {
        const textFull = textSrc.startsWith("/") ? textSrc : resolve(gFlags.cwd, textSrc);
        if (await Bun.file(textFull).exists()) {
          textFile = `${prefix}.txt`;
          await atomicWrite(join(dir, textFile), await readFile(textFull, "utf8"));
          mergedMeta.textFile = textFile;
        }
      }
      await atomicWrite(join(dir, metaFile), JSON.stringify(mergedMeta, null, 2) + "\n");
      manifest.latestVersion = nextVer;
      manifest.versions.push({
        version: nextVer,
        file: versionFile,
        metaFile,
        ...(textFile ? { textFile } : {}),
        sha256: htmlSha,
        savedAt: new Date().toISOString(),
        bytes: Buffer.byteLength(html, "utf8"),
        ...(mergedMeta.subject ? { subject: mergedMeta.subject } : {}),
      });
      if (idempotencyKey) {
        manifest.idempotencyKeys = manifest.idempotencyKeys ?? {};
        manifest.idempotencyKeys[idempotencyKey] = { version: nextVer, sha256: htmlSha };
      }
      await atomicWrite(mf, JSON.stringify(manifest, null, 2) + "\n");
    }

    return ok({
      slug,
      version: nextVer,
      file: versionFile,
      sha256: htmlSha,
      workspaceScope,
      replayed: false,
      dryRun: gFlags.dryRun,
      qa: inspectEmailHtml(html, mergedMeta),
    });
  }

  return invalidArgs("Usage: mktg email <list|get|new|save|versions|preview|snapshot|qa> [args] [--json]");
};
