// mktg catalog — Manage upstream-catalog registry
// Subcommands: list, info, sync, status, add. Read-only except `add`.

import { renameSync, writeFileSync } from "node:fs";
import { ok, err, type CommandHandler, type CommandResult, type CommandSchema, type CatalogEntry, type GlobalFlags, type CatalogLoadResult } from "../types";
import { invalidArgs, rejectControlChars, validateResourceId, parseJsonInput } from "../core/errors";
import { loadCatalogManifest, getCatalog, computeConfiguredStatus, DEFAULT_BUILTIN_PUBLISH_ADAPTERS } from "../core/catalogs";
import { compareSemver } from "../core/semver";
import { validatePublicUrl, fetchWithSizeCap } from "../core/url-validation";

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

// Convert a CatalogLoadResult failure into a CommandResult error envelope.
// Only called when !result.ok.
const loadErrorToResult = (result: Exclude<CatalogLoadResult, { ok: true }>): CommandResult<never> => {
  if (result.reason === "manifest-missing") {
    return err(
      "CATALOG_MANIFEST_INVALID",
      `catalogs-manifest.json not found at ${result.path}`,
      ["Run `mktg catalog add <name> --input '{...}' --confirm` to create the manifest", "Or ship catalogs-manifest.json in the package root"],
      2,
    );
  }
  if (result.reason === "manifest-invalid") {
    return err(
      "CATALOG_MANIFEST_INVALID",
      `catalogs-manifest.json is malformed: ${result.detail}`,
      result.path ? [`Offending path: ${result.path}`, "Manifest must include `name`, `version`, `capabilities`, `auth`, `transport`, `license`. See `src/types.ts` (CatalogsManifest) for the full schema."] : ["Manifest must include `name`, `version`, `capabilities`, `auth`, `transport`, `license`. See `src/types.ts` (CatalogsManifest) for the full schema."],
      2,
    );
  }
  if (result.reason === "collision") {
    const lines = result.collisions.map(c =>
      `- ${c.kind}:${c.adapter} declared by: ${c.declaredBy.join(", ")}`,
    );
    return err(
      "CATALOG_COLLISION",
      `Two or more catalogs declare the same adapter name`,
      ["Adapter names must be globally unique across all catalogs + built-in adapters:", ...lines, "Rename one or remove the duplicate"],
      2,
    );
  }
  // license-denied
  const lines = result.denials.map(d =>
    `- '${d.catalog}' (license: ${d.license}) declares transport: '${d.transport}'${d.sdk_reference ? `, sdk_reference: '${d.sdk_reference}'` : ""}`,
  );
  return err(
    "CATALOG_LICENSE_DENIED",
    "Copyleft-licensed catalog cannot declare transport: 'sdk' or a non-null sdk_reference",
    [...lines, "Copyleft catalogs must use transport: 'http' AND sdk_reference: null (raw-fetch path)"],
    2,
  );
};

// Parse `mktg catalog <sub> <name>` — slices past the subcommand token, then
// runs hardening on the positional name. Every subcommand that takes a name
// must call this so input validation lives in one place.
const parseNamePositional = (
  args: readonly string[],
  subcommand: string,
): { ok: true; name: string } | { ok: false; result: CommandResult<never> } => {
  const positional = args.filter(a => !a.startsWith("--"));
  // positional[0] === subcommand, positional[1] is the name
  const name = positional[1];
  if (!name) {
    return {
      ok: false,
      result: invalidArgs(
        `Missing catalog name for 'catalog ${subcommand}'`,
        [`Usage: mktg catalog ${subcommand} <name> [--json]`, "mktg catalog list --json to see registered catalogs"],
      ),
    };
  }
  const idCheck = validateResourceId(name, "catalog");
  if (!idCheck.ok) return { ok: false, result: invalidArgs(idCheck.message) };
  const ctrlCheck = rejectControlChars(name, "catalog");
  if (!ctrlCheck.ok) return { ok: false, result: invalidArgs(ctrlCheck.message) };
  return { ok: true, name };
};

// ---------------------------------------------------------------------------
// Subcommand schemas
// ---------------------------------------------------------------------------

export const listSchema: CommandSchema = {
  name: "list",
  description: "List registered catalogs from catalogs-manifest.json",
  flags: [
    { name: "--verbose", type: "boolean", required: false, default: false, description: "Full CatalogEntry per item (repo_url, docs_url, auth, transport, sdk_reference, skills, mcp). Default items carry name, version_pinned, license, configured, capabilities" },
  ],
  output: {
    "catalogs": "CatalogListItem[] — registered catalogs in manifest order; default {name, version_pinned, license, configured, capabilities}, full CatalogEntry with --verbose or `mktg catalog info <name>`",
    "catalogs.*.name": "string — catalog identifier",
    "catalogs.*.configured": "boolean — all auth envs set in process.env",
    "catalogs.*.repo_url": "string — upstream GitHub repo URL",
    "catalogs.*.docs_url": "string — upstream documentation URL",
    "catalogs.*.license": "string — SPDX license identifier",
    "catalogs.*.version_pinned": "string — upstream release tag",
    "catalogs.*.transport": "'sdk' | 'http' — how this catalog talks to upstream",
    "catalogs.*.sdk_reference": "string | null — npm package when transport='sdk'; null when transport='http'",
    "catalogs.*.auth.style": "'bearer' | 'basic' | 'oauth2' | 'none'",
    "catalogs.*.auth.base_env": "string — env var name for API base URL",
    "catalogs.*.auth.credential_envs": "string[] — env var names for credentials",
    "catalogs.*.auth.header_format": "'bearer' | 'bare' — HTTP Authorization header format (optional)",
    "catalogs.*.capabilities.publish_adapters": "string[] — publish adapter names this catalog contributes",
    "catalogs.*.capabilities.scheduling_adapters": "string[] — scheduling adapter names",
    "catalogs.*.capabilities.email_adapters": "string[] — email adapter names",
    "catalogs.*.skills": "string[] — SKILL.md names this catalog contributes",
    "installed": "number — catalogs whose auth envs are all set in process.env",
    "total": "number — total catalogs registered",
  },
  examples: [
    { args: "mktg catalog list --json", description: "Compact catalog list" },
    { args: "mktg catalog list --verbose --json", description: "Full CatalogEntry per catalog" },
    { args: "mktg catalog list --fields catalogs.name --json", description: "Just catalog names" },
  ],
  vocabulary: ["catalog list", "list catalogs", "upstream"],
};

export const infoSchema: CommandSchema = {
  name: "info",
  description: "Show full metadata for a single catalog, with computed env-configured state",
  flags: [],
  positional: { name: "name", description: "Catalog identifier", required: true },
  output: {
    "name": "string — catalog identifier",
    "repo_url": "string",
    "docs_url": "string",
    "license": "string — SPDX identifier",
    "version_pinned": "string — upstream release tag",
    "transport": "'sdk' | 'http'",
    "sdk_reference": "string | null",
    "auth.style": "'bearer' | 'basic' | 'oauth2' | 'none'",
    "auth.base_env": "string",
    "auth.credential_envs": "string[]",
    "auth.header_format": "'bearer' | 'bare'",
    "capabilities.publish_adapters": "string[]",
    "capabilities.scheduling_adapters": "string[]",
    "capabilities.email_adapters": "string[]",
    "skills": "string[]",
    "configured": "boolean — true iff every auth env var is set in process.env",
    "missing_envs": "string[] — auth env var names that are currently unset",
    "resolved_base": "string | null — process.env[auth.base_env] if set, else null",
  },
  examples: [
    { args: "mktg catalog info postiz --json", description: "Full postiz metadata + configured status" },
    { args: "mktg catalog info postiz --fields configured,missing_envs --json", description: "Just runtime readiness" },
  ],
  vocabulary: ["catalog info", "catalog metadata"],
};

export const syncSchema: CommandSchema = {
  name: "sync",
  description: "Check upstream GitHub Releases for catalog version drift (read-only by default; pass --apply --confirm to bump version_pinned atomically)",
  flags: [
    { name: "--dry-run", type: "boolean", required: false, default: true, description: "Read-only drift check (default)" },
    { name: "--apply", type: "boolean", required: false, default: false, description: "Bump version_pinned in catalogs-manifest.json (requires --confirm)" },
    { name: "--confirm", type: "boolean", required: false, default: false, description: "Confirm manifest update when used with --apply" },
    { name: "--catalog", type: "string", required: false, description: "Limit to a single catalog" },
  ],
  output: {
    "catalogs": "Array<{name, from_version, to_version, changed, release_url?, error?}> - per-catalog upstream drift result",
    "catalogs.*.name": "string",
    "catalogs.*.from_version": "string - currently pinned version",
    "catalogs.*.to_version": "string | null - latest GitHub Release tag when reachable",
    "catalogs.*.changed": "boolean - true when upstream latest > from_version",
    "catalogs.*.release_url": "string? - GitHub Release URL when available",
    "catalogs.*.error": "string? - present when upstream lookup failed",
    "summary.total": "number",
    "summary.changed": "number",
    "summary.errors": "number",
    "dryRun": "boolean",
    "applied": "boolean",
  },
  examples: [
    { args: "mktg catalog sync --json", description: "Check all catalogs for upstream version drift" },
    { args: "mktg catalog sync --catalog postiz --json", description: "Check one catalog only" },
    { args: "mktg catalog sync --apply --confirm --json", description: "Bump pinned versions in catalogs-manifest.json" },
  ],
  vocabulary: ["catalog sync", "upstream version", "drift"],
};

export const statusSchema: CommandSchema = {
  name: "status",
  description: "Configured-state snapshot across all catalogs. Pass --probe for opt-in SSRF-guarded reachability checks (5s timeout).",
  flags: [
    { name: "--probe", type: "boolean", required: false, default: false, description: "Send lightweight HEAD/GET reachability probes to each configured resolved_base" },
  ],
  output: {
    "catalogs": "Array<{name, configured, healthy, latencyMs?, httpStatus?, detail}>",
    "catalogs.*.name": "string",
    "catalogs.*.configured": "boolean - all auth env vars set",
    "catalogs.*.healthy": "boolean | null - null when --probe is not set or unconfigured",
    "catalogs.*.latencyMs": "number? - probe round-trip time in ms (only with --probe)",
    "catalogs.*.httpStatus": "number? - HTTP status from probe (only with --probe)",
    "catalogs.*.detail": "string - human-readable status message",
    "summary.total": "number",
    "summary.configured": "number",
    "summary.healthy": "number",
  },
  examples: [
    { args: "mktg catalog status --json", description: "Offline configured-state snapshot" },
    { args: "mktg catalog status --probe --json", description: "Live reachability probes for configured catalogs" },
    { args: "mktg catalog status --fields summary --json", description: "Summary counts only" },
  ],
  vocabulary: ["catalog status", "catalog health", "probe"],
};

export const addSchema: CommandSchema = {
  name: "add",
  description: "Register a new catalog in catalogs-manifest.json (mutating)",
  flags: [
    { name: "--dry-run", type: "boolean", required: false, default: false, description: "Preview the manifest change without writing" },
    { name: "--confirm", type: "boolean", required: false, default: false, description: "Required to actually write the manifest" },
  ],
  positional: { name: "name", description: "Catalog identifier (must match resource-id regex)", required: true },
  output: {
    "name": "string — catalog identifier that was added",
    "added": "boolean — true when manifest was written; false on --dry-run or confirm-missing",
    "location": "string — absolute path to catalogs-manifest.json",
    "before": "CatalogEntry | null — previous entry when this was an overwrite",
    "after": "CatalogEntry — final entry",
    "dryRun": "boolean",
  },
  examples: [
    { args: `mktg catalog add postiz --input '{...}' --dry-run --json`, description: "Preview adding postiz via inline JSON" },
    { args: `mktg catalog add postiz --input '{...}' --confirm --json`, description: "Actually write postiz to manifest" },
  ],
  vocabulary: ["catalog add", "register catalog", "new catalog"],
};

// Umbrella schema — subcommands carry the non-empty output maps.
export const schema: CommandSchema = {
  name: "catalog",
  description: "Manage upstream-catalog registry (list, info, sync, status, add). Catalogs are external OSS projects mktg integrates with via SDK or raw HTTP.",
  flags: [],
  positional: { name: "subcommand", description: "Subcommand to run", required: true },
  subcommands: [listSchema, infoSchema, syncSchema, statusSchema, addSchema],
  output: {},
  examples: [
    { args: "mktg catalog list --json", description: "List registered catalogs" },
    { args: "mktg catalog info postiz --json", description: "Show postiz metadata" },
    { args: "mktg catalog status --json", description: "Health check across all catalogs" },
  ],
  vocabulary: ["catalog", "catalogs", "upstream", "integration"],
};

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type CatalogListItem = Pick<CatalogEntry, "name" | "version_pinned" | "license" | "capabilities"> & {
  readonly configured: boolean;
};

type ListResult = {
  readonly catalogs: readonly (CatalogListItem | (CatalogEntry & { readonly configured: boolean }))[];
  readonly installed: number;
  readonly total: number;
  readonly help: readonly string[];
};

// Field names that only exist on the verbose item shape; naming one via
// --fields (e.g. `catalogs.auth`) opts into --verbose so the filter never
// hits UNKNOWN_FIELD.
const VERBOSE_CATALOG_FIELDS = new Set(["repo_url", "docs_url", "transport", "sdk_reference", "auth", "skills", "mcp", "research_adapters"]);

const handleList = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult<ListResult>> => {
  const result = await loadCatalogManifest();
  if (!result.ok) return loadErrorToResult(result);

  const wantsVerbose =
    args.includes("--verbose") ||
    flags.fields.some((f) => VERBOSE_CATALOG_FIELDS.has(f.replace(/^catalogs\./, "").split(".")[0]!));

  const entries = Object.values(result.manifest.catalogs);
  let installed = 0;
  const catalogs = entries.map((c) => {
    const { configured } = computeConfiguredStatus(c);
    if (configured) installed++;
    return wantsVerbose
      ? { ...c, configured }
      : { name: c.name, version_pinned: c.version_pinned, license: c.license, configured, capabilities: c.capabilities };
  });
  return ok({
    catalogs,
    installed,
    total: catalogs.length,
    help: [
      ...(wantsVerbose ? [] : ["mktg catalog list --verbose --json — full CatalogEntry per item"]),
      "mktg catalog info <name> --json — full record incl. configured/missing_envs",
    ],
  });
};

type InfoResult = CatalogEntry & {
  readonly configured: boolean;
  readonly missing_envs: readonly string[];
  readonly resolved_base: string | null;
};

const handleInfo = async (args: readonly string[]): Promise<CommandResult<InfoResult>> => {
  const parsed = parseNamePositional(args, "info");
  if (!parsed.ok) return parsed.result;

  const result = await loadCatalogManifest();
  if (!result.ok) return loadErrorToResult(result);

  const entry = getCatalog(result.manifest, parsed.name);
  if (!entry) {
    return err(
      "CATALOG_NOT_FOUND",
      `Catalog '${parsed.name}' not found in catalogs-manifest.json`,
      [`Registered catalogs: ${Object.keys(result.manifest.catalogs).join(", ") || "(none)"}`, "mktg catalog list --json"],
      1,
    );
  }
  const status = computeConfiguredStatus(entry);
  return ok({
    ...entry,
    configured: status.configured,
    missing_envs: status.missingEnvs,
    resolved_base: status.resolvedBase,
  });
};

export type CatalogReleaseFetchResult =
  | { readonly ok: true; readonly tag: string; readonly releaseUrl?: string }
  | { readonly ok: false; readonly error: string };

export type CatalogProbeFetchResult = {
  readonly healthy: boolean;
  readonly latencyMs: number;
  readonly httpStatus?: number;
  readonly detail: string;
};

/** Parse a GitHub repo URL into `{ owner, repo }`. Returns null for non-GitHub URLs. */
export const parseGitHubRepoUrl = (repoUrl: string): { owner: string; repo: string } | null => {
  try {
    const parsed = new URL(repoUrl.trim());
    if (parsed.hostname !== "github.com" && parsed.hostname !== "www.github.com") return null;
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length < 2) return null;
    const owner = segments[0]!;
    const repo = segments[1]!.replace(/\.git$/i, "");
    if (!owner || !repo) return null;
    return { owner, repo };
  } catch {
    return null;
  }
};

const defaultReleaseFetcher = async (entry: CatalogEntry): Promise<CatalogReleaseFetchResult> => {
  const repo = parseGitHubRepoUrl(entry.repo_url);
  if (!repo) {
    return { ok: false, error: `Unsupported repo_url (expected https://github.com/<owner>/<repo>): ${entry.repo_url}` };
  }
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/releases/latest`;
  const validated = validatePublicUrl(apiUrl);
  if (!validated.ok) {
    return { ok: false, error: `Release API URL rejected: ${validated.message}` };
  }

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "marketing-cli/catalog-sync",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const fetched = await fetchWithSizeCap(validated.url, {
    timeoutMs: 8000,
    maxBytes: 1024 * 1024,
    headers,
  });
  if (!fetched.ok) {
    return { ok: false, error: fetched.message };
  }

  try {
    const body = JSON.parse(fetched.text) as { tag_name?: unknown; html_url?: unknown };
    if (typeof body.tag_name !== "string" || body.tag_name.trim().length === 0) {
      return { ok: false, error: "GitHub release payload missing tag_name" };
    }
    const releaseUrl = typeof body.html_url === "string" ? body.html_url : undefined;
    return {
      ok: true,
      tag: body.tag_name.trim(),
      ...(releaseUrl !== undefined ? { releaseUrl } : {}),
    };
  } catch (e) {
    return { ok: false, error: `Invalid GitHub JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
};

let catalogReleaseFetcher: (entry: CatalogEntry) => Promise<CatalogReleaseFetchResult> = defaultReleaseFetcher;

/** Test seam: swap in a mock release fetcher (returns previous fetcher for restore). */
export const setCatalogReleaseFetcher = (
  fn: (entry: CatalogEntry) => Promise<CatalogReleaseFetchResult>,
): ((entry: CatalogEntry) => Promise<CatalogReleaseFetchResult>) => {
  const prev = catalogReleaseFetcher;
  catalogReleaseFetcher = fn;
  return prev;
};

const defaultProbeFetcher = async (baseUrl: string): Promise<CatalogProbeFetchResult> => {
  const validated = validatePublicUrl(baseUrl);
  if (!validated.ok) {
    return { healthy: false, latencyMs: 0, detail: `probe blocked: ${validated.message}` };
  }
  const started = performance.now();
  try {
    let resp = await fetch(validated.url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (resp.status === 405) {
      resp = await fetch(validated.url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
    }
    const latencyMs = Math.round(performance.now() - started);
    const healthy = resp.status >= 200 && resp.status < 500;
    return {
      healthy,
      latencyMs,
      httpStatus: resp.status,
      detail: healthy
        ? `reachable (HTTP ${resp.status} in ${latencyMs}ms)`
        : `unhealthy (HTTP ${resp.status} in ${latencyMs}ms)`,
    };
  } catch (e) {
    const latencyMs = Math.round(performance.now() - started);
    return {
      healthy: false,
      latencyMs,
      detail: `unreachable: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
};

let catalogProbeFetcher: (baseUrl: string) => Promise<CatalogProbeFetchResult> = defaultProbeFetcher;

/** Test seam: swap in a mock reachability prober (returns previous prober for restore). */
export const setCatalogProbeFetcher = (
  fn: (baseUrl: string) => Promise<CatalogProbeFetchResult>,
): ((baseUrl: string) => Promise<CatalogProbeFetchResult>) => {
  const prev = catalogProbeFetcher;
  catalogProbeFetcher = fn;
  return prev;
};

type SyncItem = {
  readonly name: string;
  readonly from_version: string;
  readonly to_version: string | null;
  readonly changed: boolean;
  readonly release_url?: string;
  readonly error?: string;
};

type SyncResult = {
  readonly catalogs: readonly SyncItem[];
  readonly summary: { readonly total: number; readonly changed: number; readonly errors: number };
  readonly dryRun: boolean;
  readonly applied: boolean;
};

const parseSyncFlags = (args: readonly string[]): { catalogFilter?: string; apply: boolean; confirm: boolean } => {
  let catalogFilter: string | undefined;
  let apply = false;
  let confirm = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const next = args[i + 1];
    if (a === "--catalog" && next !== undefined) {
      catalogFilter = next;
      i++;
    } else if (a && a.startsWith("--catalog=")) {
      catalogFilter = a.slice(10);
    } else if (a === "--apply") {
      apply = true;
    } else if (a === "--confirm") {
      confirm = true;
    }
  }
  return { ...(catalogFilter !== undefined ? { catalogFilter } : {}), apply, confirm };
};

const handleSync = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult<SyncResult>> => {
  const result = await loadCatalogManifest();
  if (!result.ok) return loadErrorToResult(result);

  const { catalogFilter, apply, confirm } = parseSyncFlags(args);
  const entries = Object.values(result.manifest.catalogs).filter(c =>
    !catalogFilter || c.name === catalogFilter,
  );

  const items: SyncItem[] = await Promise.all(
    entries.map(async (c): Promise<SyncItem> => {
      const fetched = await catalogReleaseFetcher(c);
      if (!fetched.ok) {
        return {
          name: c.name,
          from_version: c.version_pinned,
          to_version: null,
          changed: false,
          error: fetched.error,
        };
      }
      const changed = compareSemver(fetched.tag, c.version_pinned) > 0;
      return {
        name: c.name,
        from_version: c.version_pinned,
        to_version: fetched.tag,
        changed,
        ...(fetched.releaseUrl !== undefined ? { release_url: fetched.releaseUrl } : {}),
      };
    }),
  );

  const wantsApply = apply && confirm && !flags.dryRun;
  let applied = false;
  if (wantsApply && items.some(i => i.changed && i.to_version !== null)) {
    const { getPackageRoot } = await import("../core/paths");
    const { join } = await import("node:path");
    const manifestPath = join(getPackageRoot(), "catalogs-manifest.json");
    const nextCatalogs: Record<string, CatalogEntry> = { ...result.manifest.catalogs };
    for (const item of items) {
      if (item.changed && item.to_version) {
        const current = nextCatalogs[item.name];
        if (current) {
          nextCatalogs[item.name] = { ...current, version_pinned: item.to_version };
        }
      }
    }
    const tmpPath = `${manifestPath}.tmp.${process.pid}`;
    writeFileSync(tmpPath, JSON.stringify({ ...result.manifest, catalogs: nextCatalogs }, null, 2) + "\n");
    renameSync(tmpPath, manifestPath);
    applied = true;
  }

  return ok({
    catalogs: items,
    summary: {
      total: items.length,
      changed: items.filter(i => i.changed).length,
      errors: items.filter(i => i.error !== undefined).length,
    },
    dryRun: !applied,
    applied,
  });
};

type StatusItem = {
  readonly name: string;
  readonly configured: boolean;
  readonly healthy: boolean | null;
  readonly latencyMs?: number;
  readonly httpStatus?: number;
  readonly detail: string;
};

type StatusResult = {
  readonly catalogs: readonly StatusItem[];
  readonly summary: { readonly total: number; readonly configured: number; readonly healthy: number };
};

const handleStatus = async (args: readonly string[]): Promise<CommandResult<StatusResult>> => {
  const result = await loadCatalogManifest();
  if (!result.ok) return loadErrorToResult(result);

  const wantsProbe = args.includes("--probe");
  const items: StatusItem[] = await Promise.all(
    Object.values(result.manifest.catalogs).map(async (c): Promise<StatusItem> => {
      const s = computeConfiguredStatus(c);
      if (!s.configured) {
        return {
          name: c.name,
          configured: false,
          healthy: null,
          detail: `unconfigured - missing: ${s.missingEnvs.join(", ")}`,
        };
      }
      if (!wantsProbe || !s.resolvedBase) {
        return {
          name: c.name,
          configured: true,
          healthy: null,
          detail: `configured - ${c.transport} transport to ${s.resolvedBase ?? "<no base>"}`,
        };
      }
      const probe = await catalogProbeFetcher(s.resolvedBase);
      return {
        name: c.name,
        configured: true,
        healthy: probe.healthy,
        latencyMs: probe.latencyMs,
        ...(probe.httpStatus !== undefined ? { httpStatus: probe.httpStatus } : {}),
        detail: `${s.resolvedBase}: ${probe.detail}`,
      };
    }),
  );

  return ok({
    catalogs: items,
    summary: {
      total: items.length,
      configured: items.filter(i => i.configured).length,
      healthy: items.filter(i => i.healthy === true).length,
    },
  });
};

type AddResult = {
  readonly name: string;
  readonly added: boolean;
  readonly location: string;
  readonly before: CatalogEntry | null;
  readonly after: CatalogEntry;
  readonly dryRun: boolean;
};

// Shape-validate a user-supplied CatalogEntry. We delegate to the loader's
// shape validator by synthesizing a single-entry manifest and loading it.
const validateEntryShape = async (
  entry: unknown,
  name: string,
): Promise<{ ok: true; entry: CatalogEntry } | { ok: false; detail: string; path: string }> => {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return { ok: false, detail: "entry must be an object", path: "" };
  }
  const withName = { ...(entry as object), name };
  const syntheticManifest = { version: 1, catalogs: { [name]: withName } };
  const { _testing } = await import("../core/catalogs");
  const check = _testing.validateShape(syntheticManifest);
  if (!check.ok) {
    return { ok: false, detail: check.detail, path: check.path };
  }
  return { ok: true, entry: check.manifest.catalogs[name]! };
};

const handleAdd = async (args: readonly string[], flags: GlobalFlags): Promise<CommandResult<AddResult>> => {
  const parsed = parseNamePositional(args, "add");
  if (!parsed.ok) return parsed.result;

  const raw = flags.jsonInput;
  if (!raw) {
    return invalidArgs(
      "Missing --input flag with CatalogEntry JSON payload",
      [
        "Usage: mktg catalog add <name> --input '<json>' --confirm --json",
        "Example: mktg catalog add postiz --input '{\"name\":\"postiz\",...}' --dry-run --json",
      ],
    );
  }
  const payload = parseJsonInput<unknown>(raw);
  if (!payload.ok) return invalidArgs(`Invalid catalog JSON: ${payload.message}`);

  const shapeCheck = await validateEntryShape(payload.data, parsed.name);
  if (!shapeCheck.ok) {
    return err(
      "CATALOG_MANIFEST_INVALID",
      `Payload fails CatalogEntry shape check: ${shapeCheck.detail}`,
      shapeCheck.path ? [`Offending path: ${shapeCheck.path}`, "Entry must include `name`, `version`, `capabilities`, `auth`, `transport`, `license`. See `src/types.ts` (CatalogEntry) for the full schema."] : ["Entry must include `name`, `version`, `capabilities`, `auth`, `transport`, `license`. See `src/types.ts` (CatalogEntry) for the full schema."],
      2,
    );
  }

  // Destructive-op gate: require either --dry-run OR --confirm; default to dry-run.
  const confirm = args.includes("--confirm");
  const explicitDryRun = args.includes("--dry-run") || flags.dryRun;
  const effectiveDryRun = explicitDryRun || !confirm;

  const { loadCatalogManifest: loader } = await import("../core/catalogs");
  const current = await loader();
  // Build merged manifest. If current load failed with manifest-missing, start empty.
  const existingCatalogs = current.ok ? current.manifest.catalogs : {};
  if (!current.ok && current.reason !== "manifest-missing") {
    return loadErrorToResult(current);
  }
  const before = existingCatalogs[parsed.name] ?? null;
  const mergedCatalogs = { ...existingCatalogs, [parsed.name]: shapeCheck.entry };
  const mergedManifest = { version: 1, catalogs: mergedCatalogs };

  // Collision + license gate on the merged shape (no write if it would fail).
  const { detectAdapterCollisions, detectLicenseDenials } = await import("../core/catalogs");
  const collisions = detectAdapterCollisions(mergedManifest, { publish_adapters: DEFAULT_BUILTIN_PUBLISH_ADAPTERS });
  if (collisions.length > 0) {
    return loadErrorToResult({ ok: false, reason: "collision", collisions });
  }
  const denials = detectLicenseDenials(mergedManifest);
  if (denials.length > 0) {
    return loadErrorToResult({ ok: false, reason: "license-denied", denials });
  }

  const { getPackageRoot } = await import("../core/paths");
  const { join } = await import("node:path");
  const manifestPath = join(getPackageRoot(), "catalogs-manifest.json");

  if (!effectiveDryRun) {
    await Bun.write(manifestPath, JSON.stringify(mergedManifest, null, 2) + "\n");
  }

  return ok({
    name: parsed.name,
    added: !effectiveDryRun,
    location: manifestPath,
    before,
    after: shapeCheck.entry,
    dryRun: effectiveDryRun,
  });
};

// ---------------------------------------------------------------------------
// Subcommand router
// ---------------------------------------------------------------------------

export const handler: CommandHandler = async (args, flags) => {
  const positional = args.filter(a => !a.startsWith("--"));
  const sub = positional[0];

  if (!sub) {
    return invalidArgs(
      "Missing subcommand",
      [
        "Usage: mktg catalog <list | info | sync | status | add> [...args]",
        "mktg catalog list --json",
      ],
    );
  }

  switch (sub) {
    case "list": return handleList(args, flags);
    case "info": return handleInfo(args);
    case "sync": return handleSync(args, flags);
    case "status": return handleStatus(args);
    case "add": return handleAdd(args, flags);
    default:
      return invalidArgs(
        `Unknown catalog subcommand: '${sub}'`,
        ["Available: list, info, sync, status, add"],
      );
  }
};
