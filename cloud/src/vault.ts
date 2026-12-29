import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Db } from "./db.ts";

export class VaultConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaultConfigurationError";
  }
}

export class VaultDecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaultDecryptionError";
  }
}

export interface VaultAccountAad {
  accountId: string;
  platform: string;
  socialSetId: string;
}

export interface EncryptedBlob {
  version: number;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
}

const NONCE_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;

export function buildVaultAad(version: number, ctx: VaultAccountAad): string {
  return `mktg-vault:v${version}|${ctx.accountId}|${ctx.platform}|${ctx.socialSetId}`;
}

export function decodeMasterKey(raw: string, label: string): Buffer {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new VaultConfigurationError(`Master key ${label} is empty`);
  }
  let buf: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    buf = Buffer.from(trimmed, "hex");
  } else {
    buf = Buffer.from(trimmed, "base64");
  }
  if (buf.length !== KEY_BYTES) {
    throw new VaultConfigurationError(
      `Master key ${label} must decode to exactly ${KEY_BYTES} bytes (got ${buf.length})`,
    );
  }
  return buf;
}

export class TokenVault {
  readonly activeVersion: number;
  private readonly keys: Map<number, Buffer>;

  constructor(keys: Map<number, Buffer>, activeVersion: number) {
    if (!Number.isInteger(activeVersion) || activeVersion < 1) {
      throw new VaultConfigurationError(
        `Invalid MKTG_VAULT_ACTIVE_VERSION: ${String(activeVersion)}`,
      );
    }
    const activeKey = keys.get(activeVersion);
    if (!activeKey || activeKey.length !== KEY_BYTES) {
      throw new VaultConfigurationError(
        `Missing 32-byte AES-256-GCM master key for active version ${activeVersion} (MKTG_VAULT_KEY_V${activeVersion})`,
      );
    }
    for (const [ver, key] of keys.entries()) {
      if (!Number.isInteger(ver) || ver < 1 || key.length !== KEY_BYTES) {
        throw new VaultConfigurationError(
          `Invalid vault key entry for version ${String(ver)}`,
        );
      }
    }
    this.activeVersion = activeVersion;
    this.keys = new Map(keys);
  }

  static fromEnv(env: Record<string, string | undefined> = process.env): TokenVault {
    const rawVersion = env.MKTG_VAULT_ACTIVE_VERSION ?? "1";
    const activeVersion = Number.parseInt(rawVersion, 10);
    if (!Number.isInteger(activeVersion) || activeVersion < 1 || String(activeVersion) !== rawVersion.trim()) {
      throw new VaultConfigurationError(
        `Invalid MKTG_VAULT_ACTIVE_VERSION="${rawVersion}"`,
      );
    }
    const keys = new Map<number, Buffer>();
    for (const [k, v] of Object.entries(env)) {
      const m = /^MKTG_VAULT_KEY_V(\d+)$/.exec(k);
      if (!m || !v) continue;
      const ver = Number.parseInt(m[1]!, 10);
      keys.set(ver, decodeMasterKey(v, k));
    }
    if (!keys.has(activeVersion)) {
      throw new VaultConfigurationError(
        `Vault fail-closed: MKTG_VAULT_KEY_V${activeVersion} is required`,
      );
    }
    return new TokenVault(keys, activeVersion);
  }

  hasVersion(version: number): boolean {
    return this.keys.has(version);
  }

  encryptBytes(
    plaintext: Uint8Array,
    aadContext: VaultAccountAad,
    version: number = this.activeVersion,
  ): EncryptedBlob {
    const key = this.keys.get(version);
    if (!key) {
      throw new VaultConfigurationError(`Vault key version ${version} is not loaded`);
    }
    const nonce = randomBytes(NONCE_BYTES);
    const aad = Buffer.from(buildVaultAad(version, aadContext), "utf8");
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(aad);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    const combined = Buffer.concat([encrypted, tag]);
    return {
      version,
      nonce: new Uint8Array(nonce),
      ciphertext: new Uint8Array(combined),
    };
  }

  decryptBytes(record: EncryptedBlob, aadContext: VaultAccountAad): Uint8Array {
    const key = this.keys.get(record.version);
    if (!key) {
      throw new VaultDecryptionError(`Vault key version ${record.version} is not loaded`);
    }
    if (record.nonce.byteLength !== NONCE_BYTES) {
      throw new VaultDecryptionError(
        `Invalid GCM nonce length: expected ${NONCE_BYTES}, got ${record.nonce.byteLength}`,
      );
    }
    if (record.ciphertext.byteLength < AUTH_TAG_BYTES) {
      throw new VaultDecryptionError("Ciphertext shorter than 16-byte GCM authentication tag");
    }
    const cipherBuf = Buffer.from(
      record.ciphertext.buffer,
      record.ciphertext.byteOffset,
      record.ciphertext.byteLength - AUTH_TAG_BYTES,
    );
    const tagBuf = Buffer.from(
      record.ciphertext.buffer,
      record.ciphertext.byteOffset + record.ciphertext.byteLength - AUTH_TAG_BYTES,
      AUTH_TAG_BYTES,
    );
    const aad = Buffer.from(buildVaultAad(record.version, aadContext), "utf8");
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, record.nonce);
      decipher.setAAD(aad);
      decipher.setAuthTag(tagBuf);
      const plain = Buffer.concat([decipher.update(cipherBuf), decipher.final()]);
      return new Uint8Array(plain);
    } catch (err) {
      throw new VaultDecryptionError(
        `AES-256-GCM decryption failed (tampered ciphertext, nonce, or AAD): ${(err as Error).message}`,
      );
    }
  }

  encryptJson<T>(
    payload: T,
    aadContext: VaultAccountAad,
    version: number = this.activeVersion,
  ): EncryptedBlob {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    return this.encryptBytes(bytes, aadContext, version);
  }

  decryptJson<T>(record: EncryptedBlob, aadContext: VaultAccountAad): T {
    const bytes = this.decryptBytes(record, aadContext);
    try {
      return JSON.parse(new TextDecoder().decode(bytes)) as T;
    } catch (err) {
      throw new VaultDecryptionError(`Decrypted vault payload is not valid JSON: ${(err as Error).message}`);
    }
  }

  rotate(
    record: EncryptedBlob,
    aadContext: VaultAccountAad,
    targetVersion: number = this.activeVersion,
  ): EncryptedBlob {
    const plaintext = this.decryptBytes(record, aadContext);
    return this.encryptBytes(plaintext, aadContext, targetVersion);
  }

  async rotateDatabaseRows(
    db: Db,
    targetVersion: number = this.activeVersion,
  ): Promise<{ oauthAccounts: number; syncDevices: number; webhooks: number }> {
    if (!this.hasVersion(targetVersion)) {
      throw new VaultConfigurationError(`Target key version ${targetVersion} is not loaded`);
    }
    let oauthCount = 0;
    let deviceCount = 0;
    let webhookCount = 0;

    const accounts = await db.query<{
      id: string;
      social_set_id: string;
      platform: string;
      vault_key_version: number;
      secrets_nonce: Uint8Array;
      secrets_ciphertext: Uint8Array;
    }>(
      `SELECT id, social_set_id, platform, vault_key_version, secrets_nonce, secrets_ciphertext
       FROM oauth_accounts WHERE vault_key_version != $1`,
      [targetVersion],
    );
    for (const row of accounts) {
      const rotated = this.rotate(
        {
          version: row.vault_key_version,
          nonce: new Uint8Array(row.secrets_nonce),
          ciphertext: new Uint8Array(row.secrets_ciphertext),
        },
        { accountId: row.id, platform: row.platform, socialSetId: row.social_set_id },
        targetVersion,
      );
      await db.execute(
        `UPDATE oauth_accounts
         SET vault_key_version = $1, secrets_nonce = $2, secrets_ciphertext = $3, updated_at = $4
         WHERE id = $5`,
        [rotated.version, rotated.nonce, rotated.ciphertext, new Date().toISOString(), row.id],
      );
      oauthCount++;
    }

    const devices = await db.query<{
      device_id: string;
      social_set_id: string;
      kind: string;
      vault_key_version: number;
      credential_nonce: Uint8Array;
      credential_blob: Uint8Array;
    }>(
      `SELECT device_id, social_set_id, kind, vault_key_version, credential_nonce, credential_blob
       FROM sync_devices WHERE vault_key_version != $1`,
      [targetVersion],
    );
    for (const row of devices) {
      const rotated = this.rotate(
        {
          version: row.vault_key_version,
          nonce: new Uint8Array(row.credential_nonce),
          ciphertext: new Uint8Array(row.credential_blob),
        },
        { accountId: row.device_id, platform: row.kind, socialSetId: row.social_set_id },
        targetVersion,
      );
      await db.execute(
        `UPDATE sync_devices
         SET vault_key_version = $1, credential_nonce = $2, credential_blob = $3
         WHERE device_id = $4`,
        [rotated.version, rotated.nonce, rotated.ciphertext, row.device_id],
      );
      deviceCount++;
    }

    const hooks = await db.query<{
      id: string;
      social_set_id: string;
      vault_key_version: number;
      secret_nonce: Uint8Array;
      secret_ciphertext: Uint8Array;
    }>(
      `SELECT id, social_set_id, vault_key_version, secret_nonce, secret_ciphertext
       FROM webhooks WHERE vault_key_version != $1`,
      [targetVersion],
    );
    for (const row of hooks) {
      const rotated = this.rotate(
        {
          version: row.vault_key_version,
          nonce: new Uint8Array(row.secret_nonce),
          ciphertext: new Uint8Array(row.secret_ciphertext),
        },
        { accountId: row.id, platform: "webhook", socialSetId: row.social_set_id },
        targetVersion,
      );
      await db.execute(
        `UPDATE webhooks
         SET vault_key_version = $1, secret_nonce = $2, secret_ciphertext = $3
         WHERE id = $4`,
        [rotated.version, rotated.nonce, rotated.ciphertext, row.id],
      );
      webhookCount++;
    }

    return { oauthAccounts: oauthCount, syncDevices: deviceCount, webhooks: webhookCount };
  }
}
