import { hostname } from "node:os";
import { armEngagementsOnPublish, executeAutomationJob } from "./automations.ts";
import type { Db } from "./db.ts";
import { DEFAULT_LATE_AFTER_SECONDS, Dispatcher } from "./dispatcher.ts";
import {
  buildOAuthAuthorizationServerMetadata,
  buildOAuthProtectedResourceMetadata,
  handleMcpRequest,
  McpOAuthStore,
} from "./mcp.ts";
import { runIdleKeepalive } from "./oauth.ts";
import { ProviderRegistry, validatePosts, type PartToPublish } from "./providers.ts";
import {
  createPwaSseResponse,
  handlePwaApprove,
  PwaEventBus,
  renderPwaHtml,
  renderPwaManifest,
  renderPwaServiceWorker,
  WebAuthnChallengeStore,
  type PwaApproveRequest,
} from "./pwa.ts";
import { r2ConfigFromEnv, type R2Config } from "./r2.ts";
import {
  authenticateSyncRequest,
  handleMediaComplete,
  handleMediaGet,
  handleMediaInit,
  handleSyncPull,
  handleSyncPush,
  SyncReplayGuard,
  type SyncPushRequestBody,
} from "./sync.ts";
import type { TokenVault } from "./vault.ts";
import { emitWebhookEvent, type DnsLookupFn } from "./webhooks.ts";

export interface CloudAppOptions {
  db: Db;
  vault: TokenVault;
  sealKey: string | Buffer;
  r2Config?: R2Config;
  providers?: ProviderRegistry;
  oauthStore?: McpOAuthStore;
  publicUrl?: string;
  healthchecksPingUrl?: string;
  lateAfterSeconds?: number;
  videoPollTimeoutSeconds?: number;
  atomicRollback?: boolean;
  verifyRemoteR2?: boolean;
  fetchFn?: typeof fetch;
  dnsLookup?: DnsLookupFn;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  workerId?: string;
}

export interface WatchdogReport {
  reaped: { requeued: number; markedUnclear: number };
  keepalive: { refreshed: string[]; failed: Array<{ accountId: string; error: string }> };
  expiredMedia: number;
  latePostsMarked: number;
  healthcheckPinged: boolean;
}

export interface CloudApp {
  readonly dispatcher: Dispatcher;
  readonly providers: ProviderRegistry;
  readonly oauthStore: McpOAuthStore;
  readonly pwaEvents: PwaEventBus;
  readonly pwaChallenges: WebAuthnChallengeStore;
  readonly replayGuard: SyncReplayGuard;
  fetch(req: Request): Promise<Response>;
  schedulerTick(): Promise<number>;
  runWatchdog(): Promise<WatchdogReport>;
  pingHealthchecks(): Promise<boolean>;
  startSchedulerLoop(intervalMs?: number): () => void;
  beginDrain(): Promise<void>;
}

function jsonResponse(body: unknown, status: number = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function createCloudApp(options: CloudAppOptions): CloudApp {
  const providers = options.providers ?? new ProviderRegistry();
  const oauthStore = options.oauthStore ?? new McpOAuthStore();
  const pwaEvents = new PwaEventBus();
  const pwaChallenges = new WebAuthnChallengeStore();
  const replayGuard = new SyncReplayGuard();
  const mutationCache = new Map<string, { status: number; body: Record<string, unknown> }>();
  const r2Config = options.r2Config ?? r2ConfigFromEnv();
  const publicUrl = (options.publicUrl ?? process.env.MKTG_PUBLIC_URL ?? "https://cloud.mktg.local").replace(
    /\/+$/,
    "",
  );
  const fetchFn = options.fetchFn ?? fetch;
  const nowFn = options.now ?? (() => new Date());
  const workerId = options.workerId ?? `${hostname()}-${process.pid}`;
  const lateAfterSeconds = options.lateAfterSeconds ?? DEFAULT_LATE_AFTER_SECONDS;

  const onWebhookEvent = async (
    socialSetId: string,
    event: string,
    payload: Record<string, unknown>,
  ): Promise<void> => {
    await emitWebhookEvent(options.db, options.vault, socialSetId, event, payload, {
      fetchFn,
      dnsLookup: options.dnsLookup,
      publicUrl,
      now: nowFn,
    });
  };

  const dispatcher = new Dispatcher({
    db: options.db,
    vault: options.vault,
    sealKey: options.sealKey,
    providers,
    fetchFn,
    verifyRemoteR2: options.verifyRemoteR2 ?? false,
    now: nowFn,
    sleep: options.sleep,
    lateAfterSeconds,
    videoPollTimeoutSeconds: options.videoPollTimeoutSeconds,
    atomicRollback: options.atomicRollback ?? true,
    onPostPublished: async (event) => {
      await armEngagementsOnPublish(options.db, event);
      pwaEvents.emit("post.published", event as unknown as Record<string, unknown>);
    },
    onWebhookEvent,
    onOtherJob: async (job) => {
      if (
        job.job_kind === "auto_plug_check" ||
        job.job_kind === "auto_repost" ||
        job.job_kind === "auto_unrepost" ||
        job.job_kind === "evergreen_spawn"
      ) {
        await executeAutomationJob(options.db, options.vault, providers, job, {
          fetchFn,
          now: nowFn,
        });
      }
    },
  });

  const syncCtx = {
    db: options.db,
    vault: options.vault,
    sealKey: options.sealKey,
    r2Config,
    replayGuard,
    mutationCache,
    fetchFn,
    now: nowFn,
    onWebhookEvent,
  };

  const pwaCtx = {
    db: options.db,
    vault: options.vault,
    sealKey: options.sealKey,
    challenges: pwaChallenges,
    events: pwaEvents,
    now: nowFn,
    onWebhookEvent,
  };

  const mcpCtx = {
    db: options.db,
    providers,
    r2Config,
    oauth: oauthStore,
    publicUrl,
    now: nowFn,
  };

  async function pingHealthchecks(): Promise<boolean> {
    const pingUrl = options.healthchecksPingUrl ?? process.env.HEALTHCHECKS_PING_URL;
    if (!pingUrl) return false;
    try {
      const res = await fetchFn(pingUrl, { method: "GET" });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function schedulerTick(): Promise<number> {
    if (dispatcher.draining) return 0;
    let processed = 0;
    for (let i = 0; i < 20; i++) {
      if (dispatcher.draining) break;
      const outcome = await dispatcher.runOnce(workerId);
      if (!outcome) break;
      processed++;
    }
    return processed;
  }

  async function runWatchdog(): Promise<WatchdogReport> {
    const now = nowFn();
    const nowIso = now.toISOString();
    const reaped = await dispatcher.reapStaleLeases();
    const keepalive = await runIdleKeepalive(options.db, options.vault, {
      fetchFn,
      now: nowFn,
      sleep: options.sleep,
    });

    // Mark expired pending R2 media uploads as failed
    const mediaRes = await options.db.execute(
      `UPDATE media_assets
       SET status = 'failed', error_reason = 'Upload expired before completion', updated_at = $1
       WHERE status = 'pending' AND expires_at <= $1`,
      [nowIso],
    );

    // Park overdue scheduled posts (> LATE_AFTER_SECONDS) in 'late'
    const lateCutoff = new Date(now.getTime() - lateAfterSeconds * 1000).toISOString();
    const lateRes = await options.db.execute(
      `UPDATE posts
       SET status = 'late', detail = 'Overdue beyond LATE_AFTER window; confirm reschedule manually', updated_at = $1
       WHERE status = 'scheduled' AND due_at IS NOT NULL AND due_at < $2`,
      [nowIso, lateCutoff],
    );

    const healthcheckPinged = await pingHealthchecks();
    return {
      reaped,
      keepalive,
      expiredMedia: mediaRes.changes,
      latePostsMarked: lateRes.changes,
      healthcheckPinged,
    };
  }

  async function handleRequest(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;

    // Health check (returns 503 while draining so Render shifts traffic cleanly)
    if (req.method === "GET" && pathname === "/healthz") {
      if (dispatcher.draining) {
        return jsonResponse({ ok: false, status: "draining" }, 503);
      }
      const dbOk = await options.db.healthCheck().catch(() => false);
      return jsonResponse(
        {
          ok: dbOk,
          backend: options.db.backend,
          vault_active_version: options.vault.activeVersion,
        },
        dbOk ? 200 : 503,
      );
    }

    // RFC 9728 / RFC 8414 / RFC 7591 MCP OAuth 2.1 Discovery & DCR
    if (req.method === "GET" && pathname === "/.well-known/oauth-protected-resource") {
      return jsonResponse(buildOAuthProtectedResourceMetadata(publicUrl));
    }
    if (req.method === "GET" && pathname === "/.well-known/oauth-authorization-server") {
      return jsonResponse(buildOAuthAuthorizationServerMetadata(publicUrl));
    }
    if (req.method === "POST" && pathname === "/oauth2/register") {
      const body = (await req.json().catch(() => ({}))) as {
        client_name?: string;
        redirect_uris?: string[];
      };
      const reg = oauthStore.registerClient(body);
      return jsonResponse(reg.body, reg.status);
    }

    // Streamable HTTP MCP endpoint
    if (req.method === "POST" && pathname === "/mcp") {
      return handleMcpRequest(req, mcpCtx);
    }

    // Mobile Approval PWA routes
    if (req.method === "GET" && pathname === "/pwa") {
      const pending = await options.db.query<Record<string, unknown>>(
        `SELECT id, title, status, rev, due_at FROM posts
         WHERE status IN ('needs_you','planned','scheduled','late')
         ORDER BY updated_at DESC LIMIT 50`,
      );
      return new Response(renderPwaHtml(pending), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Frame-Options": "DENY",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (req.method === "GET" && pathname === "/pwa/manifest.json") {
      return jsonResponse(renderPwaManifest());
    }
    if (req.method === "GET" && pathname === "/pwa/sw.js") {
      return new Response(renderPwaServiceWorker(), {
        status: 200,
        headers: { "Content-Type": "application/javascript; charset=utf-8" },
      });
    }
    if (req.method === "GET" && pathname === "/pwa/events") {
      return createPwaSseResponse(pwaEvents);
    }
    if (req.method === "POST" && pathname === "/pwa/challenge") {
      const body = (await req.json().catch(() => ({}))) as { device_id?: string; post_id?: string };
      if (!body.device_id || !body.post_id) {
        return jsonResponse({ error: "INVALID_REQUEST", message: "device_id and post_id required" }, 400);
      }
      return jsonResponse(pwaChallenges.issue(body.device_id, body.post_id, nowFn().getTime()));
    }
    if (req.method === "POST" && pathname === "/pwa/approve") {
      const body = (await req.json().catch(() => ({}))) as PwaApproveRequest;
      const out = await handlePwaApprove(pwaCtx, body);
      return jsonResponse(out.body, out.status);
    }

    // Public schema & authoritative validation endpoints
    const schemaMatch = /^\/v1\/providers\/([a-z0-9_-]+)\/schema$/.exec(pathname);
    if (req.method === "GET" && schemaMatch) {
      const schema = providers.getIntegrationSchema(schemaMatch[1]!);
      if (!schema) return jsonResponse({ error: "UNKNOWN_PLATFORM" }, 404);
      return jsonResponse(schema);
    }
    if (req.method === "POST" && pathname === "/v1/posts/validate") {
      const body = (await req.json().catch(() => ({}))) as {
        platforms?: Array<{ platform: string; parts: PartToPublish[] }>;
      };
      return jsonResponse(validatePosts(providers, body.platforms ?? []));
    }

    // HMAC-authenticated Local Studio Sync & Media endpoints
    if (pathname.startsWith("/v1/sync/") || pathname.startsWith("/v1/media")) {
      const rawBody = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
      const auth = await authenticateSyncRequest(
        req,
        rawBody,
        options.db,
        options.vault,
        replayGuard,
        nowFn,
      );
      if (!auth.ok) {
        return jsonResponse({ error: auth.code, message: auth.message }, auth.status);
      }

      if (req.method === "POST" && pathname === "/v1/sync/push") {
        const parsed = JSON.parse(rawBody || "{}") as SyncPushRequestBody;
        const out = await handleSyncPush(syncCtx, auth, parsed);
        return jsonResponse(out.body, out.status);
      }
      if (req.method === "GET" && pathname === "/v1/sync/pull") {
        const cursor =
          url.searchParams.get("cursor")?.trim() ||
          url.searchParams.get("since")?.trim() ||
          null;
        const out = await handleSyncPull(syncCtx, auth, cursor);
        return jsonResponse(out.body, out.status);
      }
      if (req.method === "POST" && pathname === "/v1/media/init") {
        const parsed = JSON.parse(rawBody || "{}");
        const out = await handleMediaInit(syncCtx, auth, parsed);
        return jsonResponse(out.body, out.status);
      }
      const completeMatch = /^\/v1\/media\/([^/]+)\/complete$/.exec(pathname);
      if (req.method === "POST" && completeMatch) {
        const out = await handleMediaComplete(syncCtx, auth, completeMatch[1]!);
        return jsonResponse(out.body, out.status);
      }
      const getMediaMatch = /^\/v1\/media\/([^/]+)$/.exec(pathname);
      if (req.method === "GET" && getMediaMatch) {
        const out = await handleMediaGet(syncCtx, auth, getMediaMatch[1]!);
        return jsonResponse(out.body, out.status);
      }
    }

    return jsonResponse({ error: "NOT_FOUND" }, 404);
  }

  function startSchedulerLoop(intervalMs: number = 10_000): () => void {
    let lastHeartbeatMs = 0;
    const timer = setInterval(async () => {
      if (dispatcher.draining) return;
      try {
        await schedulerTick();
        const nowMs = nowFn().getTime();
        if (nowMs - lastHeartbeatMs >= 60_000) {
          lastHeartbeatMs = nowMs;
          await pingHealthchecks();
        }
      } catch (err) {
        console.error("[mktg-cloud] scheduler tick error:", (err as Error).message);
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }

  return {
    dispatcher,
    providers,
    oauthStore,
    pwaEvents,
    pwaChallenges,
    replayGuard,
    fetch: handleRequest,
    schedulerTick,
    runWatchdog,
    pingHealthchecks,
    startSchedulerLoop,
    beginDrain: () => dispatcher.beginDrain(),
  };
}
