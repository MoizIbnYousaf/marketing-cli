// mktg: read a site for `mktg init --from <url>` and turn it into brand notes.
// Every outcome is a value the command reports, so a failed read is never only a warning line.

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type BrandFile } from "../types";
import { fetchWithSizeCap, validatePublicUrl } from "./url-validation";

export type PageSignals = {
  readonly title: string;
  readonly description: string;
  readonly headings: readonly string[];
};

export type ScrapedBrand = PageSignals & { readonly url: string };

export type SiteRead = { readonly ok: true; readonly scraped: ScrapedBrand } | { readonly ok: false; readonly reason: string };

/** What the init result says about --from. */
export type FromReport = {
  readonly url: string;
  readonly status: "read" | "failed" | "would-read" | "skipped";
  /** Why the page was not read. null when it was, or would be. */
  readonly reason: string | null;
  /** Files in the project that describe the product and can be read instead. */
  readonly localSources: readonly string[];
  readonly next: string | null;
};

const LOCAL_SOURCES = ["README.md", "index.html"] as const;

/** Build the --from report. A read that failed names what to use instead. */
export const fromReport = async (
  cwd: string,
  url: string,
  status: FromReport["status"],
  reason: string | null = null,
): Promise<FromReport> => {
  const present = await Promise.all(LOCAL_SOURCES.map((file) => Bun.file(join(cwd, file)).exists()));
  const localSources = LOCAL_SOURCES.filter((_, i) => present[i]);
  const next =
    status !== "failed"
      ? null
      : localSources.length > 0
        ? `${url} was not read. Read ${localSources.join(" and ")} in this project instead, and fill brand/ from ${localSources.length > 1 ? "them" : "it"}.`
        : `${url} was not read. Check the address and run mktg init --from <url> again, or fill brand/ from what the owner tells you.`;
  return { url, status, reason, localSources, next };
};

/** Title, description and headings, or null when the HTML holds none (often a page built by JavaScript). */
export const pageSignals = (html: string): PageSignals | null => {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]?.trim().replace(/\s+/g, " ") ?? "";

  const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["']/i)
    ?? html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["']/i);
  const description = descMatch?.[1]?.trim() ?? "";

  const headingRegex = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  const headings: string[] = [];
  let match;
  while ((match = headingRegex.exec(html)) !== null && headings.length < 10) {
    const text = match[1]!.replace(/<[^>]+>/g, "").trim().replace(/\s+/g, " ");
    if (text.length > 2 && text.length < 200) headings.push(text);
  }

  return title || description || headings.length > 0 ? { title, description, headings } : null;
};

/** The reason this address would be refused before any request, or null. */
export const refusedReason = (url: string): string | null => {
  const validated = validatePublicUrl(url);
  return validated.ok ? null : `the address was refused: ${validated.message}`;
};

export const readSite = async (url: string): Promise<SiteRead> => {
  // validatePublicUrl blocks SSRF targets (localhost, 169.254.169.254 IMDS,
  // private ranges); fetchWithSizeCap streams the body with a hard cap and a
  // timeout, so a hostile host cannot fill memory or hold init open.
  const validated = validatePublicUrl(url);
  if (!validated.ok) return { ok: false, reason: refusedReason(url)! };
  try {
    const result = await fetchWithSizeCap(validated.url, {
      timeoutMs: 10_000,
      headers: { "User-Agent": "mktg-cli/1.0 (brand-research)" },
    });
    if (!result.ok) return { ok: false, reason: `the page could not be fetched: ${result.message}` };
    const signals = pageSignals(result.text);
    return signals
      ? { ok: true, scraped: { ...signals, url } }
      : { ok: false, reason: "the page has no title, description or headings in its HTML (it may be built by JavaScript)" };
  } catch (e) {
    return { ok: false, reason: `the page could not be fetched: ${e instanceof Error ? e.message : "unknown error"}` };
  }
};

// Populate brand files from scraped data
export const populateFromScrape = async (
  cwd: string,
  scraped: ScrapedBrand,
  dryRun: boolean,
): Promise<string[]> => {
  const brandDir = join(cwd, "brand");
  if (!dryRun) await mkdir(brandDir, { recursive: true });
  const populated: string[] = [];

  const headingBlock = scraped.headings.length > 0
    ? scraped.headings.map(h => `- ${h}`).join("\n")
    : "- (no headings extracted)";

  const files: Partial<Record<BrandFile, string>> = {
    "voice-profile.md": `# Brand Voice Profile\n\n<!-- Auto-populated from ${scraped.url} by mktg init --from -->\n\n## Voice DNA\n\n- **Tone:** (analyze from website copy)\n- **Personality:** ${scraped.title || "(extracted from site)"}\n- **Vocabulary:** (extract key terms from site)\n\n## Source Material\n\n- **Title:** ${scraped.title}\n- **Description:** ${scraped.description}\n- **Key headings:**\n${headingBlock}\n\n## Do / Don't\n\n| Do | Don't |\n|----|-------|\n| (derive from source material) | (derive from source material) |\n`,
    "positioning.md": `# Positioning & Angles\n\n<!-- Auto-populated from ${scraped.url} by mktg init --from -->\n\n## Core Positioning\n\n- **Category:** (derive from: ${scraped.title})\n- **For:** (derive from site content)\n- **Unlike:** (research competitors)\n- **We:** ${scraped.description || "(derive from site)"}\n\n## Key Messages from Site\n\n${headingBlock}\n`,
    "audience.md": `# Audience Research\n\n<!-- Auto-populated from ${scraped.url} by mktg init --from -->\n\n## Primary Audience\n\n- **Who:** (derive from site content and positioning)\n- **Pain points:** (derive from headings: ${scraped.headings.slice(0, 3).join(", ")})\n- **Current solution:** (research needed)\n- **Trigger to buy:** (research needed)\n\n## Source URL\n\n${scraped.url}\n`,
    "competitors.md": `# Competitive Intelligence\n\n<!-- Auto-populated from ${scraped.url} by mktg init --from -->\n<!-- Run /competitive-intel to fill in with real research -->\n\n## Our Product\n\n- **Name:** ${scraped.title}\n- **Pitch:** ${scraped.description}\n- **URL:** ${scraped.url}\n\n## Competitors\n\n### 1. (research needed)\n- **Positioning:**\n- **Pricing:**\n- **Weakness:**\n`,
  };

  const writes: Promise<void>[] = [];
  for (const [file, content] of Object.entries(files)) {
    if (await Bun.file(join(brandDir, file)).exists()) continue;
    populated.push(file);
    if (!dryRun) {
      writes.push(Bun.write(join(brandDir, file), content).then(() => {}));
    }
  }
  await Promise.all(writes);
  return populated;
};
