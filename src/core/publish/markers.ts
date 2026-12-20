// mktg: Shared publish sent-marker idempotency across adapters

import { createHash, randomBytes } from "node:crypto";
import { dirname } from "node:path";
import { mkdir, open, readFile, rename, rmdir, unlink, writeFile } from "node:fs/promises";

export type SentEntry = {
  readonly postedAt: string;
  readonly providers: readonly string[];
  readonly state?: "pending";
  readonly remoteId?: string;
};

export type SentMarker<TCatalog extends string = string> = {
  readonly version: 1;
  readonly campaign: string;
  readonly catalog: TCatalog;
  readonly sent: Record<string, SentEntry>;
};

// Stable hash across runs: campaign + content + sorted(integration_ids) [+ optional mediaSha256].
// Double-delimiter prevents field smuggling via "||" in content.
export const sentMarkerKey = (
  campaign: string,
  content: string,
  integrationIds: readonly string[],
  mediaHashes?: readonly string[],
): string => {
  const ids = [...integrationIds].sort().join("|");
  const base = `${campaign}||${content}||${ids}`;
  const buf = mediaHashes && mediaHashes.length > 0 ? `${base}||${[...mediaHashes].sort().join("|")}` : base;
  return createHash("sha256").update(buf).digest("hex");
};

export const emptySentMarker = <TCatalog extends string>(campaign: string, catalog: TCatalog): SentMarker<TCatalog> => ({
  version: 1,
  campaign,
  catalog,
  sent: {},
});

const isSentMarker = <TCatalog extends string>(v: unknown, catalog: TCatalog): v is SentMarker<TCatalog> => {
  if (!v || typeof v !== "object") return false;
  const m = v as Record<string, unknown>;
  if (m.version !== 1) return false;
  if (typeof m.campaign !== "string") return false;
  if (m.catalog !== catalog) return false;
  if (!m.sent || typeof m.sent !== "object" || Array.isArray(m.sent)) return false;
  for (const entry of Object.values(m.sent as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") return false;
    const e = entry as Record<string, unknown>;
    if (typeof e.postedAt !== "string") return false;
    if (!Array.isArray(e.providers) || !e.providers.every((p) => typeof p === "string")) return false;
    if (e.state !== undefined && e.state !== "pending") return false;
    if (e.remoteId !== undefined && typeof e.remoteId !== "string") return false;
  }
  return true;
};

export type SentMarkerRead<TCatalog extends string = string> =
  | { readonly state: "missing" | "present"; readonly marker: SentMarker<TCatalog> }
  | { readonly state: "corrupt"; readonly marker: null; readonly detail: string };

/**
 * Read the sent-marker without changing anything. A corrupt file is reported,
 * never archived or replaced: it may record items already sent externally.
 */
export const readSentMarker = async <TCatalog extends string>(
  path: string,
  campaign: string,
  catalog: TCatalog,
): Promise<SentMarkerRead<TCatalog>> => {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { state: "missing", marker: emptySentMarker(campaign, catalog) };
    return { state: "corrupt", marker: null, detail: e instanceof Error ? e.message : String(e) };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return { state: "corrupt", marker: null, detail: e instanceof Error ? e.message : String(e) };
  }
  if (!isSentMarker(parsed, catalog)) return { state: "corrupt", marker: null, detail: "shape mismatch" };
  if (parsed.campaign !== campaign) return { state: "present", marker: emptySentMarker(campaign, catalog) };
  return { state: "present", marker: parsed };
};

/** Write the whole marker atomically: unique temp file, then rename. */
export const persistSentMarker = async <TCatalog extends string>(path: string, marker: SentMarker<TCatalog>): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(marker, null, 2));
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
};

export type MarkerLock =
  | { readonly ok: true; readonly release: () => Promise<void> }
  | { readonly ok: false; readonly detail: string };

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

const tryCreateLock = async (lockPath: string): Promise<boolean> => {
  try {
    const handle = await open(lockPath, "wx");
    try { await handle.writeFile(String(process.pid)); } finally { await handle.close(); }
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
};

/**
 * Hold `<marker>.lock` (O_EXCL) for a confirmed run, taking over stale locks
 * from dead PIDs. Removes empty directories created by this call on release.
 */
export const acquireMarkerLock = async (markerPath: string, adapterLabel = "Postiz"): Promise<MarkerLock> => {
  const lockPath = `${markerPath}.lock`;
  const dir = dirname(markerPath);
  let created: string | undefined;
  try {
    created = await mkdir(dir, { recursive: true });
    let acquired = await tryCreateLock(lockPath);
    if (!acquired) {
      const holder = Number.parseInt((await readFile(lockPath, "utf8").catch(() => "")).trim(), 10);
      if (Number.isInteger(holder) && holder > 0 && !isAlive(holder)) {
        await unlink(lockPath).catch(() => {});
        acquired = await tryCreateLock(lockPath);
      }
      if (!acquired) {
        return {
          ok: false,
          detail: `Another mktg publish run${Number.isInteger(holder) && holder > 0 ? ` (pid ${holder})` : ""} is sending this campaign to ${adapterLabel} (lock ${lockPath}). Nothing was sent. Wait for it to finish; if no run is active, delete the lock file and re-run.`,
        };
      }
    }
  } catch (e) {
    return { ok: false, detail: `Could not lock the sent-marker (${lockPath}): ${e instanceof Error ? e.message : String(e)}. Nothing was sent.` };
  }
  return {
    ok: true,
    release: async () => {
      await unlink(lockPath).catch(() => {});
      if (created === undefined) return;
      for (let d = dir; d.length >= created.length; d = dirname(d)) {
        try { await rmdir(d); } catch { break; }
        if (d === created) break;
      }
    },
  };
};

export const removeSentMarker = async (path: string): Promise<void> => {
  await unlink(path).catch(() => {});
};

export const markerFilePath = (cwd: string, campaign: string, catalog: string): string => {
  const safe = /^[a-z0-9][a-z0-9._-]{0,127}$/.test(campaign)
    ? campaign
    : `campaign-${createHash("sha256").update(campaign).digest("hex").slice(0, 16)}`;
  return `${cwd}/.mktg/publish/${safe}-${catalog}.json`;
};
