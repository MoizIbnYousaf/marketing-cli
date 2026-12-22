// mktg publish — Distribution pipeline with pluggable platform adapters
// Takes a campaign directory with publish.json manifest, pushes to platforms.
// --dry-run validates, --confirm executes. NDJSON streaming for progress.

import { dirname, join } from "node:path";
import { ok, err, type CommandHandler, type CommandResult, type CommandSchema } from "../types";
import { rejectControlChars, validatePathInput, parseJsonInput, unsupportedFlag } from "../core/errors";
import { isTTY, writeStdout, bold, dim, green, yellow, red } from "../core/output";
import { hasFlag, flagValue } from "../core/args";
import {
  getNativePublishAccountSummary,
  listNativePublishPosts,
  listNativePublishProviders,
  previewNativePublishAccount,
  readNativeProvidersState,
  readNativePublishAccount,
  upsertNativePublishProvider,
  type NativePublishProviderInput,
} from "../core/native-publish";
import { type AdapterResult, type PublishCounts, type PublishItem, type PublishManifest } from "../core/publish/types";
import { listNativeIntegrations } from "../core/publish/adapters";
import { emailWarnings, pathProblem, previewItem, type PublishPreviewItem } from "../core/publish/preview";
import {
  diagnosePostiz,
  listPostizIntegrations,
  type ListIntegrationsResult,
  type PostizDiagnosticsResult,
} from "../core/publish/postiz";
import {
  ADAPTERS,
  ADAPTER_ENV_VARS,
  PRESENTATION_ADAPTER_ORDER,
} from "../core/publish/registry";

export const schema: CommandSchema = {
  name: "publish",
  description: "Distribution pipeline — push content to platforms via pluggable adapters",
  positional: { name: "path", description: "Campaign directory or publish.json path", required: false },
  flags: [
    { name: "--confirm", type: "boolean", required: false, description: "Execute publishing (without this, publish is dry-run by default)" },
    { name: "--adapter", type: "string", required: false, description: "Run only a specific adapter (mktg-native, postiz, typefully, resend, file). An unknown name, or a repeated --adapter, exits 2 INVALID_ARGS before anything runs." },
    { name: "--ndjson", type: "boolean", required: false, description: "Stream progress as NDJSON lines" },
    { name: "--list-adapters", type: "boolean", required: false, description: "List available adapters with env var requirements and configured status" },
    { name: "--list-integrations", type: "boolean", required: false, description: "For adapters backed by a provider registry (mktg-native, postiz), list connected providers. Read-only: never writes a file. mktg-native adds accountState and providersState (present | missing | unreadable; an unreadable providers.json lists as empty). Other adapters return UNSUPPORTED_FLAG (exit 2) with the supported list." },
    { name: "--diagnose", type: "boolean", required: false, description: "Run adapter connection diagnostics. Supported adapters: postiz. Others return UNSUPPORTED_FLAG (exit 2)." },
    { name: "--native-account", type: "boolean", required: false, description: "Show or auto-provision the local mktg-native workspace account and API key. With --dry-run it writes nothing and returns {dryRun, accountState, providersState, account|null, wouldCreate[], detail}" },
    { name: "--native-upsert-provider", type: "boolean", required: false, description: "Create or update a local mktg-native provider using --input JSON. With --dry-run it validates, writes nothing, and returns {provider, dryRun, wouldWrite[], idProvisional, providersState}; idProvisional:true means provider.id is a placeholder a real run replaces" },
    { name: "--native-list-posts", type: "boolean", required: false, description: "List locally stored mktg-native posts in queue/history order. Read-only: never creates the account; returns {adapter, accountState, posts}" },
  ],
  output: {
    campaign: "string — campaign name from manifest",
    adapters: "AdapterResult[] — per-adapter publish results",
    "adapters[].results[].status": "PublishItemStatus — per-item truth: queued-local (mktg-native) | draft-external (postiz; typefully when Typefully answers status draft) | sent (resend; typefully when Typefully answers scheduled, publishing or published) | written-file (file) | failed | skipped. Definitions: skills/cmo/rules/publish-index.md",
    totalItems: "number — total content items processed",
    published: "number — items actually sent or scheduled (status sent). Never counts drafts, local queue entries or written files. Same field per adapter in adapters[]",
    drafts: "number — items staged as an external draft (status draft-external); also per adapter",
    queuedLocal: "number — items written to the local mktg-native queue (status queued-local); also per adapter",
    writtenFiles: "number — items written by the file adapter (status written-file); also per adapter",
    failed: "number — items that failed. Any failed item, in a dry run (an item that could not be planned, e.g. a missing key) or a confirmed run, exits 4 with this full result as data",
    dryRun: "boolean — true if this was a validation-only run",
    preview: "PublishPreviewItem[] (dry run only): what each item would send, listed even when its adapter has no key: {item, adapter, type, destination, recipient, subject, text, textLength, truncated}. text is shortened; textLength is the full length. recipient and subject are null unless the item is an email",
    warnings: "string[]: read before --confirm. Names an item whose content is the path of an existing file, which --confirm refuses, and an email with no recipient, subject or sender, which it does not",
  },
  examples: [
    { args: "mktg publish campaigns/launch/", description: "Validate launch campaign (dry-run)" },
    { args: "mktg publish campaigns/launch/ --confirm", description: "Execute publishing" },
    { args: "mktg publish --native-account --json", description: "Show the local mktg-native workspace account" },
    { args: "mktg publish --native-upsert-provider --input '{\"identifier\":\"linkedin\",\"name\":\"Acme LinkedIn\",\"profile\":\"acme\"}' --json", description: "Connect a local native provider" },
    { args: "mktg publish --adapter mktg-native --confirm", description: "Publish into the local mktg-native backend" },
    { args: "mktg publish --adapter postiz --confirm", description: "Publish only to Postiz" },
    { args: "mktg publish --adapter typefully --confirm", description: "Publish only to Typefully for X/threads specialist flows" },
    { args: "mktg publish campaigns/launch/ --ndjson", description: "Stream progress as NDJSON" },
    { args: "mktg publish --list-adapters --json", description: "List available adapters and their configured status" },
  ],
  vocabulary: ["publish", "distribute", "push", "ship", "deploy content"],
};

type NativeAccountResult = Awaited<ReturnType<typeof getNativePublishAccountSummary>> | Awaited<ReturnType<typeof previewNativePublishAccount>>;
type NativeAccountState = Awaited<ReturnType<typeof readNativePublishAccount>>["state"];
type NativeListPostsResult = { readonly adapter: "mktg-native"; readonly accountState: NativeAccountState; readonly posts: Awaited<ReturnType<typeof listNativePublishPosts>> };
type NativeUpsertProviderResult = {
  readonly adapter: "mktg-native";
  readonly provider: Awaited<ReturnType<typeof upsertNativePublishProvider>>;
  readonly dryRun?: true;
  readonly wouldWrite?: readonly string[];
  /** Dry run: true when the provider is new, so provider.id is a placeholder and a real run assigns another. */
  readonly idProvisional?: boolean;
  readonly providersState?: NativeAccountState;
};

type PublishResult = PublishCounts & {
  readonly campaign: string;
  readonly adapters: readonly AdapterResult[];
  readonly totalItems: number;
  readonly dryRun: boolean;
  readonly preview?: readonly PublishPreviewItem[];
  readonly warnings: readonly string[];
};

type AdapterListResult = { readonly adapters: readonly { readonly name: string; readonly envVar: string | null; readonly configured: boolean }[] };

export const handler: CommandHandler<
  PublishResult | AdapterListResult | ListIntegrationsResult | NativeAccountResult | NativeListPostsResult | NativeUpsertProviderResult | PostizDiagnosticsResult
> = async (args, flags) => {
  const confirm = hasFlag(args, "--confirm");
  const ndjson = hasFlag(args, "--ndjson");
  const isDryRun = flags.dryRun || !confirm;

  // An unknown --adapter is refused before anything else runs: otherwise every
  // item is filtered out and the run "succeeds" with nothing done.
  // Own keys only: "constructor" or "__proto__" must not pass as an adapter.
  const requestedAdapter = flagValue(args, "--adapter");
  const adapterFlagCount = args.filter((a) => a === "--adapter" || a.startsWith("--adapter=")).length;
  if (adapterFlagCount > 1) {
    return err(
      "INVALID_ARGS",
      "--adapter was given more than once",
      ["Pass one --adapter per run, or omit it to run every adapter in the manifest", `Valid adapters: ${PRESENTATION_ADAPTER_ORDER.join(", ")}`],
      2,
    );
  }
  // `--adapter` as the last argument, or followed by another flag, has no
  // value. Dropping it would run EVERY adapter, with --confirm for real.
  if (adapterFlagCount === 1 && (requestedAdapter === undefined || requestedAdapter === "" || requestedAdapter.startsWith("--"))) {
    return err(
      "INVALID_ARGS",
      "--adapter needs a value",
      [`Valid adapters: ${PRESENTATION_ADAPTER_ORDER.join(", ")}`, "Omit --adapter to run every adapter in the manifest"],
      2,
    );
  }
  if (requestedAdapter !== undefined && !Object.hasOwn(ADAPTERS, requestedAdapter)) {
    return err(
      "INVALID_ARGS",
      `Unknown adapter '${requestedAdapter}'`,
      [`Valid adapters: ${PRESENTATION_ADAPTER_ORDER.join(", ")}`, "List them: mktg publish --list-adapters --json"],
      2,
    );
  }

  // Maintenance flags: --dry-run writes nothing; listings never write.
  if (hasFlag(args, "--native-account")) {
    return ok(flags.dryRun ? await previewNativePublishAccount(flags.cwd) : await getNativePublishAccountSummary(flags.cwd));
  }

  if (hasFlag(args, "--native-list-posts")) {
    const { state } = await readNativePublishAccount(flags.cwd);
    return ok({ adapter: "mktg-native", accountState: state, posts: await listNativePublishPosts(flags.cwd) });
  }

  if (hasFlag(args, "--native-upsert-provider")) {
    if (!flags.jsonInput) {
      return err(
        "INVALID_ARGS",
        "--native-upsert-provider requires --input JSON",
        [
          "Example: mktg publish --native-upsert-provider --input '{\"identifier\":\"linkedin\",\"name\":\"Acme LinkedIn\",\"profile\":\"acme\"}' --json",
        ],
        2,
      );
    }
    const parsed = parseJsonInput<NativePublishProviderInput>(flags.jsonInput);
    if (!parsed.ok) {
      return err("INVALID_ARGS", parsed.message, ["Pass a valid JSON object for the native provider input"], 2);
    }
    try {
      const existingIds = flags.dryRun ? new Set((await listNativePublishProviders(flags.cwd)).map((p) => p.id)) : null;
      const provider = await upsertNativePublishProvider(flags.cwd, parsed.data, { dryRun: flags.dryRun });
      if (existingIds) {
        const { state } = await readNativePublishAccount(flags.cwd);
        const providersState = await readNativeProvidersState(flags.cwd);
        const wouldWrite = [
          ...(state === "present" ? [] : [".mktg/native-publish/account.json"]),
          providersState === "unreadable"
            ? ".mktg/native-publish/providers.json (replacing the unreadable file)"
            : ".mktg/native-publish/providers.json",
        ];
        return ok({ adapter: "mktg-native", provider, dryRun: true, wouldWrite, idProvisional: !existingIds.has(provider.id), providersState });
      }
      return ok({ adapter: "mktg-native", provider });
    } catch (error) {
      return err(
        "INVALID_ARGS",
        error instanceof Error ? error.message : String(error),
        ["identifier must be lowercase and profile/name must be free of control characters"],
        2,
      );
    }
  }

  // --list-adapters: return available adapters with env var and configured status
  if (hasFlag(args, "--list-adapters")) {
    const adapters = PRESENTATION_ADAPTER_ORDER.map(name => {
      const envVar = ADAPTER_ENV_VARS[name] ?? null;
      const configured = envVar === null ? true : !!process.env[envVar];
      return { name, envVar, configured };
    });
    return ok({ adapters });
  }

  // Parse --adapter filter (must happen before positional extraction)
  const adapterFilter = flagValue(args, "--adapter");
  const flagValueIndices = new Set<number>(); // indices of flag values to skip
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--adapter" && args[i + 1]) { flagValueIndices.add(i + 1); break; }
  }

  // --diagnose: adapter-scoped connection diagnostics. Only postiz implements it today.
  if (hasFlag(args, "--diagnose")) {
    if (adapterFilter && adapterFilter !== "postiz") {
      return unsupportedFlag("--diagnose", adapterFilter, ["postiz"], "Try: mktg publish --adapter postiz --diagnose --json");
    }
    return ok(await diagnosePostiz());
  }

  // --list-integrations: adapter-scoped live query. Only postiz implements it today.
  if (hasFlag(args, "--list-integrations")) {
    if (!adapterFilter) {
      return err("INVALID_ARGS", "--list-integrations requires --adapter <name>", [
        "Try: mktg publish --adapter mktg-native --list-integrations --json",
        "Or:  mktg publish --adapter postiz --list-integrations --json",
      ], 2);
    }
    if (adapterFilter === "mktg-native") {
      return ok((await listNativeIntegrations(flags.cwd)).data);
    }
    if (adapterFilter !== "postiz") {
      return unsupportedFlag(
        "--list-integrations",
        adapterFilter,
        ["mktg-native", "postiz"],
        "Try: mktg publish --adapter mktg-native --list-integrations --json (or --adapter postiz)",
      );
    }
    const res = await listPostizIntegrations();
    if (!res.ok) {
      const suggestions = [
        "Verify POSTIZ_API_KEY and POSTIZ_API_BASE (defaults to https://api.postiz.com)",
        "Run: mktg catalog info postiz --json",
      ];
      const code =
        res.exitCode === 3 ? "POSTIZ_AUTH" :
        res.exitCode === 5 ? "POSTIZ_NETWORK" :
        "POSTIZ_BAD_REQUEST";
      return err(code, res.detail, suggestions, res.exitCode);
    }
    return ok(res.data);
  }

  const positionalArgs = args.filter((a, i) => !a.startsWith("--") && !flagValueIndices.has(i));

  // Find publish.json
  const campaignPath = positionalArgs[0] ?? ".";
  const pathCheck = validatePathInput(flags.cwd, campaignPath);
  if (!pathCheck.ok) return err("INVALID_ARGS", pathCheck.message, [], 2);

  const manifestPath = campaignPath.endsWith("publish.json")
    ? join(flags.cwd, campaignPath)
    : join(flags.cwd, campaignPath, "publish.json");

  // Check if manifest exists; if not, check --input for inline JSON
  const manifestFile = Bun.file(manifestPath);
  let manifest: PublishManifest;

  if (await manifestFile.exists()) {
    try {
      manifest = await manifestFile.json() as PublishManifest;
    } catch {
      return err("INVALID_ARGS", "publish.json is not valid JSON", [`Check ${manifestPath}`], 2);
    }
  } else if (flags.jsonInput) {
    const parsed = parseJsonInput<PublishManifest>(flags.jsonInput);
    if (!parsed.ok) return err("INVALID_ARGS", parsed.message, [], 2);
    manifest = parsed.data;
  } else {
    return err("NOT_FOUND", "No publish.json found", [
      `Create ${manifestPath} with {name, items: [{type, adapter, content}]}. content is the text itself, not a file path`,
      "Or pass inline: mktg publish --input '{...}'",
    ], 1);
  }

  if (!manifest.items || !Array.isArray(manifest.items) || manifest.items.length === 0) {
    return err("INVALID_ARGS", "publish.json has no items", ["Add items: [{type, adapter, content}]"], 2);
  }

  // Validate items (only those matching adapter filter if set)
  for (const item of manifest.items) {
    if (adapterFilter && item.adapter !== adapterFilter) continue;
    const cc = rejectControlChars(item.content, "item content");
    if (!cc.ok) return err("INVALID_ARGS", cc.message, [], 2);
    if (typeof item.adapter !== "string" || !Object.hasOwn(ADAPTERS, item.adapter)) {
      return err("INVALID_ARGS", `Unknown adapter '${item.adapter}'`, [`Available: ${PRESENTATION_ADAPTER_ORDER.join(", ")}`], 2);
    }
  }

  // Group items by adapter
  const grouped = new Map<string, PublishItem[]>();
  for (const item of manifest.items) {
    const adapter = item.adapter;
    if (adapterFilter && adapter !== adapterFilter) continue;
    const existing = grouped.get(adapter) ?? [];
    existing.push(item);
    grouped.set(adapter, existing);
  }

  // Before the adapters run, so the file adapter's own output is never mistaken for a named file.
  const planned = Array.from(grouped.values()).flatMap((items) => items.map((item, index) => ({ item, index })));
  const paths = (await Promise.all(planned.map(({ item, index }) => pathProblem(flags.cwd, dirname(manifestPath), item, index))))
    .filter((problem) => problem !== null);
  if (paths.length > 0 && !isDryRun) {
    return err("INVALID_ARGS", `Nothing was sent. ${paths.join(" ")}`, ["mktg publish --dry-run --json shows what each item would send"], 2);
  }
  const warnings = [...paths, ...planned.flatMap(({ item, index }) => emailWarnings(item, index))];
  const preview = isDryRun ? await Promise.all(planned.map(({ item, index }) => previewItem(flags.cwd, item, index))) : null;

  // Run adapters
  const campaignName = manifest.name ?? "unnamed";
  const adapterResults: AdapterResult[] = [];
  for (const [adapter, items] of grouped) {
    const fn = ADAPTERS[adapter];
    if (!fn) continue;
    const result = await fn(items, confirm && !flags.dryRun, flags.cwd, ndjson, campaignName);
    adapterResults.push(result);
  }

  const totalItems = adapterResults.reduce((sum, r) => sum + r.items, 0);
  const sum = (key: keyof PublishCounts): number => adapterResults.reduce((n, r) => n + r[key], 0);

  const result: PublishResult = {
    campaign: manifest.name ?? "unnamed",
    adapters: adapterResults,
    totalItems,
    published: sum("published"),
    drafts: sum("drafts"),
    queuedLocal: sum("queuedLocal"),
    writtenFiles: sum("writtenFiles"),
    failed: sum("failed"),
    dryRun: isDryRun,
    ...(preview ? { preview } : {}),
    warnings,
  };

  // TTY display
  if (isTTY() && !flags.json && !ndjson) {
    writeStdout("");
    writeStdout(`  ${bold("mktg publish")} ${dim(`— ${manifest.name ?? "unnamed"}`)}`);
    writeStdout(`  ${isDryRun ? yellow("DRY RUN") : green("LIVE")} ${dim(`(${totalItems} items)`)}`);
    writeStdout("");
    for (const ar of adapterResults) {
      const done = ar.published + ar.drafts + ar.queuedLocal + ar.writtenFiles;
      const icon = ar.failed > 0 ? red("x") : done > 0 ? green("✓") : yellow("~");
      writeStdout(`  ${icon} ${bold(ar.adapter)} — ${ar.published} sent, ${ar.drafts} drafts, ${ar.queuedLocal} queued locally, ${ar.writtenFiles} files, ${ar.failed} failed, ${ar.items - done - ar.failed} skipped`);
      for (const e of ar.errors.slice(0, 3)) {
        writeStdout(`    ${red("!")} ${e}`);
      }
    }
    for (const p of preview ?? []) {
      writeStdout("");
      writeStdout(`  ${bold(`${p.adapter} item ${p.item}`)} to ${p.destination ?? "(none)"}`);
      if (p.subject !== null) writeStdout(`    Subject: ${p.subject}`);
      writeStdout(`    ${p.text.replace(/\s+/g, " ")} ${dim(`(${p.textLength} characters)`)}`);
    }
    for (const w of warnings) writeStdout(`  ${yellow("!")} ${w}`);
    if (isDryRun) {
      writeStdout("");
      writeStdout(dim("  Add --confirm to execute publishing"));
    }
    writeStdout("");
  }

  // Findings vs failures (docs/EXIT_CODES.md): the full result is data either
  // way, and any failed item exits 4 — in a dry run too, where a failed item
  // is one that could not be planned and would fail the same way on --confirm.
  // The CommandResult union pins ok:true to exitCode:0, so cast through, as
  // ship-check and release do; cli.ts only inspects ok/data/exitCode.
  if (result.failed > 0) {
    return { ok: true, data: result, exitCode: 4 } as unknown as CommandResult<PublishResult>;
  }
  return ok(result);
};
