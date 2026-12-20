// mktg — Postiz sent-marker idempotency (spec §5)
// Re-exports shared marker primitives with Postiz catalog specialization so
// riceapple-vm and existing Postiz callers keep their exact contract.

import {
  acquireMarkerLock as acquireSharedLock,
  emptySentMarker as emptySharedMarker,
  persistSentMarker as persistSharedMarker,
  readSentMarker as readSharedMarker,
  removeSentMarker,
  sentMarkerKey,
  type MarkerLock,
  type SentMarkerRead as SharedSentMarkerRead,
} from "../markers";
import { type PostizSentMarker } from "./types";

export { removeSentMarker, sentMarkerKey, type MarkerLock };

export const emptySentMarker = (campaign: string): PostizSentMarker =>
  emptySharedMarker(campaign, "postiz");

export type SentMarkerRead = SharedSentMarkerRead<"postiz">;

export const readSentMarker = (path: string, campaign: string): Promise<SentMarkerRead> =>
  readSharedMarker(path, campaign, "postiz");

export const persistSentMarker = (path: string, marker: PostizSentMarker): Promise<void> =>
  persistSharedMarker(path, marker);

export const acquireMarkerLock = (markerPath: string): Promise<MarkerLock> =>
  acquireSharedLock(markerPath, "Postiz");
