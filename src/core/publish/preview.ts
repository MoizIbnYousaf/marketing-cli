// mktg: what a publish run would send, item by item, before anything is sent.
// Reads only: it looks up connected native providers and checks whether a path exists.

import { stat } from "node:fs/promises";
import { validatePathInput } from "../errors";
import { resolveNativePublishTargets } from "../native-publish";
import { publishedFilename, resendEnvelope } from "./adapters";
import { platformsFor } from "./typefully-plan";
import { type PublishItem } from "./types";

const PREVIEW_CHARS = 280;

export type PublishPreviewItem = {
  /** Index within the adapter's items, the same number adapters[].results[].item uses. */
  readonly item: number;
  readonly adapter: string;
  readonly type: PublishItem["type"];
  /** Channels, or the file that would be written. null when the item names none that is connected. */
  readonly destination: string | null;
  /** Email only. */
  readonly recipient: string | null;
  /** Email only. */
  readonly subject: string | null;
  readonly text: string;
  readonly textLength: number;
  readonly truncated: boolean;
};

const textOf = (item: PublishItem): string => (typeof item.content === "string" ? item.content : "");

const destinationOf = async (cwd: string, item: PublishItem, index: number): Promise<string | null> => {
  const metadata = item.metadata ?? {};
  switch (item.adapter) {
    case "file":
      return `.mktg/published/${publishedFilename(item, index)}`;
    case "typefully":
      return platformsFor(metadata).join(", ");
    case "postiz":
      return Array.isArray(metadata.providers) && metadata.providers.length > 0 ? metadata.providers.join(", ") : null;
    case "mktg-native": {
      const resolved = await resolveNativePublishTargets(cwd, metadata);
      return resolved.ok ? resolved.targets.map((target) => target.identifier).join(", ") : null;
    }
    default:
      return null;
  }
};

export const previewItem = async (cwd: string, item: PublishItem, index: number): Promise<PublishPreviewItem> => {
  const text = textOf(item);
  const truncated = text.length > PREVIEW_CHARS;
  const email = item.adapter === "resend" ? resendEnvelope(item) : null;
  const recipient = email ? [email.to].flat().map(String).filter(Boolean).join(", ") || null : null;
  return {
    item: index,
    adapter: item.adapter,
    type: item.type,
    destination: email ? recipient : await destinationOf(cwd, item, index),
    recipient,
    subject: email ? String(email.subject) : null,
    text: truncated ? `${text.slice(0, PREVIEW_CHARS)}...` : text,
    textLength: text.length,
    truncated,
  };
};

/** The project file `content` names, or null when it is ordinary text. */
const fileNamedBy = async (content: string, cwd: string, campaignDir: string): Promise<string | null> => {
  const named = content.trim().replace(/^@/, "");
  if (named === "" || named.length > 512 || named.includes("\n")) return null;
  for (const base of new Set([cwd, campaignDir])) {
    const check = validatePathInput(base, named);
    if (check.ok && (await stat(check.path).catch(() => null))?.isFile()) return content.trim();
  }
  return null;
};

/** Set when the item would send a file's path in place of its text. A confirmed run refuses it. */
export const pathProblem = async (cwd: string, campaignDir: string, item: PublishItem, index: number): Promise<string | null> => {
  const path = await fileNamedBy(textOf(item), cwd, campaignDir);
  return path === null
    ? null
    : `Item ${index} (${item.adapter}): content is the path of an existing file (${path}), not text. The path itself would go out. Put the file's text in content.`;
};

/** Gaps in an email worth reading before a run. They never block it. */
export const emailWarnings = (
  item: PublishItem,
  index: number,
): readonly string[] => {
  const label = `Item ${index} (${item.adapter})`;
  const warnings: string[] = [];
  if (item.adapter === "resend") {
    const metadata = item.metadata ?? {};
    const { from, subject } = resendEnvelope(item);
    if (!metadata.to || (Array.isArray(metadata.to) && metadata.to.length === 0)) warnings.push(`${label}: no recipient. Set metadata.to.`);
    if (metadata.subject === undefined) warnings.push(`${label}: no metadata.subject, so the subject is "${subject}".`);
    if (metadata.from === undefined) warnings.push(`${label}: no metadata.from, so the sender is ${from}.`);
  }
  return warnings;
};
