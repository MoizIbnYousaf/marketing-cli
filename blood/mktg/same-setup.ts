// The calls of same.ts for setting up, the services, the index and competitors. Nothing here asks the network: what a
// service answers is in the tests beside the code. A word too many is not here: today's program does the thing all the
// same, and Blood asks what was meant.
type Add = (more: { at?: string; as?: string; screen?: boolean; color?: boolean; writes?: boolean; timed?: boolean; mixed?: boolean; fuller?: boolean; env?: Record<string, string> }, ...all: string[][]) => void;

export function setups(add: Add, put: (all: Record<string, string>) => void, faults: string[]): void {
  const page = (title: string, more: object = {}) => ({ url: "https://tide.example/", fetchedAt: "2026-12-01T00:00:00.000Z", title, description: "", headings: ["New teas"], contentHash: "0", ...more });
  put({
    "watching/.mktg/compete/watchlist.json": JSON.stringify({ entries: [{ url: "https://tide.example/", addedAt: "2026-12-01T00:00:00.000Z", lastScan: "2026-12-02T00:00:00.000Z", lastTitle: "Tide" }, { url: "https://roast.example/", addedAt: "2026-12-01T00:00:00.000Z", lastScan: null, lastTitle: null }] }),
    "watching/.mktg/compete/tide.example_.json": JSON.stringify(page("Tide")), "watching/.claude/settings.json": JSON.stringify({ model: "x", hooks: { SessionStart: [{ hooks: [{ type: "command", command: "mktg status --json" }] }], Stop: [] } }, null, 2),
    "unwatched/.mktg/compete/watchlist.json": "{ half", "unwatched/.claude/settings.json": "[]", "unwatched/brand/email-templates/hello/manifest.json": "{ half",
  });
  const apps = ["claude", "codex", "cursor", "opencode", "pi", "antigravity", "cline", "windsurf", "all", "auto"];
  for (const as of ["copies", "claude", "off", "codex", "opencode", "pi", "antigravity"]) {
    add({ as, at: "empty", fuller: true }, ["update"], ["update", "--host", "all"], ["cleanup"], ["cleanup", "--uninstall", "--host", "all"], ["cleanup", "--uninstall", "--host", "cursor"]);
    add({ as, at: "empty", writes: true }, ["setup"], ["setup", "--dry-run"], ["setup", "--host", "all"]);
    add({ as, at: "empty", screen: true }, ["update"], ["cleanup"]);
  }
  for (const app of apps) add({ as: "copies", at: "empty", writes: true }, ["setup", "--host", app]);
  for (const app of apps) add({ as: "copies", at: "empty", mixed: true }, ["update", "--host", app, "--dry-run"]);
  add({ at: "empty" }, ["setup", "--host", "emacs"], ["setup", "--host", "claude,codex"], ["update", "--host", "emacs"], ["update", "--check", "--upgrade"], ["cleanup", "--host", "emacs"], ["init", "--host", "emacs"], ["init", "--input", "[]"], ["doctor", "--host", "emacs"], ["doctor", "--configure"]);
  for (const at of ["watching", "unwatched"]) add({ at, writes: true }, ["setup"], ["setup", "--dry-run"], ["compete"], ["compete", "list"], ["compete", "scan", "--dry-run"], ["compete", "watch", "https://tide.example/"], ["compete", "watch", "https://harbor.example/tea?a=1"], ["compete", "watch", "https://harbor.example", "--dry-run"]);
  add({ at: "watching", screen: true, writes: true }, ["compete"], ["compete", "scan", "--dry-run"], ["setup"]);
  add({ at: "empty" }, ["compete", "scan"], ["compete", "look"], ["compete", "watch"], ["compete", "watch", "ftp://harbor.example"], ["compete", "watch", "a\u0001"], ["compete", "diff"]);
  for (const at of ["empty", "blank", "full", "ours"]) add({ at, writes: true }, ["init", "--yes", "--skip-skills", "--fields", "brand,skills,project"], ["init", "--yes", "--skip-skills", "--dry-run", "--fields", "brand,skills,project"], ["init", "--skip-brand", "--skip-skills", "--fields", "brand,project"], ["init", "--skip-skills", "--input", JSON.stringify({ business: "Harbor Coffee" }), "--fields", "brand,project"]);

  for (const at of ["empty", "skills", "tasks"]) add({ at, fuller: true }, ["catalog", "list"], ["catalog", "info", "postiz"], ["catalog", "info", "nobody"], ["catalog", "info", "roast"]);
  add({ at: "empty", fuller: true }, ["catalog"], ["catalog", "sell"], ["catalog", "info"], ["catalog", "info", "../x"], ["catalog", "add"], ["catalog", "add", "acme"], ["catalog", "add", "acme", "--input", "{}"], ["catalog", "add", "acme", "--input", "[]", "--confirm"], ["catalog", "sync", "--catalog", "nobody"]);
  const acme = JSON.stringify({ name: "acme", repo_url: "https://harbor.example/r", docs_url: "https://harbor.example/d", license: "MIT", version_pinned: "1.0.0", capabilities: { email_adapters: ["acme"] }, transport: "http", sdk_reference: null, auth: { style: "bearer", base_env: "ACME_BASE", credential_envs: ["ACME_KEY"] }, skills: [] });
  for (const at of ["empty", "skills", "tasks"]) add({ at, writes: true, fuller: true }, ["catalog", "add", "acme", "--input", acme, "--confirm"], ["catalog", "add", "acme", "--input", acme, "--dry-run"], ["catalog", "add", "acme", "--input", acme], ["catalog", "add", "acme", "--input", acme.replace("MIT", "GPL-3.0"), "--confirm"], ["catalog", "add", "acme", "--input", acme.replace("[\"acme\"]", "[\"resend\"]"), "--confirm"]);
  for (const at of faults) add({ at }, ["catalog", "list"]);

  for (const at of ["empty", "blank", "full", "brand-refs", "brand-pack", "words", "skills", "running"]) add({ at, writes: true, fuller: true }, ["index"], ["index", "build", "--dry-run"], ["index", "status"], ["index", "query", "voice"], ["index", "query", "coffee prices", "--limit", "3"], ["index", "query", "coffee", "--type", "brand"]);
  add({ at: "empty", fuller: true }, ["index", "sell"], ["index", "query"], ["index", "query", "a", "--type", "tea"], ["index", "query", "a", "--limit", "0"], ["index", "query", "a", "--limit", "many"], ["index", "query", "zzzz"]);

  add({ at: "empty", fuller: true }, ["tool"], ["tool", "nobody"], ["tool", "resend", "--dryrun"], ["tool", "a\u0001"]);
}
