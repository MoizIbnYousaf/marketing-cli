// mktg — Typefully publish adapter (API v2)
//
// Typefully retired API v1 on 15 June 2026. v2 differs in three ways that
// matter here:
//   - Auth is `Authorization: Bearer <key>` (v1 used an `X-API-KEY` header).
//   - Drafts live under a social set: POST /v2/social-sets/{id}/drafts.
//   - Content is per platform: { platforms: { x: { enabled, posts: [{ text }] } } }.
//
// The API creates DRAFTS unless `publish_at` is supplied. With `publish_at`
// ("now", "next-free-slot" or an ISO 8601 time) the same request publishes or
// schedules the post. The reported status comes from Typefully's answer, not
// from the request: "scheduled", "publishing" or "published" is a send
// ("sent"), "draft" is "draft-external", and an answer that does not confirm
// either (no draft id, no recognised status for a publish_at request) fails
// the item with "not confirmed — check Typefully before re-sending".

import { writeStdout } from "../output";
import { type AdapterResult, type AdapterResultItem, type PublishItem, allFailedCounts } from "./types";
import { finalizeAdapterResult, pushDryRunSkip } from "./adapters";
import {
  acquireMarkerLock,
  markerFilePath,
  persistSentMarker,
  readSentMarker,
  removeSentMarker,
  sentMarkerKey,
  type SentMarker,
} from "./markers";
import { prepareMedia, uploadPreparedMedia } from "./typefully-media";

import {
  authHeaders,
  buildTypefullyDraft,
  checkTypefullyProfile,
  failureDetail,
  outcome,
  planProblem,
  platformsFor,
  readAnswer,
  REQUEST_TIMEOUT_MS,
  requestedPublishAt,
  resolveSocialSet,
  typefullyApiBase,
} from "./typefully-plan";
export { buildTypefullyDraft, typefullyApiBase, unsupportedTypefullyPlatforms } from "./typefully-plan";
type Metadata = NonNullable<PublishItem["metadata"]>;

export type PublishTypefullyOptions = {
  readonly cwd?: string;
  readonly campaign?: string;
};

const extractMediaPaths = (metadata: Metadata): string[] => {
  const raw = metadata.media_paths;
  if (Array.isArray(raw)) return raw.filter((p): p is string => typeof p === "string" && p.length > 0);
  if (typeof raw === "string" && raw.length > 0) return [raw];
  return [];
};

const withoutMarkerEntry = (marker: SentMarker<"typefully">, key: string): SentMarker<"typefully"> => {
  const { [key]: _dropped, ...rest } = marker.sent;
  return { ...marker, sent: rest };
};

export const publishTypefully = async (
  items: PublishItem[],
  confirm: boolean,
  ndjson: boolean,
  opts?: PublishTypefullyOptions,
): Promise<AdapterResult> => {
  const apiKey = process.env.TYPEFULLY_API_KEY;
  const results: AdapterResultItem[] = [];
  const line = (i: number): void => {
    const r = results[results.length - 1]!;
    if (ndjson)
      writeStdout(JSON.stringify({ adapter: "typefully", item: i, status: r.status, ...(r.status === "failed" ? { detail: r.detail } : {}) }));
  };

  if (!apiKey) {
    for (let i = 0; i < items.length; i++) {
      results.push({ item: i, status: "failed", detail: "API key missing" });
      line(i);
    }
    return { adapter: "typefully", items: items.length, ...allFailedCounts(items.length), errors: ["TYPEFULLY_API_KEY not set"], results };
  }

  const useMarkers = confirm && Boolean(opts?.cwd) && Boolean(opts?.campaign);
  const mPath = useMarkers ? markerFilePath(opts!.cwd!, opts!.campaign!, "typefully") : null;
  let lock: Awaited<ReturnType<typeof acquireMarkerLock>> | null = null;
  let marker: SentMarker<"typefully"> | null = null;
  let markerExisted = false;

  if (useMarkers && mPath) {
    lock = await acquireMarkerLock(mPath, "Typefully");
    if (!lock.ok) {
      for (let i = 0; i < items.length; i++) {
        results.push({ item: i, status: "failed", detail: lock.detail });
        line(i);
      }
      return { adapter: "typefully", items: items.length, ...allFailedCounts(items.length), errors: [lock.detail], results };
    }
    const read = await readSentMarker(mPath, opts!.campaign!, "typefully");
    if (read.state === "corrupt") {
      await lock.release();
      const msg = `Corrupt sent-marker at ${mPath} (${read.detail}). Nothing was sent.`;
      for (let i = 0; i < items.length; i++) {
        results.push({ item: i, status: "failed", detail: msg });
        line(i);
      }
      return { adapter: "typefully", items: items.length, ...allFailedCounts(items.length), errors: [msg], results };
    }
    marker = read.marker;
    markerExisted = read.state === "present";
  }

  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const problem = planProblem(item);
      if (problem !== null) {
        results.push({ item: i, status: "failed", detail: problem });
        line(i);
        continue;
      }
      try {
        const prepared = [];
        let issue: string | null = null;
        for (const filePath of extractMediaPaths(item.metadata ?? {})) {
          const local = await prepareMedia({ filePath, ...(opts?.cwd ? { cwd: opts.cwd } : {}) });
          if (!local.ok) {
            issue = local.detail;
            break;
          }
          prepared.push(local);
        }
        if (issue) {
          results.push({ item: i, status: "failed", detail: issue });
          line(i);
          continue;
        }
        const mediaHashes = prepared.map((file) => file.digest);
        if (!confirm) {
          const action = item.metadata?.plan_at
            ? "plan without publishing"
            : item.metadata?.publish_at === "now"
              ? "publish now"
              : item.metadata?.publish_at
                ? "schedule"
                : "save a private draft";
          const hint = item.metadata?.expected_profile_url ? " (profile checked on confirmation)" : "";
          pushDryRunSkip(results, "typefully", i, "Would " + action + " on " + platformsFor(item.metadata ?? {}).join(", ") + hint, ndjson);
          continue;
        }
        const socialSet = await resolveSocialSet(apiKey, item.metadata ?? {});
        if (!socialSet.ok) {
          results.push({ item: i, status: "failed", detail: socialSet.detail });
          line(i);
          continue;
        }

        const mismatch = await checkTypefullyProfile(apiKey, socialSet.id, item.metadata ?? {});
        if (mismatch) {
          results.push({ item: i, status: "failed", detail: mismatch });
          line(i);
          continue;
        }
        const platforms = [...platformsFor(item.metadata ?? {})];
        const existingMediaIds = Array.isArray(item.metadata?.media_ids)
          ? (item.metadata.media_ids as unknown[]).filter((id): id is string => typeof id === "string" && id.length > 0)
          : [];
        const publishAtKey = requestedPublishAt(item) ?? (item.metadata?.plan_at ? "plan:" + String(item.metadata.plan_at) : "draft");
        // Account, media order and provider IDs all change the intended delivery.
        // Keep matching legacy receipts conservatively to avoid replaying old sends.
        const legacy =
          marker && mPath ? sentMarkerKey(opts!.campaign!, item.content + "||publish_at:" + publishAtKey, platforms, mediaHashes) : null;
        const key =
          marker && mPath
            ? sentMarkerKey(
                opts!.campaign!,
                JSON.stringify([socialSet.id, item.content, publishAtKey, existingMediaIds, mediaHashes]),
                platforms,
              )
            : null;
        const prev = marker && key && legacy ? (marker.sent[key] ?? marker.sent[legacy]) : undefined;
        if (prev) {
          if (prev.state === "pending") {
            results.push({
              item: i,
              status: "failed",
              detail: `Unconfirmed: a request at ${prev.postedAt} has no reliable receipt. Check Typefully before re-sending.`,
            });
          } else {
            results.push({
              item: i,
              status: "skipped",
              detail: `Already recorded by Typefully (${prev.postedAt}). Check the original entry before another attempt.`,
            });
          }
          line(i);
          continue;
        }

        const uploadedIds: string[] = [];
        for (const media of prepared) {
          const up = await uploadPreparedMedia({ apiBase: typefullyApiBase(), apiKey, socialSetId: socialSet.id }, media);
          if (!up.ok) {
            issue = up.detail;
            break;
          }
          uploadedIds.push(up.mediaId);
        }
        if (issue) {
          results.push({ item: i, status: "failed", detail: issue });
          line(i);
          continue;
        }
        const allMediaIds = [...existingMediaIds, ...uploadedIds];
        const itemToSend: PublishItem =
          allMediaIds.length > existingMediaIds.length ? { ...item, metadata: { ...(item.metadata ?? {}), media_ids: allMediaIds } } : item;

        if (marker && mPath && key) {
          marker = {
            ...marker,
            sent: { ...marker.sent, [key]: { postedAt: new Date().toISOString(), providers: platforms, state: "pending" } },
          };
          await persistSentMarker(mPath, marker);
        }

        const resp = await fetch(`${typefullyApiBase()}/social-sets/${socialSet.id}/drafts`, {
          method: "POST",
          headers: authHeaders(apiKey),
          body: JSON.stringify(buildTypefullyDraft(itemToSend)),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!resp.ok) {
          if (resp.status < 500 && resp.status !== 408 && marker && mPath && key) {
            marker = withoutMarkerEntry(marker, key);
            await persistSentMarker(mPath, marker);
          }
          const info = await failureDetail(resp);
          const uncertain = resp.status === 408 || resp.status >= 500;
          results.push({ item: i, status: "failed", detail: uncertain ? "Unconfirmed: check Typefully before retrying. " + info : info });
        } else {
          const read = await readAnswer(resp);
          if (read.ok) {
            if (marker && mPath && key) {
              marker = {
                ...marker,
                sent: {
                  ...marker.sent,
                  [key]: { postedAt: new Date().toISOString(), providers: platforms, remoteId: String(read.answer.id) },
                },
              };
              await persistSentMarker(mPath, marker);
            }
            results.push({ item: i, ...outcome(itemToSend, read.answer) });
          } else {
            // A malformed success might already have created a draft. Leave the pending receipt in place.
            results.push({ item: i, status: "failed", detail: read.detail });
          }
        }
      } catch (e) {
        results.push({ item: i, status: "failed", detail: e instanceof Error ? e.message : "Unknown error" });
      }
      line(i);
    }
  } finally {
    if (marker && mPath && !markerExisted && Object.keys(marker.sent).length === 0) {
      await removeSentMarker(mPath);
    }
    if (lock && lock.ok) {
      await lock.release();
    }
  }

  return finalizeAdapterResult("typefully", items, results);
};
