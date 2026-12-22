// mktg growth: read and write marketing/growth.json, plus the page people read.
// It lives in marketing/, not .mktg/, so it is committed with the project and
// survives `mktg brand reset`.

import { createHash } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { sandboxPath } from "../errors";
import { EMPTY_GROWTH, type Growth, type Outcome } from "./types";
import { changedSinceApproval, openMove, reopenMove } from "./moves";
import { renderPage } from "./page";

export const GROWTH_FILE = "marketing/growth.json";
export const GROWTH_PAGE = "marketing/GROWTH.md";

const isGrowth = (value: unknown): value is Growth => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<Growth>;
  return v.version === 1 && Array.isArray(v.readings) && Array.isArray(v.moves);
};

/** sha256 of each file, leaving out any that are gone. */
export const hashFiles = async (cwd: string, files: readonly string[]): Promise<Record<string, string>> => {
  const hashes: Record<string, string> = {};
  for (const name of files) {
    const path = sandboxPath(cwd, name);
    if (!path.ok) continue;
    const file = Bun.file(path.path);
    if (!(await file.exists())) continue;
    hashes[name] = createHash("sha256").update(new Uint8Array(await file.arrayBuffer())).digest("hex");
  }
  return hashes;
};

/** A yes covers the exact files the owner read. Edited since, they need a new one. */
const withApprovalChecked = async (cwd: string, growth: Growth): Promise<Growth> => {
  const open = openMove(growth);
  if (!open?.approved) return growth;
  const changed = changedSinceApproval(open, await hashFiles(cwd, open.files));
  return changed.length > 0 ? reopenMove(growth, open, changed) : growth;
};

/** A file that cannot be read is reported, never replaced. */
export const loadGrowth = async (cwd: string): Promise<Outcome<Growth>> => {
  const path = sandboxPath(cwd, GROWTH_FILE);
  if (!path.ok) return { ok: false, message: `${GROWTH_FILE}: ${path.message}` };
  const file = Bun.file(path.path);
  if (!(await file.exists())) return { ok: true, value: EMPTY_GROWTH };
  try {
    const data: unknown = await file.json();
    if (isGrowth(data)) return { ok: true, value: await withApprovalChecked(cwd, { ...EMPTY_GROWTH, ...data }) };
    return { ok: false, message: `${GROWTH_FILE} is not in a shape this version can read. Restore it from Git; nothing was changed` };
  } catch {
    return { ok: false, message: `${GROWTH_FILE} is not valid JSON. Fix it or restore it from Git; nothing was changed` };
  }
};

const writeWhole = async (path: string, content: string): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, content);
  await rename(temporary, path);
};

/** Bring the page up to date when a file changed or a day passed. Projects without a goal get no page. */
export const refreshPage = async (cwd: string, growth: Growth, today: string): Promise<void> => {
  const data = sandboxPath(cwd, GROWTH_FILE);
  const page = sandboxPath(cwd, GROWTH_PAGE);
  if (!data.ok || !page.ok || !(await Bun.file(data.path).exists())) return;
  const fresh = renderPage(growth, today);
  const old = await Bun.file(page.path).text().catch(() => null);
  if (old !== fresh) await writeWhole(page.path, fresh);
};

export const saveGrowth = async (cwd: string, growth: Growth, today: string): Promise<Outcome<true>> => {
  for (const file of [GROWTH_FILE, GROWTH_PAGE]) {
    const path = sandboxPath(cwd, file);
    if (!path.ok) return { ok: false, message: `${file}: ${path.message}` };
  }
  const saved: Growth = { ...growth, savedOn: today };
  await writeWhole(join(cwd, GROWTH_FILE), `${JSON.stringify(saved, null, 2)}\n`);
  await writeWhole(join(cwd, GROWTH_PAGE), renderPage(saved, today));
  return { ok: true, value: true };
};
