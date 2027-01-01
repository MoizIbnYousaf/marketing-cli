import { randomUUID } from "node:crypto";
import { parseJsonColumn, toBool, type Db } from "./db.ts";
import { computeUtcDueAt } from "./dispatcher.ts";
import {
  ProviderRegistry,
  validatePosts,
  type MediaAssetForProvider,
  type PartToPublish,
} from "./providers.ts";
import { presignR2PutUrl, type R2Config } from "./r2.ts";

// ============================================================================
// <typ:comment-thread id="uuid"> Serializer & Strict Validator (All 8 Subcodes)
// ============================================================================

export type CommentMarkerSubcode =
  | "unbalanced"
  | "bad_uuid"
  | "bad_attr"
  | "bad_position"
  | "empty_span"
  | "mid_mention"
  | "depth_exceeded"
  | "count_exceeded";

export interface CommentThreadAnchor {
  id: string;
  anchor_start: number | null;
  anchor_end: number | null;
  selected_text: string | null;
  anchor_detached: boolean;
  status: "unresolved" | "resolved";
}

export class CommentMarkerError extends Error {
  readonly code: "MALFORMED_COMMENT_MARKER" | "COMMENTS_MARKER_MISMATCH";
  readonly subcode?: CommentMarkerSubcode;
  readonly httpStatus: number;

  constructor(
    code: "MALFORMED_COMMENT_MARKER" | "COMMENTS_MARKER_MISMATCH",
    message: string,
    subcode?: CommentMarkerSubcode,
  ) {
    super(message);
    this.name = "CommentMarkerError";
    this.code = code;
    this.subcode = subcode;
    this.httpStatus = code === "COMMENTS_MARKER_MISMATCH" ? 409 : 400;
  }
}

const UUID_V4_LOWER =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_COMMENT_DEPTH = 3;
const MAX_COMMENT_COUNT = 50;

// Atomic mention tokens: LinkedIn `@[Name](urn:li:person:123)` or `@handle`
const MENTION_TOKEN_REGEX = /@\[[^\]]+\]\([^)]+\)|(?<![a-zA-Z0-9_])@[a-zA-Z0-9_.-]+/g;

/**
 * Serializes offset-anchored DB comment threads into `<typ:comment-thread id="...">...</typ:comment-thread>`
 * at the API/MCP boundary (never stored inside primary editor text).
 */
export function serializeCommentThreads(
  cleanText: string,
  threads: CommentThreadAnchor[],
): string {
  const codepoints = Array.from(cleanText);
  const valid = threads
    .filter(
      (t) =>
        !t.anchor_detached &&
        t.anchor_start !== null &&
        t.anchor_end !== null &&
        t.anchor_start >= 0 &&
        t.anchor_end > t.anchor_start &&
        t.anchor_end <= codepoints.length,
    )
    .sort((a, b) => {
      if (a.anchor_start! !== b.anchor_start!) return a.anchor_start! - b.anchor_start!;
      return b.anchor_end! - a.anchor_end!; // wider span opens first
    });

  if (valid.length === 0) return cleanText;

  const opens = new Map<number, string[]>();
  const closes = new Map<number, string[]>();
  for (const t of valid) {
    const startList = opens.get(t.anchor_start!) ?? [];
    startList.push(`<typ:comment-thread id="${t.id}">`);
    opens.set(t.anchor_start!, startList);

    const endList = closes.get(t.anchor_end!) ?? [];
    endList.unshift(`</typ:comment-thread>`);
    closes.set(t.anchor_end!, endList);
  }

  let out = "";
  for (let i = 0; i <= codepoints.length; i++) {
    const closing = closes.get(i);
    if (closing) out += closing.join("");
    const opening = opens.get(i);
    if (opening) out += opening.join("");
    if (i < codepoints.length) out += codepoints[i]!;
  }
  return out;
}

export interface ParsedCommentSpan {
  id: string;
  anchor_start: number;
  anchor_end: number;
  selected_text: string;
}

export function parseAndValidateCommentMarkers(
  markedText: string,
  existingThreads: CommentThreadAnchor[] = [],
  options: { forceOverwriteComments?: boolean } = {},
): { cleanText: string; spans: ParsedCommentSpan[]; detachedIds: string[] } {
  const stack: Array<{ id: string; startCodepoint: number }> = [];
  const spans: ParsedCommentSpan[] = [];
  const seenIds = new Set<string>();
  const cleanChars: string[] = [];

  let i = 0;
  let totalMarkers = 0;

  while (i < markedText.length) {
    if (markedText.startsWith("<typ:comment-thread", i)) {
      const nextChar = markedText[i + "<typ:comment-thread".length];
      if (nextChar !== " " && nextChar !== ">" && nextChar !== "\t" && nextChar !== "/") {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          "Malformed <typ:comment-thread tag boundary",
          "bad_position",
        );
      }
      const closeBracket = markedText.indexOf(">", i);
      if (closeBracket < 0) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          "Unclosed <typ:comment-thread opening tag",
          "bad_position",
        );
      }
      const rawTag = markedText.slice(i, closeBracket + 1);
      // Detect nested '<' inside tag -> bad_position
      if (rawTag.slice(1).includes("<")) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          "Nested '<' inside <typ:comment-thread> tag",
          "bad_position",
        );
      }
      // Self-closing tag <typ:comment-thread id="..." /> is an empty span
      if (rawTag.endsWith("/>")) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          "Self-closing <typ:comment-thread/> has empty span",
          "empty_span",
        );
      }

      const attrStr = markedText.slice(i + "<typ:comment-thread".length, closeBracket).trim();
      const attrMatches = Array.from(attrStr.matchAll(/([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g));
      const reconstructed = attrMatches.map((m) => `${m[1]}="${m[2]}"`).join(" ");
      if (attrMatches.length !== 1 || attrMatches[0]![1] !== "id" || attrStr.replace(/\s+/g, " ") !== reconstructed) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Invalid attributes on <typ:comment-thread>: expected only id="uuid"`,
          "bad_attr",
        );
      }

      const id = attrMatches[0]![2]!;
      if (!UUID_V4_LOWER.test(id)) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Comment thread id "${id}" is not a valid lowercase UUID v4`,
          "bad_uuid",
        );
      }
      if (seenIds.has(id)) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Duplicate comment thread id "${id}"`,
          "bad_position",
        );
      }
      seenIds.add(id);

      totalMarkers++;
      if (totalMarkers > MAX_COMMENT_COUNT) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Exceeded max ${MAX_COMMENT_COUNT} comment thread markers`,
          "count_exceeded",
        );
      }
      if (stack.length + 1 > MAX_COMMENT_DEPTH) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Exceeded max comment thread nesting depth of ${MAX_COMMENT_DEPTH}`,
          "depth_exceeded",
        );
      }

      stack.push({ id, startCodepoint: cleanChars.length });
      i = closeBracket + 1;
      continue;
    }

    if (markedText.startsWith("</typ:comment-thread>", i)) {
      const top = stack.pop();
      if (!top) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          "Unexpected closing </typ:comment-thread> without matching opening tag",
          "unbalanced",
        );
      }
      const endCodepoint = cleanChars.length;
      if (endCodepoint === top.startCodepoint) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Comment thread ${top.id} wraps an empty span`,
          "empty_span",
        );
      }
      spans.push({
        id: top.id,
        anchor_start: top.startCodepoint,
        anchor_end: endCodepoint,
        selected_text: cleanChars.slice(top.startCodepoint, endCodepoint).join(""),
      });
      i += "</typ:comment-thread>".length;
      continue;
    }

    if (markedText.startsWith("</typ:comment-thread", i)) {
      throw new CommentMarkerError(
        "MALFORMED_COMMENT_MARKER",
        "Malformed closing </typ:comment-thread tag",
        "bad_position",
      );
    }

    const cp = markedText.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    cleanChars.push(ch);
    i += ch.length;
  }

  if (stack.length > 0) {
    throw new CommentMarkerError(
      "MALFORMED_COMMENT_MARKER",
      `Unclosed <typ:comment-thread id="${stack[stack.length - 1]!.id}">`,
      "unbalanced",
    );
  }

  const cleanText = cleanChars.join("");

  // Validate mid_mention: no marker start or end may split an atomic mention token!
  const mentionRanges: Array<{ start: number; end: number }> = [];
  let cpOffset = 0;
  let utf16Offset = 0;
  const utf16ToCp = new Map<number, number>();
  for (const ch of cleanChars) {
    utf16ToCp.set(utf16Offset, cpOffset);
    utf16Offset += ch.length;
    cpOffset++;
  }
  utf16ToCp.set(utf16Offset, cpOffset);

  MENTION_TOKEN_REGEX.lastIndex = 0;
  for (const m of cleanText.matchAll(MENTION_TOKEN_REGEX)) {
    const uStart = m.index ?? 0;
    const uEnd = uStart + m[0].length;
    mentionRanges.push({
      start: utf16ToCp.get(uStart) ?? 0,
      end: utf16ToCp.get(uEnd) ?? cleanChars.length,
    });
  }
  for (const span of spans) {
    for (const mr of mentionRanges) {
      const splitsStart = span.anchor_start > mr.start && span.anchor_start < mr.end;
      const splitsEnd = span.anchor_end > mr.start && span.anchor_end < mr.end;
      if (splitsStart || splitsEnd) {
        throw new CommentMarkerError(
          "MALFORMED_COMMENT_MARKER",
          `Comment thread ${span.id} splits an atomic mention token`,
          "mid_mention",
        );
      }
    }
  }

  // Ensure unresolved existing threads are preserved unless forceOverwriteComments is true
  const detachedIds: string[] = [];
  const presentIds = new Set(spans.map((s) => s.id));
  const missingUnresolved = existingThreads.filter(
    (t) => t.status === "unresolved" && !t.anchor_detached && !presentIds.has(t.id),
  );
  if (missingUnresolved.length > 0) {
    if (!options.forceOverwriteComments) {
      throw new CommentMarkerError(
        "COMMENTS_MARKER_MISMATCH",
        `Missing unresolved comment thread marker(s): ${missingUnresolved.map((t) => t.id).join(", ")}. Preserve markers or pass force_overwrite_comments: true.`,
      );
    }
    for (const t of missingUnresolved) {
      detachedIds.push(t.id);
    }
  }

  return { cleanText, spans, detachedIds };
}

// ============================================================================
// RFC 9728 / RFC 8414 / RFC 7591 OAuth 2.1 Discovery & Dynamic Client Reg
// ============================================================================

export interface RegisteredOAuthClient {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: "none";
  grant_types: string[];
  response_types: string[];
  created_at: string;
}

export class McpOAuthStore {
  readonly clients = new Map<string, RegisteredOAuthClient>();
  readonly tokens = new Map<string, { socialSetId: string; scopes: string[]; subject: string }>();

  registerClient(body: {
    client_name?: string;
    redirect_uris?: string[];
  }): { status: number; body: Record<string, unknown> } {
    if (!Array.isArray(body.redirect_uris) || body.redirect_uris.length === 0) {
      return {
        status: 400,
        body: { error: "invalid_redirect_uri", error_description: "At least one redirect_uri is required" },
      };
    }
    for (const uri of body.redirect_uris) {
      try {
        const parsed = new URL(uri);
        const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
        if (parsed.protocol !== "https:" && !isLocal) {
          return {
            status: 400,
            body: { error: "invalid_redirect_uri", error_description: `redirect_uri must be https or localhost: ${uri}` },
          };
        }
      } catch {
        return {
          status: 400,
          body: { error: "invalid_redirect_uri", error_description: `Invalid redirect_uri: ${uri}` },
        };
      }
    }
    const client: RegisteredOAuthClient = {
      client_id: `mcp_cli_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
      client_name: body.client_name?.trim() || "MCP Client",
      redirect_uris: body.redirect_uris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      created_at: new Date().toISOString(),
    };
    this.clients.set(client.client_id, client);
    return { status: 201, body: client as unknown as Record<string, unknown> };
  }

  issueBearerToken(token: string, socialSetId: string, scopes: string[] = ["full_access"]): void {
    this.tokens.set(token, { socialSetId, scopes, subject: "mcp-agent" });
  }
}

export function buildOAuthProtectedResourceMetadata(publicUrl: string): Record<string, unknown> {
  const base = publicUrl.replace(/\/+$/, "");
  return {
    resource: `${base}/mcp`,
    authorization_servers: [base],
    bearer_methods_supported: ["header"],
    scopes_supported: ["full_access", "drafts:write", "analytics:read"],
  };
}

export function buildOAuthAuthorizationServerMetadata(publicUrl: string): Record<string, unknown> {
  const base = publicUrl.replace(/\/+$/, "");
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth2/authorize`,
    token_endpoint: `${base}/oauth2/token`,
    registration_endpoint: `${base}/oauth2/register`,
    revocation_endpoint: `${base}/oauth2/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: ["full_access", "drafts:write", "analytics:read"],
  };
}

// ============================================================================
// Streamable HTTP /mcp Handler & Toolset (Strict Human-Approval Boundary)
// ============================================================================

export const MCP_TOOLS = [
  { name: "social_sets.list", description: "List connected brand social sets and timezones" },
  { name: "integration_schema", description: "Return live JSON Schema, limits, and capabilities for a platform" },
  { name: "posts.list", description: "List posts in a social set" },
  { name: "posts.get", description: "Fetch a post with parts and <typ:comment-thread> markers" },
  { name: "posts.create", description: "Create a draft post (never seals or auto-publishes)" },
  { name: "posts.update", description: "Update a draft post with <typ:comment-thread> validation" },
  { name: "posts.batch_create", description: "Create up to 50 draft posts atomically" },
  { name: "posts.validate", description: "Run authoritative server-side platform validation" },
  { name: "posts.plan", description: "Set an inert planned date on a draft (never auto-publishes)" },
  { name: "posts.request_approval", description: "Move a draft to needs_you for human approval in Studio/Rex/PWA" },
  { name: "media.upload_init", description: "Mint a 1-hour R2 presigned PUT URL for media upload" },
  { name: "media.status", description: "Check media asset verification/processing status" },
  { name: "queue.get", description: "List queued/planned/scheduled posts" },
  { name: "queue.schedule_get", description: "Read weekly IANA queue_schedule_rules" },
  { name: "queue.schedule_put", description: "Replace weekly IANA queue_schedule_rules" },
  { name: "comments.list", description: "List comment threads on a post" },
  { name: "comments.create", description: "Create an offset-anchored comment thread on a post card" },
  { name: "comments.reply", description: "Reply to an existing comment thread" },
  { name: "comments.resolve", description: "Mark a comment thread resolved" },
  { name: "engagements.list", description: "List growth engagements (auto_plug, auto_repost, quote, evergreen)" },
  { name: "engagements.create", description: "Attach a growth engagement to a post" },
  { name: "engagements.delete", description: "Remove a growth engagement" },
  { name: "analytics.posts", description: "Query persisted append-only post_results metrics" },
  { name: "analytics.followers", description: "Query persisted daily follower_snapshots" },
] as const;

const FORBIDDEN_MCP_TOOLS = new Set([
  "posts.approve",
  "posts.publish",
  "posts.seal",
  "posts.dispatch",
  "posts.schedule_direct",
  "pwa.approve",
]);

const FORBIDDEN_MCP_STATUSES = new Set(["scheduled", "publishing", "posted"]);

export interface McpContext {
  db: Db;
  providers: ProviderRegistry;
  r2Config: R2Config;
  oauth: McpOAuthStore;
  publicUrl: string;
  now?: () => Date;
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

function rpcOk(id: string | number | null | undefined, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, result }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  data?: Record<string, unknown>,
  httpStatus: number = 200,
): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message, ...(data ? { data } : {}) },
    }),
    {
      status: httpStatus,
      headers: { "Content-Type": "application/json" },
    },
  );
}

export async function handleMcpRequest(req: Request, ctx: McpContext): Promise<Response> {
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const session = token ? ctx.oauth.tokens.get(token) : undefined;
  if (!session) {
    const base = ctx.publicUrl.replace(/\/+$/, "");
    return new Response(
      JSON.stringify({ error: "unauthorized", message: "Valid OAuth 2.1 Bearer token required" }),
      {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "WWW-Authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource", scope="full_access"`,
        },
      },
    );
  }

  let rpc: JsonRpcRequest;
  try {
    rpc = (await req.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "Parse error", undefined, 400);
  }

  if (rpc.method === "initialize") {
    return rpcOk(rpc.id, {
      protocolVersion: "2025-03-26",
      serverInfo: { name: "mktg-cloud-mcp", version: "0.19.1" },
      capabilities: { tools: {} },
    });
  }

  if (rpc.method === "tools/list") {
    return rpcOk(rpc.id, {
      tools: MCP_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: { type: "object" },
      })),
    });
  }

  if (rpc.method !== "tools/call") {
    return rpcError(rpc.id, -32601, `Method not found: ${rpc.method}`);
  }

  const toolName = String(rpc.params?.name ?? "");
  const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>;
  const nowIso = (ctx.now ?? (() => new Date()))().toISOString();

  // Strict Human-Approval Boundary: MCP NEVER mints approval_seal or publishes directly
  if (FORBIDDEN_MCP_TOOLS.has(toolName)) {
    return rpcError(
      rpc.id,
      -32003,
      "MCP cannot approve, seal, or publish posts directly. Call posts.request_approval so a human approves in Studio, Rex, or the Mobile PWA.",
      { code: "APPROVAL_BOUNDARY_VIOLATION", tool: toolName },
    );
  }

  try {
    const result = await executeMcpTool(ctx, session.socialSetId, toolName, args, nowIso);
    return rpcOk(rpc.id, {
      content: [{ type: "text", text: JSON.stringify(result) }],
      structuredContent: result,
    });
  } catch (err) {
    if (err instanceof CommentMarkerError) {
      return rpcError(rpc.id, -32002, err.message, {
        code: err.code,
        subcode: err.subcode,
        httpStatus: err.httpStatus,
      });
    }
    const e = err as Error & { code?: string };
    return rpcError(rpc.id, e.code === "APPROVAL_BOUNDARY_VIOLATION" ? -32003 : -32000, e.message, {
      code: e.code ?? "TOOL_ERROR",
    });
  }
}

async function executeMcpTool(
  ctx: McpContext,
  socialSetId: string,
  toolName: string,
  args: Record<string, unknown>,
  nowIso: string,
): Promise<unknown> {
  switch (toolName) {
    case "social_sets.list": {
      return ctx.db.query(`SELECT * FROM social_sets WHERE id = $1`, [socialSetId]);
    }

    case "integration_schema": {
      const platform = String(args.platform ?? "");
      if (!platform) {
        return { platforms: ctx.providers.list() };
      }
      const schema = ctx.providers.getIntegrationSchema(platform);
      if (!schema) throw new Error(`Unknown platform: ${platform}`);
      return schema;
    }

    case "posts.list": {
      const status = args.status ? String(args.status) : null;
      if (status) {
        return ctx.db.query(
          `SELECT * FROM posts WHERE social_set_id = $1 AND status = $2 ORDER BY updated_at DESC`,
          [socialSetId, status],
        );
      }
      return ctx.db.query(
        `SELECT * FROM posts WHERE social_set_id = $1 ORDER BY updated_at DESC`,
        [socialSetId],
      );
    }

    case "posts.get": {
      const postId = String(args.post_id ?? "");
      const excludeMarkers = Boolean(args.exclude_comment_markers);
      const post = await ctx.db.queryOne(
        `SELECT * FROM posts WHERE id = $1 AND social_set_id = $2`,
        [postId, socialSetId],
      );
      if (!post) throw new Error(`Post not found: ${postId}`);
      const parts = await ctx.db.query<{
        platform: string;
        part_index: number;
        text: string;
        delay_minutes: number;
        media_json: unknown;
        provider_options_json: unknown;
      }>(
        `SELECT platform, part_index, text, delay_minutes, media_json, provider_options_json
         FROM post_parts WHERE post_id = $1 ORDER BY platform ASC, part_index ASC`,
        [postId],
      );
      const threads = await ctx.db.query<{
        id: string;
        platform: string;
        part_index: number;
        anchor_start: number | null;
        anchor_end: number | null;
        selected_text: string | null;
        anchor_detached: unknown;
        status: "unresolved" | "resolved";
      }>(`SELECT * FROM comment_threads WHERE post_id = $1`, [postId]);

      const serializedParts = parts.map((p) => {
        const partThreads: CommentThreadAnchor[] = threads
          .filter((t) => t.platform === p.platform && Number(t.part_index) === Number(p.part_index))
          .map((t) => ({
            id: t.id,
            anchor_start: t.anchor_start,
            anchor_end: t.anchor_end,
            selected_text: t.selected_text,
            anchor_detached: toBool(t.anchor_detached),
            status: t.status,
          }));
        return {
          ...p,
          media_ids: parseJsonColumn<string[]>(p.media_json, []),
          provider_options: parseJsonColumn<Record<string, unknown>>(p.provider_options_json, {}),
          text: excludeMarkers ? p.text : serializeCommentThreads(p.text, partThreads),
        };
      });
      return { post, parts: serializedParts, comment_threads: threads };
    }

    case "posts.create": {
      assertNoApprovalTampering(args);
      const postId = `post_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
      const status = String(args.status ?? "working");
      if (FORBIDDEN_MCP_STATUSES.has(status)) {
        const err = new Error(`MCP cannot set status="${status}"`) as Error & { code?: string };
        err.code = "APPROVAL_BOUNDARY_VIOLATION";
        throw err;
      }
      await ctx.db.execute(
        `INSERT INTO posts (
           id, social_set_id, title, status, schedule_tz, scratchpad,
           rev, approval_seal, updated_by, created_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,1,NULL,'mcp',$7,$7)`,
        [
          postId,
          socialSetId,
          String(args.title ?? ""),
          status,
          String(args.schedule_tz ?? "America/New_York"),
          String(args.scratchpad ?? ""),
          nowIso,
        ],
      );
      const parts = (args.parts as Array<Record<string, unknown>> | undefined) ?? [];
      for (const p of parts) {
        const parsed = parseAndValidateCommentMarkers(String(p.text ?? ""), [], {});
        await ctx.db.execute(
          `INSERT INTO post_parts (
             post_id, platform, account_id, part_index, text, delay_minutes,
             media_json, provider_options_json, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            postId,
            String(p.platform ?? "x"),
            p.account_id ? String(p.account_id) : null,
            Number(p.part_index ?? 0),
            parsed.cleanText,
            Number(p.delay_minutes ?? 0),
            JSON.stringify(p.media_ids ?? []),
            JSON.stringify(p.provider_options ?? {}),
            nowIso,
          ],
        );
      }
      return { id: postId, status, rev: 1, approval_seal: null };
    }

    case "posts.update": {
      assertNoApprovalTampering(args);
      const postId = String(args.post_id ?? "");
      const post = await ctx.db.queryOne<{ id: string; status: string; rev: number }>(
        `SELECT id, status, rev FROM posts WHERE id = $1 AND social_set_id = $2`,
        [postId, socialSetId],
      );
      if (!post) throw new Error(`Post not found: ${postId}`);
      if (post.status === "publishing" || post.status === "posted") {
        throw new Error("Cannot edit post that is already publishing or posted");
      }
      const forceOverwrite = Boolean(args.force_overwrite_comments);
      const parts = (args.parts as Array<Record<string, unknown>> | undefined) ?? [];
      const existingThreads = await ctx.db.query<{
        id: string;
        platform: string;
        part_index: number;
        anchor_start: number | null;
        anchor_end: number | null;
        selected_text: string | null;
        anchor_detached: unknown;
        status: "unresolved" | "resolved";
      }>(`SELECT * FROM comment_threads WHERE post_id = $1`, [postId]);

      for (const p of parts) {
        const platform = String(p.platform ?? "x");
        const partIndex = Number(p.part_index ?? 0);
        const matchingThreads: CommentThreadAnchor[] = existingThreads
          .filter((t) => t.platform === platform && Number(t.part_index) === partIndex)
          .map((t) => ({
            id: t.id,
            anchor_start: t.anchor_start,
            anchor_end: t.anchor_end,
            selected_text: t.selected_text,
            anchor_detached: toBool(t.anchor_detached),
            status: t.status,
          }));

        const parsed = parseAndValidateCommentMarkers(String(p.text ?? ""), matchingThreads, {
          forceOverwriteComments: forceOverwrite,
        });

        await ctx.db.execute(
          `INSERT INTO post_parts (
             post_id, platform, account_id, part_index, text, delay_minutes,
             media_json, provider_options_json, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (post_id, platform, part_index) DO UPDATE
           SET text = EXCLUDED.text, delay_minutes = EXCLUDED.delay_minutes,
               media_json = EXCLUDED.media_json, provider_options_json = EXCLUDED.provider_options_json,
               updated_at = EXCLUDED.updated_at`,
          [
            postId,
            platform,
            p.account_id ? String(p.account_id) : null,
            partIndex,
            parsed.cleanText,
            Number(p.delay_minutes ?? 0),
            JSON.stringify(p.media_ids ?? []),
            JSON.stringify(p.provider_options ?? {}),
            nowIso,
          ],
        );

        for (const span of parsed.spans) {
          await ctx.db.execute(
            `UPDATE comment_threads
             SET anchor_start = $1, anchor_end = $2, selected_text = $3, anchor_detached = $4
             WHERE id = $5`,
            [span.anchor_start, span.anchor_end, span.selected_text, false, span.id],
          );
        }
        for (const detachedId of parsed.detachedIds) {
          await ctx.db.execute(
            `UPDATE comment_threads SET anchor_detached = $1 WHERE id = $2`,
            [true, detachedId],
          );
        }
      }

      const nextRev = Number(post.rev) + 1;
      await ctx.db.execute(
        `UPDATE posts
         SET title = COALESCE($1, title), rev = $2, approval_seal = NULL,
             approved_at = NULL, approved_by = NULL, approved_rev = NULL,
             updated_by = 'mcp', updated_at = $3
         WHERE id = $4`,
        [args.title !== undefined ? String(args.title) : null, nextRev, nowIso, postId],
      );
      return { id: postId, rev: nextRev, approval_seal: null };
    }

    case "posts.batch_create": {
      const items = (args.posts as Array<Record<string, unknown>> | undefined) ?? [];
      if (items.length > 50) throw new Error("posts.batch_create supports at most 50 posts");
      const created: unknown[] = [];
      for (const item of items) {
        created.push(await executeMcpTool(ctx, socialSetId, "posts.create", item, nowIso));
      }
      return { created };
    }

    case "posts.validate": {
      const platformParts = (args.platforms as Array<{ platform: string; parts: PartToPublish[] }>) ?? [];
      const mediaRows = await ctx.db.query<{
        id: string;
        public_url: string;
        mime: string;
        bytes: number;
        sha256: string;
        alt_text: string;
        width: number | null;
        height: number | null;
        duration_ms: number | null;
      }>(`SELECT id, public_url, mime, bytes, sha256, alt_text, width, height, duration_ms FROM media_assets WHERE social_set_id = $1`, [
        socialSetId,
      ]);
      const mediaMap = new Map<string, MediaAssetForProvider>(
        mediaRows.map((m) => [m.id, { ...m, bytes: Number(m.bytes) }]),
      );
      return validatePosts(ctx.providers, platformParts, mediaMap);
    }

    case "posts.plan": {
      const postId = String(args.post_id ?? "");
      const localWall = String(args.local_schedule_wall ?? "");
      const tz = String(args.schedule_tz ?? "America/New_York");
      const dueAt = localWall ? computeUtcDueAt(localWall, tz) : String(args.due_at ?? "");
      await ctx.db.execute(
        `UPDATE posts
         SET status = 'planned', local_schedule_wall = $1, schedule_tz = $2, due_at = $3,
             approval_seal = NULL, updated_by = 'mcp', updated_at = $4
         WHERE id = $5 AND social_set_id = $6`,
        [localWall || null, tz, dueAt || null, nowIso, postId, socialSetId],
      );
      return { post_id: postId, status: "planned", due_at: dueAt, auto_publishes: false };
    }

    case "posts.request_approval": {
      const postId = String(args.post_id ?? "");
      await ctx.db.execute(
        `UPDATE posts
         SET status = 'needs_you', approval_seal = NULL, updated_by = 'mcp', updated_at = $1
         WHERE id = $2 AND social_set_id = $3`,
        [nowIso, postId, socialSetId],
      );
      return {
        post_id: postId,
        status: "needs_you",
        message: "Queued for human approval in Marketing Studio, Rex, or Mobile PWA",
      };
    }

    case "media.upload_init": {
      const mediaId = randomUUID();
      const fileName = String(args.file_name ?? "upload.bin").replace(/[^a-zA-Z0-9._-]/g, "_");
      const key = `staging/${socialSetId}/${mediaId}/${fileName}`;
      const presigned = presignR2PutUrl(ctx.r2Config, key, { expiresSeconds: 3600 });
      await ctx.db.execute(
        `INSERT INTO media_assets (
           id, social_set_id, r2_key, public_url, mime, bytes, sha256, alt_text,
           status, expires_at, created_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9,$10,$10)`,
        [
          mediaId,
          socialSetId,
          presigned.r2Key,
          presigned.publicUrl,
          String(args.mime ?? "application/octet-stream"),
          Number(args.bytes ?? 1),
          String(args.sha256 ?? ""),
          String(args.alt_text ?? ""),
          presigned.expiresAt,
          nowIso,
        ],
      );
      return { media_id: mediaId, upload_url: presigned.uploadUrl, expires_at: presigned.expiresAt };
    }

    case "media.status": {
      return ctx.db.queryOne(
        `SELECT id, status, error_reason, mime, bytes, sha256, public_url, alt_text
         FROM media_assets WHERE id = $1 AND social_set_id = $2`,
        [String(args.media_id ?? ""), socialSetId],
      );
    }

    case "queue.get": {
      return ctx.db.query(
        `SELECT id, title, status, local_schedule_wall, schedule_tz, due_at, rev
         FROM posts WHERE social_set_id = $1 AND status IN ('planned','scheduled','needs_you')
         ORDER BY due_at ASC`,
        [socialSetId],
      );
    }

    case "queue.schedule_get": {
      return ctx.db.query(
        `SELECT * FROM queue_schedule_rules WHERE social_set_id = $1 ORDER BY weekday, hour, minute`,
        [socialSetId],
      );
    }

    case "queue.schedule_put": {
      const rules = (args.rules as Array<Record<string, unknown>> | undefined) ?? [];
      await ctx.db.execute(`DELETE FROM queue_schedule_rules WHERE social_set_id = $1`, [socialSetId]);
      for (const r of rules) {
        await ctx.db.execute(
          `INSERT INTO queue_schedule_rules (
             id, social_set_id, platform, weekday, hour, minute, jitter_minutes, tag_filter, enabled
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            String(r.id ?? randomUUID()),
            socialSetId,
            r.platform ? String(r.platform) : null,
            String(r.weekday),
            Number(r.hour),
            Number(r.minute),
            Number(r.jitter_minutes ?? 0),
            r.tag_filter ? String(r.tag_filter) : null,
            r.enabled !== false,
          ],
        );
      }
      return { count: rules.length };
    }

    case "comments.list": {
      return ctx.db.query(`SELECT * FROM comment_threads WHERE post_id = $1 ORDER BY created_at ASC`, [
        String(args.post_id ?? ""),
      ]);
    }

    case "comments.create": {
      const threadId = randomUUID().toLowerCase();
      const msgId = randomUUID().toLowerCase();
      await ctx.db.execute(
        `INSERT INTO comment_threads (
           id, post_id, platform, part_index, anchor_start, anchor_end, selected_text,
           anchor_detached, status, created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unresolved',$9)`,
        [
          threadId,
          String(args.post_id),
          String(args.platform ?? "x"),
          Number(args.part_index ?? 0),
          args.anchor_start !== undefined ? Number(args.anchor_start) : null,
          args.anchor_end !== undefined ? Number(args.anchor_end) : null,
          args.selected_text !== undefined ? String(args.selected_text) : null,
          false,
          nowIso,
        ],
      );
      await ctx.db.execute(
        `INSERT INTO comment_messages (id, thread_id, author, text, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$5)`,
        [msgId, threadId, String(args.author ?? "mcp"), String(args.text ?? ""), nowIso],
      );
      return { thread_id: threadId, message_id: msgId };
    }

    case "comments.reply": {
      const msgId = randomUUID().toLowerCase();
      await ctx.db.execute(
        `INSERT INTO comment_messages (id, thread_id, author, text, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$5)`,
        [msgId, String(args.thread_id), String(args.author ?? "mcp"), String(args.text ?? ""), nowIso],
      );
      return { message_id: msgId };
    }

    case "comments.resolve": {
      await ctx.db.execute(
        `UPDATE comment_threads SET status = 'resolved', resolved_at = $1 WHERE id = $2`,
        [nowIso, String(args.thread_id)],
      );
      return { thread_id: String(args.thread_id), status: "resolved" };
    }

    case "engagements.list": {
      return ctx.db.query(`SELECT * FROM post_engagements WHERE parent_post_id = $1`, [
        String(args.post_id ?? ""),
      ]);
    }

    case "engagements.create": {
      const id = `eng_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
      await ctx.db.execute(
        `INSERT INTO post_engagements (
           id, parent_post_id, child_post_id, target_account_id, kind,
           offset_seconds, threshold_metric, threshold_value, unrepost_after_seconds,
           follows_parent, config_json, state, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'waiting',$12)`,
        [
          id,
          String(args.parent_post_id),
          args.child_post_id ? String(args.child_post_id) : null,
          args.target_account_id ? String(args.target_account_id) : null,
          String(args.kind),
          Number(args.offset_seconds ?? 0),
          args.threshold_metric ? String(args.threshold_metric) : null,
          args.threshold_value !== undefined ? Number(args.threshold_value) : null,
          args.unrepost_after_seconds !== undefined ? Number(args.unrepost_after_seconds) : null,
          args.follows_parent !== false,
          JSON.stringify(args.config ?? {}),
          nowIso,
        ],
      );
      return { id, state: "waiting" };
    }

    case "engagements.delete": {
      await ctx.db.execute(`DELETE FROM post_engagements WHERE id = $1`, [String(args.id ?? "")]);
      return { deleted: true };
    }

    case "analytics.posts": {
      return ctx.db.query(
        `SELECT pr.* FROM post_results pr
         JOIN posts p ON p.id = pr.post_id
         WHERE p.social_set_id = $1
         ORDER BY pr.measured_at ASC`,
        [socialSetId],
      );
    }

    case "analytics.followers": {
      return ctx.db.query(
        `SELECT * FROM follower_snapshots WHERE social_set_id = $1 ORDER BY day ASC`,
        [socialSetId],
      );
    }

    default:
      throw new Error(`Unknown MCP tool: ${toolName}`);
  }
}

function assertNoApprovalTampering(args: Record<string, unknown>): void {
  if (
    args.approval_seal !== undefined ||
    args.approved_at !== undefined ||
    args.approved_by !== undefined ||
    (typeof args.status === "string" && FORBIDDEN_MCP_STATUSES.has(args.status))
  ) {
    const err = new Error(
      "MCP cannot mint approval_seal or set scheduled/publishing/posted status directly. Use posts.request_approval.",
    ) as Error & { code?: string };
    err.code = "APPROVAL_BOUNDARY_VIOLATION";
    throw err;
  }
}
