import type { Profile, Result } from "../profile";
import type { Source } from "../source";

/** What an app says it has loaded. Names are as the app writes them, such as `marketing-cli:cmo`. */
export type Listing = {
  readonly skills: readonly string[];
  /** Null when the app cannot say. */
  readonly agents: readonly string[] | null;
  /** Versions of our plugin that are active. */
  readonly versions: readonly string[];
  /** Folder the app loads our plugin from. */
  readonly folder: string | null;
};

export type Host = {
  readonly id: "claude" | "codex" | "antigravity" | "cursor";
  readonly label: string;
  /** Command that must be on PATH, or null when nothing can be run. */
  readonly program: string | null;
  /** Where a listing comes from, for the output. */
  readonly evidence: string;
  readonly list: (profile: Profile, source: Source) => Promise<Listing>;
  readonly install: (profile: Profile, source: Source) => Result;
  readonly update: (profile: Profile, source: Source) => Result;
  readonly uninstall: (profile: Profile, source: Source) => Result;
  /** Files in the home that decide what the app loads. After an uninstall none may name us. */
  readonly settings: readonly string[];
  /** Why a file that is still there after an uninstall is the app's own doing, or null. */
  readonly keeps: (profile: Profile, path: string) => string | null;
  /** What this script cannot show for this app, and why. */
  readonly notProven: readonly string[];
};

/** Runs steps in order and stops at the first that fails. */
export const inOrder = (...steps: readonly (() => Result)[]): Result => {
  let last: Result = { ok: true, stdout: "", stderr: "", why: "" };
  for (const step of steps) {
    last = step();
    if (!last.ok) return last;
  }
  return last;
};

export const need = (result: Result, what: string): string => {
  if (!result.ok) throw new Error(`${what}: ${result.why}`);
  return result.stdout;
};

export const PERSONA_NOT_PROVEN = "a subagent running a persona: it needs a model call from a signed-in session";
