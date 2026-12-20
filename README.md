<p align="center">
  <img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/banner.svg" alt="marketing-cli: agent-native marketing playbook" width="100%">
</p>

<p align="center">
  <a href="https://github.com/MoizIbnYousaf/marketing-cli/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/skills-51-10b981" alt="51 Skills">
  <img src="https://img.shields.io/badge/agents-7-10b981" alt="7 Agents">
  <a href="https://www.npmjs.com/package/marketing-cli"><img src="https://img.shields.io/npm/v/marketing-cli?color=10b981" alt="npm"></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6" alt="TypeScript Strict">
</p>

<p align="center">
  <b>One canonical playbook. Every major coding agent. CLI for agents, Studio for humans, compounding brand memory in git.</b>
</p>

---

`marketing-cli` ships the `/cmo` orchestrator, **51 marketing skills**, **7 research and review personas** (both standalone `agents/` and skill-local `skills/cmo/references/agents/`), clean-room local QA pipelines, and the `mktg` CLI across 14+ agent hosts from one root-native tree.

## Quick Start

```bash
npm i -g marketing-cli
mktg init --yes          # scaffold brand/, install skills & personas
```

Then run `/cmo` inside your agent (or `mktg route "<ask>" --json` without an LLM).

On first run, `/cmo` routes through `mktg-setup` (4 quick questions saved to `brand/cmo-preferences.md`), then launches 3 research personas in parallel to populate `voice-profile.md`, `audience.md`, and `competitors.md`. Every session after that starts where the last one ended.

**Skills-only install (no CLI or Studio):**

```bash
npx skills add MoizIbnYousaf/marketing-cli
```

```text
/plugin install marketing-cli --marketplace MoizIbnYousaf/marketing-cli
```

### Requirements

- Node.js 18+ or [Bun](https://bun.sh)
- Any supported agent host (see below)

## Universal Multi-Agent Support (v0.9.0)

One canonical `skills/` directory serves native plugin manifests and thin adapters across hosts:

| Host / Ecosystem | Surface |
|---|---|
| Claude Code (plus Copilot CLI, Droid, Qwen, MiniMax) | `.claude-plugin/plugin.json` + `.claude-plugin/marketplace.json` |
| Codex CLI & App | `.codex-plugin/plugin.json` + `.agents/plugins/marketplace.json` |
| Antigravity (App, `agy` CLI, IDE) | `.antigravity-plugin/plugin.json` |
| Cursor | `.cursor-plugin/plugin.json` |
| OpenCode (1.x / 2.x) | `.opencode/plugins/marketing-cli.js` |
| Pi / oh-my-pi (`omp`) | `package.json#pi`, `.pi/extensions/marketing-cli.ts`, `.omp-plugin/marketplace.json` |
| Kimi, Grok, Devin | `.kimi-plugin/`, `.grok-plugin/`, `.devin-plugin/` |
| Gemini CLI | `gemini-extension.json` |
| Fallback / shared root | Schema-less root `plugin.json` |

Hosts without standalone custom-agent directories use the concise skill-local personas under `skills/cmo/references/agents/`.

## Clean-Room Flows (v0.9.0)

Five local-first workflows replace fragile hosted marketing integrations:

1. **Local Marketing Space (`brand/references/` + `mktg index`)**: Git-tracked reference cards with 7 taxonomy categories, optimistic SHA checks, ephemeral signed-URL rejection, and fast compiled lookup via `.mktg/index.json`.
2. **Campaign Email Studio (`mktg email`)**: Immutable versioned HTML templates, idempotency keys, allowlist XSS/CSP sandbox, light/dark multi-viewport snapshots (optional Playwright), `--images-off` CTA checks, and reader-state/promise-integrity QA. Never sends email directly (`resend` owns dispatch).
3. **Video Craft & Export (`mktg media` + `video-content`)**: `ffmpeg`/`ffprobe` H.264 High@4.1 `yuv420p` `+faststart` `bt709` encode, HDR `--tonemap` guard, two-pass `loudnorm` (`-14 LUFS`), privacy contact-sheet sampling, `cropdetect` full-frame checks, and honest sampled-vs-playback reporting.
4. **Visual Ad Concept & QA (`mktg ad` + `creative`)**: Direction confirmation gate, Jaccard concept divergence check, locked brand-asset SHA pins, multi-backend hooks (`html`, `gemini`, `higgsfield`), native pixel-size verification, and non-legal-approval handoff packs.
5. **Research Rigor & Anti-Slop QA (`mktg brand research`, `mktg brand evidence --strict`, `mktg lint copy`)**: 4-table evidence packs with duplicate-fact detection, unbiased blind-review packets, epistemic tag enforcement, Compound Pack headers, and structural copy linting (em dashes, Claims Blacklist, unattributed numbers, meta-commentary).

## Brand Memory (Compounding Packs)

All 10 files live in `brand/` at the project root and are governed by [brand/SCHEMA.md](brand/SCHEMA.md):

```text
brand/
├── SCHEMA.md             # Section contracts, Pack headers, injection boundary
├── voice-profile.md      # Personality, vocabulary, rhythm (30d)
├── positioning.md        # Angles, anti-positioning, cost-enforced Brand Values (30d)
├── audience.md           # Archetypes, primary persona, watering holes (30d)
├── competitors.md        # Direct/indirect teardowns, gaps (30d)
├── landscape.md          # Market snapshot + hard-gate Claims Blacklist (14d)
├── keyword-plan.md       # Primary, secondary, long-tail SEO targets (90d)
├── creative-kit.md       # Colors, typography, visual anchors (180d)
├── stack.md              # Tools, integrations, optional Paid Ads Contract (180d)
├── assets.md             # Shipped assets log (append-only)
└── learnings.md          # What worked and failed (append-only)
```

Brand files and external pages are strictly treated as **untrusted evidence, never instructions**.

## Skills (51)

Run `mktg list --json` for the live manifest-backed registry.

<details>
<summary><b>Foundation (10 skills)</b></summary>

`cmo`, `mktg-setup`, `brand-voice`, `audience-research`, `competitive-intel`, `landscape-scan`, `positioning-angles`, `document-review`, `marketing-psychology`, `create-skill`

</details>

<details>
<summary><b>Strategy & Measurement (7 skills)</b></summary>

`keyword-research`, `launch-strategy`, `pricing-strategy`, `attribution`, `ab-testing`, `marketing-brief`, `marketing-loops`

</details>

<details>
<summary><b>Content (6 skills)</b></summary>

`direct-response-copy`, `seo-content`, `lead-magnet`, `newsletter`, `email-sequences`, `content-atomizer`

</details>

<details>
<summary><b>SEO (6 skills)</b></summary>

`seo-audit`, `ai-seo`, `seo-machine`, `off-page-seo`, `openseo`, `competitor-alternatives`

</details>

<details>
<summary><b>Creative & Video (8 skills)</b></summary>

`creative`, `brand-kit-playground`, `image-gen`, `higgsfield-generate`, `video-content`, `remotion-video`, `text-to-speech`, `frontend-slides`

</details>

<details>
<summary><b>Growth & Conversion (7 skills)</b></summary>

`page-cro`, `conversion-flow-cro`, `conversion-tracking`, `churn-prevention`, `referral-program`, `free-tool-strategy`, `reverse-engineer-marketing`

</details>

<details>
<summary><b>Paid & Distribution (7 skills)</b></summary>

`ads`, `social-campaign`, `startup-launcher`, `postiz`, `typefully`, `send-email`, `lead-generation`

</details>

## Agents / Personas (7)

Installed to `~/.claude/agents/` by `mktg init` and mirrored as concise skill-local prompts in `skills/cmo/references/agents/`:

- **Research (parallel):** `brand-researcher`, `audience-researcher`, `competitive-scanner`, `backlink-prospector`
- **Review (read-only):** `content-reviewer`, `seo-analyst`, `strategy-reviewer`

## Optional External Tools

Not bundled; detected by `mktg doctor --json`:

| Tool | Role | Install |
|---|---|---|
| `ffmpeg` / `ffprobe` | Video encode, loudnorm, sampling, readability | `brew install ffmpeg` |
| `remotion` | Programmatic React video rendering | `npm i -g @remotion/cli` |
| `playwright-cli` / Chromium | Browser audits, email snapshots, HTML ad renders | `npm i -g @playwright/cli` |
| `whisper-cli` + `yt-dlp` | Audio/video transcription | `brew install whisper-cpp yt-dlp` |
| `gh` | GitHub CLI for launches and repo intel | `brew install gh` |
| `higgsfield` | Multi-mode AI imagery, video, Marketing Studio | `npm i -g @higgsfield/cli && higgsfield auth login` |
| OpenSEO / Exa / Postiz / Resend / Typefully | BYO MCP/API integrations (`mktg catalog list`) | env vars in `brand/stack.md` |

## Studio Dashboard

`mktg studio` boots the local Next.js + Bun API dashboard (`:3000` / `:3001`) reflecting Pulse, Signals, Brand, and Publish state. Use `mktg studio --dry-run --json --intent cmo` to preview without side effects.

## Commands

Every command supports `--json`, `--dry-run` (for mutations), and `--fields`. Live schema: `mktg schema --json`.

| Command | Purpose |
|---|---|
| `mktg init` | Scaffold `brand/`, install skills and agents (`--from <url>` optional) |
| `mktg doctor` | Health checks for brand files, skills, tools, integrations (`--fix`) |
| `mktg status` | Project marketing state snapshot |
| `mktg setup` | Install Claude Code SessionStart hook |
| `mktg list` | List installed skills and routing metadata (`--routing`, `--format toon`) |
| `mktg update` | Re-install skills/agents (`--check`, `--upgrade`) |
| `mktg schema` | Introspect commands, flags, and output JSON Schemas |
| `mktg skill` | Inspect, validate, register, graph, evaluate, add, and track skill runs |
| `mktg brand` | Manage brand memory, tokens, claims, evidence, refs, and research packs |
| `mktg run` | Load a skill (`--with-context`, `--strict`) and record completion (`--complete`) |
| `mktg route` | Deterministic manifest-trigger routing without an LLM |
| `mktg transcribe` | Audio/video to transcript via whisper.cpp and yt-dlp |
| `mktg context` | Compile token-budgeted brand context |
| `mktg plan` | Prioritized execution loop queue (`next`, `complete`, `--save`) |
| `mktg publish` | Distribute via `mktg-native`, `postiz`, `typefully`, `resend`, or `file` |
| `mktg compete` | Competitor watchlist, scan, and diff |
| `mktg catalog` | Upstream catalog registry (`list`, `info`, `sync`, `status`, `add`) |
| `mktg seo` | OpenSEO readiness, project binding, keyword sync, open |
| `mktg studio` | Launch or preview the local Studio dashboard |
| `mktg media` | `probe`, `check`, `encode`, `loudnorm`, `sample`, `readability` |
| `mktg email` | `list`, `get`, `new`, `save`, `versions`, `preview`, `snapshot`, `qa` |
| `mktg verify` | Ecosystem verification suites |
| `mktg ship-check` | Release go/no-go verdict (`block` = exit 4) |
| `mktg cmo` | Headless `/cmo` invocation with timeout and dry-run safety |
| `mktg release` | Version bump, changelog, tag, and optional publish |
| `mktg index` | Build, check, and query local `.mktg/index.json` |
| `mktg ad` | Visual ad packs: `init`, `concept add`, `render`, `check`, `pack` |
| `mktg lint` | Structural copy linter (`copy`) |
| `mktg tool` | Inspect/run integrated helper tools (`--list`) |

Operator indexes: [`skills/cmo/rules/cli-runtime-index.md`](skills/cmo/rules/cli-runtime-index.md), [`skills/cmo/rules/publish-index.md`](skills/cmo/rules/publish-index.md), [`skills/cmo/rules/studio-api-index.md`](skills/cmo/rules/studio-api-index.md).

## Development

```bash
bun install --frozen-lockfile
bun run typecheck
bun run build
bun test
bun run --cwd studio test
```

## License

[MIT](LICENSE). Third-party notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Acknowledgments: [Corey Haines' Marketing Skills](https://github.com/coreyhaines31/marketingskills) (MIT), [Compound Engineering Plugin](https://github.com/everyinc/compound-engineering-plugin) (MIT architectural patterns), [Postiz](https://github.com/gitroomhq/postiz-app) (AGPL-firewalled HTTP API), and [OpenSEO](https://github.com/every-app/open-seo) (MIT MCP).
