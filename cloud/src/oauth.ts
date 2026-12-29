import { createHash, randomBytes } from "node:crypto";
import { toBytes, type Db } from "./db.ts";
import type { TokenVault } from "./vault.ts";

export const X_OAUTH_SCOPES = [
  "tweet.read",
  "tweet.write",
  "users.read",
  "media.write",
  "offline.access",
] as const;

export const SPARE_MS = 600_000; // 10 minutes proactive refresh margin
export const KEEPALIVE_IDLE_DAYS = 60;
export const X_REFRESH_IDLE_DAYS = 180;
export const RACE_GUARD_BACKOFFS_MS = [300, 900, 2100] as const;

export interface OAuthSecretPayload {
  access_token: string;
  refresh_token?: string;
  client_secret?: string;
  extra?: Record<string, string>;
}

export interface ValidTokenResult {
  accountId: string;
  platform: string;
  handle: string;
  socialSetId: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: string | null;
  refreshed: boolean;
  recoveredFromRace: boolean;
}

export class AccountDisconnectedError extends Error {
  readonly accountId: string;
  constructor(accountId: string, message: string) {
    super(message);
    this.name = "AccountDisconnectedError";
    this.accountId = accountId;
  }
}

export class OAuthRefreshError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = "OAuthRefreshError";
    this.retryable = retryable;
  }
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string; method: "S256" } {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
  return { codeVerifier, codeChallenge, method: "S256" };
}

export function buildXAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scopes?: readonly string[];
}): string {
  const u = new URL("https://x.com/i/oauth2/authorize");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", params.clientId);
  u.searchParams.set("redirect_uri", params.redirectUri);
  u.searchParams.set("scope", (params.scopes ?? X_OAUTH_SCOPES).join(" "));
  u.searchParams.set("state", params.state);
  u.searchParams.set("code_challenge", params.codeChallenge);
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

export async function exchangeXAuthorizationCode(
  params: {
    clientId: string;
    clientSecret?: string;
    code: string;
    redirectUri: string;
    codeVerifier: string;
    tokenEndpoint?: string;
  },
  fetchFn: typeof fetch = fetch,
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
}> {
  const endpoint = params.tokenEndpoint ?? "https://api.x.com/2/oauth2/token";
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
    client_id: params.clientId,
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (params.clientSecret) {
    headers.Authorization = `Basic ${Buffer.from(`${params.clientId}:${params.clientSecret}`).toString("base64")}`;
  }
  const res = await fetchFn(endpoint, { method: "POST", headers, body: body.toString() });
  if (!res.ok) {
    const text = await res.text();
    throw new OAuthRefreshError(`X OAuth code exchange failed (${res.status}): ${text}`, res.status >= 500);
  }
  return (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope: string;
  };
}

interface OAuthAccountDbRow {
  id: string;
  social_set_id: string;
  platform: string;
  handle: string;
  client_id: string;
  vault_key_version: number;
  secrets_nonce: Uint8Array;
  secrets_ciphertext: Uint8Array;
  token_expires_at: string | null;
  refresh_expires_at: string | null;
  status: string;
  last_refreshed_at: string;
}

export interface OAuthRuntimeOptions {
  fetchFn?: typeof fetch;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  tokenEndpoints?: Record<string, string>;
  raceBackoffsMs?: readonly number[];
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tokenEndpointForPlatform(platform: string, overrides?: Record<string, string>): string {
  if (overrides?.[platform]) return overrides[platform]!;
  switch (platform) {
    case "x":
      return "https://api.x.com/2/oauth2/token";
    case "linkedin":
      return "https://www.linkedin.com/oauth/v2/accessToken";
    case "mastodon":
      return "https://mastodon.social/oauth/token";
    default:
      return "https://api.x.com/2/oauth2/token";
  }
}

function needsProactiveRefresh(tokenExpiresAt: string | null, nowMs: number): boolean {
  if (!tokenExpiresAt) return false;
  const expMs = Date.parse(tokenExpiresAt);
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs + SPARE_MS;
}

function decryptRow(vault: TokenVault, row: OAuthAccountDbRow): OAuthSecretPayload {
  return vault.decryptJson<OAuthSecretPayload>(
    {
      version: Number(row.vault_key_version),
      nonce: toBytes(row.secrets_nonce),
      ciphertext: toBytes(row.secrets_ciphertext),
    },
    {
      accountId: row.id,
      platform: row.platform,
      socialSetId: row.social_set_id,
    },
  );
}

/**
 * Returns a valid decrypted access token for an OAuth account, proactively rotating
 * within SPARE_MS (600s) under a per-account DB lock + double-checked expiry +
 * 3x DB re-read backoff race guard (300ms / 900ms / 2100ms).
 */
export async function getValidAccessToken(
  db: Db,
  vault: TokenVault,
  accountId: string,
  options: OAuthRuntimeOptions & { forceRefresh?: boolean } = {},
): Promise<ValidTokenResult> {
  const nowFn = options.now ?? (() => new Date());
  const fetchFn = options.fetchFn ?? fetch;
  const sleepFn = options.sleep ?? defaultSleep;
  const raceBackoffs = options.raceBackoffsMs ?? RACE_GUARD_BACKOFFS_MS;

  const initial = await db.queryOne<OAuthAccountDbRow>(
    `SELECT id, social_set_id, platform, handle, client_id, vault_key_version,
            secrets_nonce, secrets_ciphertext, token_expires_at, refresh_expires_at,
            status, last_refreshed_at
     FROM oauth_accounts WHERE id = $1`,
    [accountId],
  );
  if (!initial) {
    throw new AccountDisconnectedError(accountId, `OAuth account ${accountId} not found`);
  }
  if (initial.status === "revoked") {
    throw new AccountDisconnectedError(accountId, `OAuth account ${accountId} is revoked`);
  }

  const nowMs = nowFn().getTime();
  if (!options.forceRefresh && !needsProactiveRefresh(initial.token_expires_at, nowMs)) {
    const secrets = decryptRow(vault, initial);
    return {
      accountId: initial.id,
      platform: initial.platform,
      handle: initial.handle,
      socialSetId: initial.social_set_id,
      accessToken: secrets.access_token,
      refreshToken: secrets.refresh_token,
      expiresAt: initial.token_expires_at,
      refreshed: false,
      recoveredFromRace: false,
    };
  }

  let raceCheckRefreshedAt: string | null = null;
  let refreshFailureDetail = "";

  const lockedResult = await db.withAccountLock(accountId, async (tx) => {
    const fresh = await tx.queryOne<OAuthAccountDbRow>(
      `SELECT id, social_set_id, platform, handle, client_id, vault_key_version,
              secrets_nonce, secrets_ciphertext, token_expires_at, refresh_expires_at,
              status, last_refreshed_at
       FROM oauth_accounts WHERE id = $1`,
      [accountId],
    );
    if (!fresh) {
      throw new AccountDisconnectedError(accountId, `OAuth account ${accountId} not found`);
    }
    const lockNow = nowFn();
    // Double-check inside lock: another worker may have rotated while we waited.
    if (!options.forceRefresh && !needsProactiveRefresh(fresh.token_expires_at, lockNow.getTime())) {
      const secrets = decryptRow(vault, fresh);
      return {
        accountId: fresh.id,
        platform: fresh.platform,
        handle: fresh.handle,
        socialSetId: fresh.social_set_id,
        accessToken: secrets.access_token,
        refreshToken: secrets.refresh_token,
        expiresAt: fresh.token_expires_at,
        refreshed: false,
        recoveredFromRace: false,
      } satisfies ValidTokenResult;
    }

    const secrets = decryptRow(vault, fresh);
    if (!secrets.refresh_token) {
      if (fresh.platform === "x" || fresh.platform === "linkedin") {
        await tx.execute(
          `UPDATE oauth_accounts SET status = 'needs_reconnect', refresh_needed = $1, updated_at = $2 WHERE id = $3`,
          [true, lockNow.toISOString(), accountId],
        );
        throw new AccountDisconnectedError(accountId, `Missing refresh_token for ${accountId}`);
      }
      return {
        accountId: fresh.id,
        platform: fresh.platform,
        handle: fresh.handle,
        socialSetId: fresh.social_set_id,
        accessToken: secrets.access_token,
        refreshToken: secrets.refresh_token,
        expiresAt: fresh.token_expires_at,
        refreshed: false,
        recoveredFromRace: false,
      } satisfies ValidTokenResult;
    }

    const endpoint = tokenEndpointForPlatform(fresh.platform, options.tokenEndpoints);
    const form = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: secrets.refresh_token,
      client_id: fresh.client_id,
    });
    const headers: Record<string, string> = {
      "Content-Type": "application/x-www-form-urlencoded",
    };
    if (secrets.client_secret) {
      headers.Authorization = `Basic ${Buffer.from(`${fresh.client_id}:${secrets.client_secret}`).toString("base64")}`;
    }

    const res = await fetchFn(endpoint, {
      method: "POST",
      headers,
      body: form.toString(),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in?: number;
      };
      const expiresInSec = Number(json.expires_in ?? 7200);
      const nextExpiresAt = new Date(lockNow.getTime() + expiresInSec * 1000).toISOString();
      const nextRefreshExpiresAt = new Date(
        lockNow.getTime() + X_REFRESH_IDLE_DAYS * 86400 * 1000,
      ).toISOString();
      const updatedSecrets: OAuthSecretPayload = {
        ...secrets,
        access_token: json.access_token,
        refresh_token: json.refresh_token ?? secrets.refresh_token,
      };
      const encrypted = vault.encryptJson(updatedSecrets, {
        accountId: fresh.id,
        platform: fresh.platform,
        socialSetId: fresh.social_set_id,
      });
      const refreshedIso = lockNow.toISOString();
      await tx.execute(
        `UPDATE oauth_accounts
         SET vault_key_version = $1,
             secrets_nonce = $2,
             secrets_ciphertext = $3,
             token_expires_at = $4,
             refresh_expires_at = $5,
             refresh_needed = $6,
             status = 'active',
             last_refreshed_at = $7,
             updated_at = $7
         WHERE id = $8`,
        [
          encrypted.version,
          encrypted.nonce,
          encrypted.ciphertext,
          nextExpiresAt,
          nextRefreshExpiresAt,
          false,
          refreshedIso,
          fresh.id,
        ],
      );
      return {
        accountId: fresh.id,
        platform: fresh.platform,
        handle: fresh.handle,
        socialSetId: fresh.social_set_id,
        accessToken: updatedSecrets.access_token,
        refreshToken: updatedSecrets.refresh_token,
        expiresAt: nextExpiresAt,
        refreshed: true,
        recoveredFromRace: false,
      } satisfies ValidTokenResult;
    }

    const bodyText = await res.text();
    if (res.status >= 500 || res.status === 429) {
      throw new OAuthRefreshError(
        `Transient OAuth refresh error (${res.status}): ${bodyText}`,
        true,
      );
    }

    // 400 / 401 (e.g. invalid_grant on single-use refresh token rotation):
    // exit lock cleanly and invoke 3x DB re-read race guard before marking needs_reconnect.
    raceCheckRefreshedAt = fresh.last_refreshed_at;
    refreshFailureDetail = `HTTP ${res.status}: ${bodyText}`;
    return null;
  });

  if (lockedResult) {
    return lockedResult;
  }

  // 3x DB re-read backoff race guard (300ms -> 900ms -> 2100ms)
  for (const delayMs of raceBackoffs) {
    await sleepFn(delayMs);
    const reread = await db.queryOne<OAuthAccountDbRow>(
      `SELECT id, social_set_id, platform, handle, client_id, vault_key_version,
              secrets_nonce, secrets_ciphertext, token_expires_at, refresh_expires_at,
              status, last_refreshed_at
       FROM oauth_accounts WHERE id = $1`,
      [accountId],
    );
    if (!reread) break;
    const checkNowMs = nowFn().getTime();
    if (
      reread.last_refreshed_at !== raceCheckRefreshedAt &&
      !needsProactiveRefresh(reread.token_expires_at, checkNowMs)
    ) {
      const secrets = decryptRow(vault, reread);
      return {
        accountId: reread.id,
        platform: reread.platform,
        handle: reread.handle,
        socialSetId: reread.social_set_id,
        accessToken: secrets.access_token,
        refreshToken: secrets.refresh_token,
        expiresAt: reread.token_expires_at,
        refreshed: false,
        recoveredFromRace: true,
      };
    }
  }

  await db.execute(
    `UPDATE oauth_accounts
     SET status = 'needs_reconnect', refresh_needed = $1, updated_at = $2
     WHERE id = $3`,
    [true, nowFn().toISOString(), accountId],
  );
  throw new AccountDisconnectedError(
    accountId,
    `OAuth refresh rejected after 3x race-guard re-reads (${refreshFailureDetail})`,
  );
}

/**
 * Executes a finalize/publish step and, if the provider returns AuthRefreshNeeded
 * (for example after a 20-minute video transcode poll), forces a locked token refresh
 * and repeats the finalize call once without re-uploading cached media.
 */
export async function refreshRepeatInFinalize<T extends { kind: string }>(
  db: Db,
  vault: TokenVault,
  accountId: string,
  operation: (token: ValidTokenResult) => Promise<T>,
  options: OAuthRuntimeOptions = {},
): Promise<{ result: T; token: ValidTokenResult; repeatedAfterRefresh: boolean }> {
  const token = await getValidAccessToken(db, vault, accountId, options);
  const first = await operation(token);
  if (first.kind !== "AuthRefreshNeeded") {
    return { result: first, token, repeatedAfterRefresh: false };
  }
  const refreshed = await getValidAccessToken(db, vault, accountId, {
    ...options,
    forceRefresh: true,
  });
  const second = await operation(refreshed);
  return { result: second, token: refreshed, repeatedAfterRefresh: true };
}

/**
 * 60-day idle keepalive preventing X's 180-day idle refresh-token expiry.
 */
export async function runIdleKeepalive(
  db: Db,
  vault: TokenVault,
  options: OAuthRuntimeOptions & { idleDays?: number } = {},
): Promise<{ refreshed: string[]; failed: Array<{ accountId: string; error: string }> }> {
  const now = (options.now ?? (() => new Date()))();
  const idleDays = options.idleDays ?? KEEPALIVE_IDLE_DAYS;
  const cutoffIso = new Date(now.getTime() - idleDays * 86400 * 1000).toISOString();

  const staleAccounts = await db.query<{ id: string }>(
    `SELECT id FROM oauth_accounts
     WHERE status = 'active' AND last_refreshed_at <= $1`,
    [cutoffIso],
  );

  const refreshed: string[] = [];
  const failed: Array<{ accountId: string; error: string }> = [];

  for (const row of staleAccounts) {
    try {
      await getValidAccessToken(db, vault, row.id, {
        ...options,
        forceRefresh: true,
      });
      refreshed.push(row.id);
    } catch (err) {
      failed.push({ accountId: row.id, error: (err as Error).message });
    }
  }
  return { refreshed, failed };
}
