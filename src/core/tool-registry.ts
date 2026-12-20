// mktg - Canonical CLI tool registry
// Single source for doctor's ecosystem checks AND skill prerequisite
// resolution, so remediation strings never drift between the two.

import { scanRemotionPlugins, type RemotionPluginInstall } from "./hosts";

export const REMOTION_PLUGIN_INSTALL_URL = "https://remotion.dev/plugins";

export type ToolRegistryEntry = {
  readonly name: string;
  readonly required: boolean;
  readonly level?: "warn" | "info";
  readonly installHint?: string;
};

export const TOOL_REGISTRY: readonly ToolRegistryEntry[] = [
  { name: "bun", required: true, installHint: "curl -fsSL https://bun.sh/install | bash" },
  { name: "gws", required: false, installHint: "npm i -g gws" },
  { name: "playwright-cli", required: false, installHint: "npm i -g @playwright/cli" },
  { name: "ffmpeg", required: false, installHint: "brew install ffmpeg" },
  {
    name: "remotion",
    required: false,
    level: "info",
    installHint: `Install official Remotion plugin: ${REMOTION_PLUGIN_INSTALL_URL}`,
  },
  { name: "whisper-cpp", required: false, installHint: "brew install whisper-cpp" },
  { name: "yt-dlp", required: false, installHint: "brew install yt-dlp" },
  { name: "summarize", required: false, installHint: "npm i -g @steipete/summarize" },
  { name: "gh", required: false, installHint: "brew install gh" },
  { name: "higgsfield", required: false, installHint: "npm i -g @higgsfield/cli && higgsfield auth login" },
] as const;

export const toolInstallHint = (name: string): string | undefined =>
  TOOL_REGISTRY.find(t => t.name === name)?.installHint;

export const toolAvailable = (name: string): boolean => Bun.which(name) !== null;

export type RemotionEnvironmentReport = {
  readonly installs: readonly RemotionPluginInstall[];
  readonly latestVersion: string | null;
  readonly stale: readonly RemotionPluginInstall[];
  readonly cliAvailable: boolean;
  readonly nodeAvailable: boolean;
  readonly npxAvailable: boolean;
  readonly ffmpegAvailable: boolean;
  readonly ffprobeAvailable: boolean;
  readonly installHint: string;
};

/** Inspect official Remotion plugins across Codex/Claude/Antigravity plus runtime binaries. */
export const inspectRemotionEnvironment = (home?: string): RemotionEnvironmentReport => {
  const plugins = scanRemotionPlugins(home);
  return {
    ...plugins,
    cliAvailable: toolAvailable("remotion"),
    nodeAvailable: toolAvailable("node"),
    npxAvailable: toolAvailable("npx"),
    ffmpegAvailable: toolAvailable("ffmpeg"),
    ffprobeAvailable: toolAvailable("ffprobe"),
    installHint: `Install official Remotion plugin: ${REMOTION_PLUGIN_INSTALL_URL}`,
  };
};
