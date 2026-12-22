// mktg init — Detect project, scaffold brand/, install skills
// Non-TTY never prompts. Agent-first.

import { join } from "node:path";
import { ok, type CommandHandler, type CommandResult, type CommandSchema, type BrandFile } from "../types";
import { scaffoldBrand } from "../core/brand";
import { loadManifest, installSkills, installSkillsWithAiAgentSkills } from "../core/skills";
import { loadAgentManifest, installAgents, syncPluginManifests } from "../core/agents";
import { parseHostFlag, resolveHostTargets, VALID_HOST_SELECTORS } from "../core/hosts";
import { invalidArgs, parseJsonInput, rejectControlChars } from "../core/errors";
import { validatePublicUrl, fetchWithSizeCap } from "../core/url-validation";
import { isTTY, writeStderr, green, bold, dim, yellow } from "../core/output";
import { handler as doctorHandler } from "./doctor";
import { toolInstallHint } from "../core/tool-registry";
import { rememberSaidGoal } from "../core/growth/summary";
import { mkdir } from "node:fs/promises";

export const schema: CommandSchema = {
  name: "init",
  description: "Detect project, scaffold brand/, install skills and agents",
  flags: [
    { name: "--from", type: "string", required: false, description: "URL to scrape for brand data — auto-populates brand/ files from website content" },
    { name: "--skip-brand", type: "boolean", required: false, description: "Skip brand/ scaffolding" },
    { name: "--skip-skills", type: "boolean", required: false, description: "Skip skill installation" },
    { name: "--skip-agents", type: "boolean", required: false, description: "Skip agent installation" },
    { name: "--yes", type: "boolean", required: false, description: "Accept defaults without prompting" },
    { name: "--host", type: "string", required: false, default: "claude", description: "Target host(s) for skill/agent install: claude | codex | antigravity | cursor | opencode | pi | cline | windsurf | auto | all" },
  ],
  output: {
    "project.name": "string - detected project name",
    "brand.created": "string[] - brand files created",
    "skills.installed": "string[] - skills installed",
    "agents.installed": "string[] - agents installed",
    "doctor.passed": "boolean - health check result",
  },
  examples: [
    { args: "mktg init --yes", description: "Init with defaults" },
    { args: "mktg init --input '{\"business\":\"SaaS\",\"goal\":\"launch\"}'", description: "Non-interactive init via global --input" },
    { args: "mktg init --yes --host all", description: "Install skills and agents across all supported hosts" },
  ],
  vocabulary: ["init", "setup", "initialize", "get started"],
};

type InitResult = {
  readonly brand: { created: string[]; skipped: string[] };
  readonly skills: { installed: string[]; skipped: string[]; failed: string[]; upToDate?: boolean };
  readonly agents: { installed: string[]; skipped: string[]; failed: string[] };
  readonly doctor: { passed: boolean; checks?: readonly any[] };
  readonly setup: {
    ready: boolean;
    integrations: {
      configured: string[];
      missing: { envVar: string; detail: string; docsUrl: string | null; required: boolean }[];
    };
    clis: {
      installed: string[];
      missing: { name: string; install: string | null; required: boolean }[];
    };
    brandTemplateCount: number;
    nextSteps: string[];
  };
  readonly project: { name: string; goal: string };
};

type InitInput = {
  readonly business?: string;
  readonly goal?: string;
};

// Parse init-specific flags from args.
// Prefer global `--input '<json>'` (passed via flags.jsonInput).
// `--json={...}` is kept strictly as a deprecated alias when its value starts with `{`
// so it never collides with global boolean `--json`.
const parseInitFlags = (args: readonly string[], globalJsonInput?: string) => {
  let skipBrand = false;
  let skipSkills = false;
  let skipAgents = false;
  let yes = false;
  let jsonInput: string | undefined = globalJsonInput;
  let deprecatedJsonPayload = false;
  let fromUrl: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--skip-brand") skipBrand = true;
    else if (arg === "--skip-skills") skipSkills = true;
    else if (arg === "--skip-agents") skipAgents = true;
    else if (arg === "--yes" || arg === "-y") yes = true;
    else if (arg === "--host" && args[i + 1]) { i++; }
    else if (arg.startsWith("--host=")) { /* handled by parseHostFlag */ }
    else if (arg.startsWith("--json=")) {
      const val = arg.slice(7);
      if (val.trimStart().startsWith("{")) {
        jsonInput ??= val;
        deprecatedJsonPayload = true;
      }
    } else if (arg === "--from" && args[i + 1]) { fromUrl = args[i + 1]; i++; }
    else if (arg.startsWith("--from=")) fromUrl = arg.slice(7);
    else if (!arg.startsWith("--")) jsonInput ??= arg;
  }

  return { skipBrand, skipSkills, skipAgents, yes, jsonInput, deprecatedJsonPayload, fromUrl };
};

// Fetch URL and extract brand signals
type ScrapedBrand = {
  readonly title: string;
  readonly description: string;
  readonly headings: readonly string[];
  readonly url: string;
};

const scrapeUrl = async (url: string): Promise<ScrapedBrand | null> => {
  // Task #23 fixes 2 + 5: validatePublicUrl blocks SSRF targets (localhost,
  // 169.254.169.254 IMDS, private ranges), fetchWithSizeCap streams the body
  // with a 10 MB hard cap and a 30s timeout so a hostile host can't OOM the
  // CLI or wedge init indefinitely.
  const validated = validatePublicUrl(url);
  if (!validated.ok) {
    writeStderr(`warning: --from URL rejected: ${validated.message}`);
    return null;
  }
  try {
    const result = await fetchWithSizeCap(validated.url, {
      timeoutMs: 10_000,
      headers: { "User-Agent": "mktg-cli/1.0 (brand-research)" },
    });
    if (!result.ok) {
      writeStderr(`warning: fetch failed: ${result.message}`);
      return null;
    }
    const html = result.text;

    // Extract title
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch?.[1]?.trim().replace(/\s+/g, " ") ?? "";

    // Extract meta description
    const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["']/i)
      ?? html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["']/i);
    const description = descMatch?.[1]?.trim() ?? "";

    // Extract headings (h1-h3)
    const headingRegex = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
    const headings: string[] = [];
    let match;
    while ((match = headingRegex.exec(html)) !== null && headings.length < 10) {
      const text = match[1]!.replace(/<[^>]+>/g, "").trim().replace(/\s+/g, " ");
      if (text.length > 2 && text.length < 200) headings.push(text);
    }

    return { title, description, headings, url };
  } catch {
    return null;
  }
};

// Populate brand files from scraped data
const populateFromScrape = async (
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

// Detect project info from the working directory
const detectProject = async (cwd: string): Promise<{ name: string; hasPackageJson: boolean; hasReadme: boolean; hasBrand: boolean }> => {
  const pkgFile = Bun.file(join(cwd, "package.json"));
  const readmeFile = Bun.file(join(cwd, "README.md"));

  // Use stat().isDirectory() for brand/ — Bun.file() is unreliable for directories
  const checkBrandDir = async (): Promise<boolean> => {
    try {
      const { stat } = await import("node:fs/promises");
      const s = await stat(join(cwd, "brand"));
      return s.isDirectory();
    } catch {
      return false;
    }
  };

  const [hasPackageJson, hasReadme, hasBrand] = await Promise.all([
    pkgFile.exists(),
    readmeFile.exists(),
    checkBrandDir(),
  ]);

  let name = cwd.split("/").pop() ?? "project";
  if (hasPackageJson) {
    try {
      const pkg = await pkgFile.json();
      if (pkg.name) name = pkg.name;
    } catch { /* invalid package.json */ }
  }

  return { name, hasPackageJson, hasReadme, hasBrand };
};

// Get input from TTY (interactive) or JSON (non-interactive)
const getInput = async (
  flags: ReturnType<typeof parseInitFlags>,
  projectName: string,
  globalJson = false,
): Promise<CommandResult<InitInput>> => {
  // JSON input from flag
  if (flags.jsonInput) {
    const parsed = parseJsonInput<InitInput>(flags.jsonInput);
    if (!parsed.ok) return invalidArgs(parsed.message);
    return ok(parsed.data);
  }

  // --yes mode OR non-TTY without JSON input: auto-derive and proceed.
  // The non-TTY path covers the README Quick Start (`npm i -g marketing-cli
  // && mktg init`) — inside a shell pipeline stdout is not a TTY, so we
  // cannot prompt. Returning MISSING_INPUT there was the biggest DX break
  // in 0.1.0: the one-line install from the README exited with a structured
  // error. Defaults resolve to the detected project name + "launch" goal;
  // the user can always override with --json after the fact.
  // Also never prompt when --json / OUTPUT_FORMAT=json / CI is set: an agent
  // driving the CLI from a PTY (tmux, herdr) must not block on stdin.
  const nonInteractive = globalJson || process.env.OUTPUT_FORMAT === "json" || !!process.env.CI;
  if (flags.yes || nonInteractive || !isTTY()) {
    return ok({ business: projectName, goal: DEFAULT_GOAL });
  }

  // TTY: interactive two-question onboarding
  const readline = await import("node:readline");
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr });

  const ask = (question: string, defaultVal: string): Promise<string> =>
    new Promise((resolve) => {
      rl.question(`  ${question} ${dim(`[${defaultVal}]`)} `, (answer) => {
        resolve(answer.trim() || defaultVal);
      });
    });

  writeStderr("");
  const business = await ask("What's the business/project?", projectName);
  const goal = await ask("What result do you want, and by when?", DEFAULT_GOAL);
  rl.close();
  writeStderr("");

  return ok({ business, goal });
};

const DEFAULT_GOAL = "launch";

export const handler: CommandHandler<InitResult> = async (args, flags) => {
  const hostSelector = parseHostFlag(args, "claude");
  if (!hostSelector) {
    return invalidArgs(
      `Invalid --host value. Use one of: ${VALID_HOST_SELECTORS.join(", ")}.`,
      ["mktg init --yes --host claude", "mktg init --yes --host all"],
    );
  }
  const resolvedHosts = resolveHostTargets(hostSelector);
  const skillTargetDirs = resolvedHosts.uniqueSkillDirs.map((t) => t.dir);
  const agentTargetDirs = resolvedHosts.uniqueAgentDirs.map((t) => t.dir);

  const initFlags = parseInitFlags(args, flags.jsonInput);
  if (initFlags.deprecatedJsonPayload) {
    writeStderr("warning: --json=<payload> is deprecated; use --input '<payload>' instead.");
  }
  const cwd = flags.cwd;

  // Step 0: Detect project
  const project = await detectProject(cwd);

  // Handle --from URL scraping
  let scrapeResult: { populated: string[]; scraped: ScrapedBrand } | null = null;
  if (initFlags.fromUrl && !initFlags.skipBrand) {
    const urlCheck = rejectControlChars(initFlags.fromUrl, "URL");
    if (!urlCheck.ok) return invalidArgs(urlCheck.message);
    if (flags.dryRun) {
      if (isTTY() && !flags.json) {
        writeStderr(`  ${dim("dry-run: would fetch")} ${initFlags.fromUrl}`);
      }
      const candidates = ["voice-profile.md", "positioning.md", "audience.md", "competitors.md"];
      const populated = [] as string[];
      for (const file of candidates) {
        if (!(await Bun.file(join(cwd, "brand", file)).exists())) populated.push(file);
      }
      scrapeResult = { populated, scraped: { title: "(dry-run)", description: "(dry-run)", headings: [], url: initFlags.fromUrl } };
    } else {
    if (isTTY() && !flags.json) {
      writeStderr(`  Fetching ${initFlags.fromUrl}...`);
    }
    const scraped = await scrapeUrl(initFlags.fromUrl);
    if (scraped) {
      const populated = await populateFromScrape(cwd, scraped, flags.dryRun);
      scrapeResult = { populated, scraped };
      if (isTTY() && !flags.json) {
        writeStderr(`  ${green("✓")} Extracted brand signals from ${scraped.title || initFlags.fromUrl}`);
        writeStderr(`  ${dim(`Populated ${populated.length} brand files with site data`)}`);
      }
    } else {
      if (isTTY() && !flags.json) {
        writeStderr(`  ${yellow("●")} Could not fetch URL — falling back to templates`);
      }
    }
    } // close else for !dryRun
  }

  // Get user input
  const inputResult = await getInput(initFlags, project.name, flags.json);
  if (!inputResult.ok) return inputResult;
  const input = inputResult.data;
  const projectName = input.business ?? project.name;
  const goal = input.goal ?? DEFAULT_GOAL;
  // A goal somebody typed is kept, so the first conversation starts from it.
  if (input.goal && input.goal !== DEFAULT_GOAL && !flags.dryRun) await rememberSaidGoal(cwd, input.goal);

  const totalSteps = (initFlags.skipBrand ? 0 : 1) + (initFlags.skipSkills ? 0 : 1) + (initFlags.skipAgents ? 0 : 1) + 1;
  let step = 0;

  const stepLabel = () => {
    step++;
    return isTTY() ? bold(`[${step}/${totalSteps}]`) : `[${step}/${totalSteps}]`;
  };

  // Step 1: Scaffold brand/
  let brandResult = { created: [] as string[], skipped: [] as string[], schemaCreated: false };
  if (!initFlags.skipBrand) {
    if (isTTY() && !flags.json) {
      writeStderr(`${stepLabel()} Scaffolding brand/ directory...`);
    }
    brandResult = await scaffoldBrand(cwd, flags.dryRun);
    if (isTTY() && !flags.json) {
      if (brandResult.created.length > 0) {
        writeStderr(`  ${green("✓")} Created ${brandResult.created.length} brand files`);
      } else {
        writeStderr(`  ${yellow("●")} brand/ already exists (${brandResult.skipped.length} files skipped)`);
      }
    }
  }

  // Step 2: Install skills
  let skillsResult: InitResult["skills"] = { installed: [], skipped: [], failed: [] };
  if (!initFlags.skipSkills) {
    if (isTTY() && !flags.json) {
      writeStderr(`${stepLabel()} Installing marketing skills...`);
    }
    try {
      const manifest = await loadManifest();
      const delegated = await installSkillsWithAiAgentSkills(manifest, flags.dryRun);
      if (delegated.delegated) {
        skillsResult = {
          installed: delegated.installed,
          skipped: delegated.skipped,
          failed: delegated.failed.map(({ name, reason }) => `${name}:${reason}`),
          upToDate: delegated.upToDate,
        };
        if (isTTY() && !flags.json) {
          writeStderr(
            delegated.upToDate
              ? `  ${green("✓")} ${skillsResult.installed.length} skills already installed (up to date)`
              : `  ${green("✓")} ${skillsResult.installed.length} skills installed via ai-agent-skills`,
          );
        }
      } else {
        if (delegated.binary && delegated.failed.length > 0 && isTTY() && !flags.json) {
          writeStderr(`  ${yellow("●")} ai-agent-skills delegation failed — falling back to direct install`);
        }
        const installedSkills = await installSkills(manifest, flags.dryRun, flags.cwd, skillTargetDirs);
        skillsResult = {
          installed: installedSkills.installed,
          skipped: installedSkills.skipped,
          failed: installedSkills.failed.map(({ name, reason }) => `${name}:${reason}`),
        };
        if (isTTY() && !flags.json) {
          const total = skillsResult.installed.length;
          writeStderr(`  ${green("✓")} ${total} skills installed to ${skillTargetDirs.join(", ")}`);
          if (skillsResult.skipped.length > 0) {
            writeStderr(`  ${dim(`${skillsResult.skipped.length} skills not yet bundled (skipped)`)}`);
          }
        }
      }
    } catch (e) {
      const errorMsg = e instanceof Error ? e.message : "unknown error";
      skillsResult.failed.push(`_error:${errorMsg}`);
      if (isTTY() && !flags.json) {
        writeStderr(`  ${yellow("●")} Could not install skills: ${errorMsg}`);
      }
    }
  }

  // Step 3: Install agents
  let agentsResult = { installed: [] as string[], skipped: [] as string[], failed: [] as string[] };
  if (!initFlags.skipAgents) {
    if (isTTY() && !flags.json) {
      writeStderr(`${stepLabel()} Installing marketing agents...`);
    }
    try {
      const agentManifest = await loadAgentManifest();
      agentsResult = await installAgents(agentManifest, flags.dryRun, agentTargetDirs);
      await syncPluginManifests(resolvedHosts.hosts, flags.dryRun);
      if (isTTY() && !flags.json) {
        const total = agentsResult.installed.length;
        writeStderr(`  ${green("✓")} ${total} agents installed to ${agentTargetDirs.join(", ")}`);
      }
    } catch (e) {
      const errorMsg = e instanceof Error ? e.message : "unknown error";
      agentsResult.failed.push(`_error:${errorMsg}`);
      if (isTTY() && !flags.json) {
        writeStderr(`  ${yellow("●")} Could not install agents: ${errorMsg}`);
      }
    }
  }

  // Step 4: Run doctor
  if (isTTY() && !flags.json) {
    writeStderr(`${stepLabel()} Running health check...`);
  }
  const doctorResult = await doctorHandler([], flags);
  const doctorPassed = doctorResult.ok && doctorResult.data.passed;

  // Compute setup guidance from doctor results
  const computeSetup = (checks: readonly any[]) => {
    const integrationChecks = checks.filter((c: any) => c.name.startsWith("integration-"));
    const cliChecks = checks.filter((c: any) => c.name.startsWith("cli-"));
    const brandChecks = checks.filter((c: any) => c.name.startsWith("brand-"));

    const INTEGRATION_DOCS: Record<string, string> = {
      TYPEFULLY_API_KEY: "https://typefully.com/settings/integrations",
      RESEND_API_KEY: "https://resend.com/api-keys",
      GEMINI_API_KEY: "https://aistudio.google.com/apikey",
      EXA_API_KEY: "https://dashboard.exa.ai/api-keys",
      POSTIZ_API_KEY: "https://docs.postiz.com/public-api",
      POSTIZ_API_BASE: "https://docs.postiz.com/public-api",
      OPENSEO_API_KEY: "https://app.openseo.so",
      OPENSEO_MCP_URL: "https://app.openseo.so/mcp",
      ELEVENLABS_API_KEY: "https://elevenlabs.io/app/settings/api-keys",
    };

    const configuredIntegrations = integrationChecks
      .filter((c: any) => c.status === "pass")
      .map((c: any) => c.name.replace("integration-", ""));

    const missingIntegrations = integrationChecks
      .filter((c: any) => c.status !== "pass")
      .map((c: any) => {
        const envVar = c.name.replace("integration-", "");
        return {
          envVar,
          detail: c.detail,
          docsUrl: INTEGRATION_DOCS[envVar] ?? null,
          required: false,
        };
      });

    const installedClis = cliChecks
      .filter((c: any) => c.status === "pass")
      .map((c: any) => c.name.replace("cli-", ""));

    const missingClis = cliChecks
      .filter((c: any) => c.status !== "pass")
      .map((c: any) => {
        const name = c.name.replace("cli-", "");
        return {
          name,
          install: toolInstallHint(name) ?? null,
          required: c.status === "fail",
        };
      });

    const templateCheck = brandChecks.find((c: any) => c.name === "brand-content");
    const templateCount = templateCheck?.detail?.match(/(\d+) files still have template/)?.[1] ?? "0";

    const nextSteps: string[] = [];
    if (parseInt(templateCount) > 0) {
      nextSteps.push("Run /cmo to populate brand files with real content (or /brand-voice to start with voice)");
    }
    if (missingIntegrations.length > 0) {
      nextSteps.push(`Set up ${missingIntegrations.length} optional integration(s) for full capabilities: mktg doctor --configure`);
    }
    if (missingClis.length > 0) {
      nextSteps.push(`Install ${missingClis.length} optional CLI tool(s) for advanced features`);
    }
    if (nextSteps.length === 0) {
      nextSteps.push("You're fully configured! Run /cmo to start marketing.");
    }

    return {
      ready: missingIntegrations.filter(i => i.required).length === 0 && missingClis.filter(c => c.required).length === 0,
      integrations: { configured: configuredIntegrations, missing: missingIntegrations },
      clis: { installed: installedClis, missing: missingClis },
      brandTemplateCount: parseInt(templateCount),
      nextSteps,
    };
  };

  const checks = doctorResult.ok ? doctorResult.data.checks : [];
  const setup = computeSetup(checks);

  if (isTTY() && !flags.json) {
    if (doctorPassed) {
      writeStderr(`  ${green("✓")} All checks pass`);
    } else {
      writeStderr(`  ${yellow("●")} Some checks need attention (run ${dim("mktg doctor")} for details)`);
    }
    writeStderr("");
    writeStderr(`  ${green(bold("Ready!"))} Run ${dim("/cmo")} to start marketing ${bold(projectName)}`);
    if (setup.nextSteps.length > 0) {
      writeStderr("");
      writeStderr(`  ${dim("Next steps:")}`);
      for (const step of setup.nextSteps) {
        writeStderr(`  ${dim("→")} ${step}`);
      }
    }
    writeStderr("");
  }

  // help[] mirrors setup.nextSteps as concrete command templates (agents copy verbatim).
  const help = [
    "mktg status --json",
    ...(setup.brandTemplateCount > 0 ? ["mktg run brand-voice --json"] : []),
    ...(setup.integrations.missing.length > 0 ? ["mktg doctor --configure --json"] : []),
    "mktg grow --json",
  ];
  return ok({
    brand: brandResult,
    skills: skillsResult,
    agents: agentsResult,
    doctor: doctorResult.ok ? doctorResult.data : { passed: false, checks: [] },
    setup,
    project: { name: projectName, goal },
    ...(scrapeResult && {
      scraped: {
        url: scrapeResult.scraped.url,
        title: scrapeResult.scraped.title,
        description: scrapeResult.scraped.description,
        headingsFound: scrapeResult.scraped.headings.length,
        filesPopulated: scrapeResult.populated,
      },
    }),
  }, undefined, help);
};
