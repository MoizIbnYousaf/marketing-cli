import type { CommandSchema, GlobalFlags, CommandResult } from "../types";

export type CommandModule = {
  handler: (args: readonly string[], flags: GlobalFlags) => Promise<CommandResult>;
  schema?: CommandSchema;
};

export type CommandLoader = () => Promise<CommandModule>;

// Lazy-loaded command registry — shared by the CLI entrypoint and integration
// tests so the top-level command surface has one authoritative source.
export const COMMANDS: Record<string, CommandLoader> = {
  init: () => import("../commands/init"),
  doctor: () => import("../commands/doctor"),
  status: () => import("../commands/status"),
  setup: () => import("../commands/setup"),
  list: () => import("../commands/list"),
  update: () => import("../commands/update"),
  schema: () => import("../commands/schema"),
  skill: () => import("../commands/skill"),
  brand: () => import("../commands/brand"),
  run: () => import("../commands/run"),
  route: () => import("../commands/route"),
  transcribe: () => import("../commands/transcribe"),
  context: () => import("../commands/context"),
  grow: () => import("../commands/grow"),
  plan: () => import("../commands/plan"),
  publish: () => import("../commands/publish"),
  compete: () => import("../commands/compete"),
  catalog: () => import("../commands/catalog"),
  seo: () => import("../commands/seo"),
  studio: () => import("../commands/studio"),
  media: () => import("../commands/media"),
  email: () => import("../commands/email"),
  verify: () => import("../commands/verify"),
  "ship-check": () => import("../commands/ship-check"),
  cmo: () => import("../commands/cmo"),
  release: () => import("../commands/release"),
  index: () => import("../commands/index"),
  ad: () => import("../commands/ad"),
  lint: () => import("../commands/lint"),
  tool: () => import("../commands/tool"),
};

export const TOP_LEVEL_COMMANDS = Object.freeze(Object.keys(COMMANDS));
