# Ecosystem: Live External Tools, MCPs & Catalogs

Always run `mktg doctor --json` first to verify installed tools. Do not route to missing tools without surfacing the install hint.

## External CLIs (Live Only)

| Tool | Role | Wrapped By | Install |
|---|---|---|---|
| `ffmpeg` / `ffprobe` | Video encode, loudnorm, sampling, readability | `video-content`, `mktg media` | `brew install ffmpeg` |
| `remotion` | Programmatic React video rendering | `remotion-video` | `npx create-video@latest` (+ plugin at `https://remotion.dev/plugins`) |
| `whisper-cli` + `yt-dlp` | Media download & transcription | `mktg transcribe` | `brew install whisper-cpp yt-dlp` |
| `playwright-cli` / Chromium | Browser audits, email snapshots, HTML ads | `mktg email snapshot`, `mktg ad render`, `page-cro` | `npm i -g @playwright/cli` |
| `gh` | GitHub CLI (releases, PRs, repo intel) | `startup-launcher`, dev workflows | `brew install gh` |
| `higgsfield` | Multi-mode AI imagery, video, Marketing Studio | `higgsfield-generate` | `npm i -g @higgsfield/cli && higgsfield auth login` |

## Upstream Catalogs & MCP Servers

| Service | Env / Auth | Role & Skill Routing |
|---|---|---|
| **OpenSEO** (`every-app/open-seo`, MCP) | Hosted OAuth or `OPENSEO_API_KEY` (+ `OPENSEO_MCP_URL`) | Measured KD, volume, SERP, ranked keywords, backlinks, GSC/GA4. Check `mktg seo status --json`; verify free `whoami` before spending credits. Powers `openseo`, `keyword-research`, `seo-audit`, `off-page-seo`, `ai-seo` (supporting data only; never claim OpenSEO measures direct AI answers). |
| **Postiz** (`gitroomhq/postiz-app`, HTTP REST) | `POSTIZ_API_KEY`, `POSTIZ_API_BASE` | 30+ social providers (`postiz`, `social-campaign`). AGPL firewall: raw HTTP `fetch` only, never link `@postiz/*`. Check `mktg catalog info postiz --json`. |
| **Exa** (MCP / API) | `EXA_API_KEY` (`.mcp.json`) | Semantic web discovery, competitor research, lead gen (`competitive-intel`, `audience-research`, `lead-generation`, `landscape-scan`). |
| **Resend** | `RESEND_API_KEY` | Transactional & campaign email sending (`send-email`, `mktg publish --adapter resend`). |
| **Typefully** | `TYPEFULLY_API_KEY` (+ `TYPEFULLY_SOCIAL_SET_ID`) | X/Twitter threads specialist & social fallback (`typefully`). |
| **Gemini** (Nano Banana) | `GEMINI_API_KEY` | Single-shot image generation (`image-gen`, `mktg ad render --backend gemini`). |

## API-vs-Browser Fork

- X threads -> `typefully` (local queue: `mktg-native`).
- IG / TikTok / Reddit -> `mktg-native` -> `postiz` -> browser profile (`brand/stack.md`) -> `file`.
- LinkedIn / Threads / Bluesky / Mastodon -> `postiz` -> `typefully` -> `file`.
- Facebook -> browser profile only. YouTube -> `postiz` -> browser profile.
- Pinterest / Discord / Slack -> `postiz` -> `file`.

## Catalog Check Rule
Before adding a catalog, edit `catalogs-manifest.json` per `AGENTS.md` and verify with `mktg catalog list --json` (rejects license violations and adapter collisions).
