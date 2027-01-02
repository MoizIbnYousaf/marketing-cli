# Set up marketing-cli in this agent

In a hurry? One sentence does it. The [README](../README.md#if-you-are-the-agent) tells the agent the rest, up to the first post:

```text
Take this repo, install the skill, get it set up, and become my CMO: https://github.com/MoizIbnYousaf/marketing-cli
```

The longer way checks every part first. Copy and paste the prompt below into any coding agent (Claude Code, Codex, Grok Build (formerly Cursor), Grok Bot, OpenClaw, Hermes, or [another one](agent-apps.md)) to install and verify `marketing-cli` with the native Blood `mktg` CLI, Marketing Studio, and OpenSEO engine.

You can also print this prompt from the terminal at any time:

```sh
mktg setup --prompt
```

## Prompt

```text
Set up marketing-cli in this agent so we can run marketing workflows with the native mktg CLI, Marketing Studio, and its built-in SEO engine. Follow these 7 steps in order:

1. Identify this agent and inspect what already exists.
   - Run `mktg doctor --json` (if `mktg` is installed) and note the host name, installed version, and existing skills/plugins.
   - Preserve any other integrations, hooks, and project files already present.

2. Install the native plugin first for this host.
   - Prefer the host's own plugin installer (Claude Code, Codex, Antigravity, Cursor, Gemini CLI, OpenCode, or Pi).
   - Only if this host has no plugin route, fall back to `mktg update --host <app>`. For Grok Bot that is `mktg update --host grok-bot`, then follow `skills/cmo/rules/grok-bot.md`.
   - Verify no duplicate skill copies were left behind.

3. Never ask for passwords or API keys in chat.
   - Do not ask me to paste credentials, cookies, tokens, or API keys into this conversation.
   - If a channel or search provider needs sign-in or a spending limit, tell me to open `mktg studio` and connect it there.

4. Inspect the current project safely.
   - Check whether `brand/` or `marketing/` files already exist. Never overwrite existing brand memory, plans, or posts without asking.
   - Keep every write inside this project folder (`brand/`, `marketing/`, `teardowns/`, `.seo/`, `.aeo/`, `.mktg/`).

5. Verify with free read-only checks only (zero paid calls during setup).
   - Run:
     - `mktg status --json`
     - `mktg cmo brief --json`
     - `mktg seo health --dry-run --json`
   - Report any missing setup cleanly instead of guessing or running paid requests.

6. Know the built-in capabilities ready to use.
   - Core CLI and CMO loop: `mktg start <site>`, `mktg cmo`, `mktg plan`, `mktg outbox`, `mktg studio`.
   - Built-in OpenSEO engine: `mktg seo health` (add `--strict` for full parity checks), `mktg seo ideas`, `mktg seo metrics`, `mktg seo others`, and `mktg seo indexnow`.
   - Local Marketing Studio: open with `mktg studio` to review posts, leads, search/AI answers, and results.

7. Give me a crisp handoff (at most 140 words).
   - Summarize what is installed, what passed in step 5, and any missing sign-ins (without asking for secrets).
   - Recommend the next 4 concrete actions:
     1) `mktg start <site>` to capture brand basics
     2) Site SEO audit (`mktg seo health --dry-run --json`, then live)
     3) Keyword research (`mktg seo ideas` and `mktg seo metrics`)
     4) Weekly posts + review in `mktg studio`
```

## Live push into Rex (optional)

When running inside Rex, keep an agent pane fed with Studio messages, approvals, and Review Stage feedback plus callout markup:

```sh
mktg cmo listen --follow --as <agent> --rex
```

Pass `--rex <block-id>` to target another pane, or omit `--rex` outside Rex to read JSON lines on stdout. Before each send, `mktg` captures the pane and waits if a permission or question dialog is open so queued Studio feedback is never dropped.

Note that `rex capture` reads only VT text and omits Kitty Graphics pixel planes. An empty VT capture on a full-pixel Studio pane does not mean Studio failed to render; check `mktg cmo who --json` or `GET /api/health` instead.

Run `mktg cmo who --json` in the project directory. `cmo.agent` identifies the role holder.
`listenerConnected` is true while that agent has a feedback call or stream open in this Studio.
It can briefly be false between calls. Older servers omit the field. To verify Rex delivery, also
check the listener's working directory, its explicit `--rex` target and the destination pane.

Ensure `~/.mktg/.runtime` has owner-only permissions (`0700`). If it was created with looser permissions (such as `0755`), Studio refuses the Unix notification socket and listeners silently degrade to 1-second polling. Run `chmod 700 ~/.mktg/.runtime` and restart Studio to restore instant socket delivery.

If Studio has a recorded port but fails to answer, check that this shell can reach localhost.
An outdated record can also remain after a crash. Reopen Studio from the project directory
once you know the previous server has stopped.

## Browser sign-ins and OAuth in `terminal-browser` (optional)

When inspecting open browser windows or OAuth tabs inside Rex (including headless Linux or Rex 1.0.1 where `REX_SESSION` may be unset), always run:

```sh
terminal-browser ls --all --json
```

Avoid `terminal-browser list` (unsupported outside Kitty) and avoid omitting `--all` (without `REX_BLOCK` and `REX_SESSION`, tab-scoped `ls` can hide active browser windows).

Before approving any OAuth consent screen or connecting a third-party provider (social channels, Search Console, Cloudflare, or OpenSEO):

1. Inspect the active signed-in email, organization, or handle shown on the page.
2. When multiple accounts or organizations exist, confirm with the person that the target account is selected before clicking Authorize or Consent.
3. Never guess a hardcoded browser or tab identifier across restarts; discover the live browser and tab from `terminal-browser ls --all --json`.

Local queue profiles under `mktg-native` (`localOnly: true`, `connectionMethod: "manual"`) and signed-in browser sessions grant no direct publishing access. Always run `mktg accounts ways <platform> --json` from the project directory to inspect the actual sending route (direct API vs manual handoff).

## Rex custom blocks (optional)

On Rex 1.1+, Marketing Studio runs as a unified full-pixel Retina native custom block (`com.moiz.mktg.studio`, plus the invisible detached workspace composer `com.moiz.mktg.door`). Install the Rex integration without modifying a symlinked `~/.config/rex/init.lua`:

```sh
mktg setup-rex --dry-run --json
mktg setup-rex
```

Then add `require("mktg")` to your Rex `init.lua` and verify both config health and advertised block types:

```sh
rex config check --json
rex block types --json
```

Confirm `"diagnostics": []` is empty (`rex config check` exits `0` even when Rex ignores a duplicate plugin registration) and `com.moiz.mktg.studio` plus `com.moiz.mktg.door` are listed.

Open full-pixel Studio directly as a native Rex block or control it via RPCs:

```sh
rex block new com.moiz.mktg.studio '{"project":"/path/to/project","page":"review"}'
rex block call -b <block-id> status
rex block call -b <block-id> navigate '{"page":"calendar"}'
rex block call -b <block-id> sidebar '{"visible":false}'
rex block call -b <block-id> theme '{"theme":"night"}'
```

- **Human approval boundary:** `approve`, `publish`, and `spend` are never exposed as block RPCs. Decisions happen interactively inside Marketing Studio.
- **Standalone fallback (Rex 1.0.1 or non-Rex terminals):** Run `mktg studio --rex --project "$PWD"`. Terminals without Kitty graphics automatically fall back to the built-in text reader.
- **High-speed video and synced remote audio:** Full-pixel panes use the 100x video engine (runtime `dlopen(libav*)` + direct `z=0` video compositing, `ffmpeg` fallback, hover storyboard scrubbing, and `I` telemetry HUD). When watching video from a remote or headless host, open `http://127.0.0.1:<port>/audio` (or over Tailscale/port-forward) for clock-synced audio playback. See [rex/README.md](../rex/README.md) for full RPC and action details.

## Headless Linux setup & troubleshooting (optional)

- **PATH shadowing and version check:** Keep `$HOME/.local/bin` first on `PATH` and verify both `command -v mktg` and `mktg --version --json` (including inside subshells or script runners). An older global npm shim earlier on `PATH` can silently shadow a newly built native binary.
- **Scheduled outbox sending on Linux:** `mktg outbox timer on` configures macOS `launchd` and exits `4` (`TIMER_FAILED`) on Linux. On Linux, schedule `mktg outbox run --timer --json` every minute via `cron` or a `systemd --user` timer.
- **Package root (`MKTG_CLI_ROOT`):** Both `mktg` and `mktg-studio` locate their skills and manifests relative to the real executable, or via `MKTG_CLI_ROOT`. When setting `MKTG_CLI_ROOT`, point it to a directory that contains `skills-manifest.json` (along with `package.json`, `catalogs-manifest.json`, `skills/`, and `data/`).
- **Is Studio there?** `GET http://127.0.0.1:<port>/api/health`, `GET /audio` and Studio in the browser at `GET /` all return `200`, without a separate web build. Check `/api/health`, which answers without a token.
