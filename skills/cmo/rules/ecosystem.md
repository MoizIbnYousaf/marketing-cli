# Outside tools

## Which tool to use

**Trigger:** "which tool do I use for this", "where do I get this data", "scrape this site", "read this page for me"

Four tools come first, each for its own job. This table is the one place that says so, and other files point here. The search of mktg answers from it too.

| Tool | For | Skills | Connected when | Without it |
|---|---|---|---|---|
| `mktg browser read <url> --json` | One public page, also one that JavaScript draws. Free, on this computer | All that read a page | `mktg browser doctor --json` says `"ok": true`. `mktg browser install` gets it, free | Firecrawl, then your own page reader |
| Firecrawl | Searching the web, saving a whole site, and a page that `mktg browser read` does not get | `competitive-intel`, `audience-research`, `landscape-scan`, `marketing-teardown`, `reverse-engineer-marketing`, `lead-generation`, `ai-seo`, `seo-content` | `firecrawl status` says who is signed in, or you have tools named `firecrawl_...` | Single pages and web search still work without an account, up to a daily limit. After that, your own web search and page reading |
| treg | Everything else from outside: search volumes, rankings, links, companies, social profiles, trends, ads | `seo-content`, `seo-audit`, `off-page-seo`, `lead-generation`, `ai-seo`, `ads`, `audience-research` | `treg balance` answers, or you have its `catalog_search` tool | The person's own exports, such as Search Console and ad reports, and what Firecrawl can read. A number nobody measured stays unknown |
| ElevenLabs | Voice: a voiceover, narration, a script read aloud, in many languages | `text-to-speech` | `mktg voice --json` says `connected`, or your app has its own ElevenLabs connection | The person reads the script aloud. A video also works with words on the screen |

- **The order for one public page:** `mktg browser read`, when it is installed. Then Firecrawl, when the answer says `waf_blocked: true` or has no text. Then your own page reader. The commands of mktg that read pages do the first two by themselves. A page behind a sign-in: `terminal-browser`, with the person (`rules/terminal-browser.md`).
- **treg is asked by the job, not by the name of a provider:** `treg catalog search "<the job>"`, then the price with `treg catalog get <id>`, then the call.
- **Firecrawl and treg may both be asked for one question.** Say which one each number is from, and keep two sources apart.
- **Anything else that does the same job is the second choice,** for when the person already has it: OpenSEO for search data, for example.
- **Money.** Say the price before the call. It stays inside the limit the person set, and only they raise it.
- **Not connected?** Say what works without it and go on. Installing, signing in and paying are the person's to do.

## Programs on this computer

`mktg doctor --json` says which are installed and how to get the rest.

| Tool | Role | Wrapped By | Install |
|---|---|---|---|
| `ffmpeg` / `ffprobe` | Video encode, loudnorm, sampling, readability | `video-content`, `mktg media` | `brew install ffmpeg` (or your Linux package manager) |
| `remotion` | Programmatic React video rendering | `remotion-video` | `npx create-video@latest` (+ plugin at `https://remotion.dev/plugins`) |
| `whisper-cli` + `yt-dlp` | Media download & transcription | `mktg transcribe` | `brew install whisper-cpp yt-dlp` (or your Linux package manager) |
| `playwright-cli` / Chromium | Browser audits, email snapshots, HTML ads | `mktg email snapshot`, `page-cro` | `npm i -g @playwright/cli` |
| `terminal-browser` | Visible signed-in browser inside a terminal/Rex pane (VM publishing, login handoff, HTML reviews) | `cmo` (`rules/terminal-browser.md`), `rules/studio-posts.md` | `brew install terminal-browser` (or `https://github.com/zenbu-labs/terminal-browser`), then `terminal-browser upgrade && terminal-browser setup` |
| `gh` | GitHub CLI (releases, PRs, repo intel) | `startup-launcher`, dev workflows | `brew install gh` (or your Linux package manager) |
| `higgsfield` | Multi-mode AI imagery, video, Marketing Studio | `higgsfield-generate` | `npm i -g @higgsfield/cli && higgsfield auth login` |

## Services with their own account

| Service | Env / Auth | Role & Skill Routing |
|---|---|---|
| **OpenSEO** (`every-app/open-seo`, MCP) | Hosted OAuth or `OPENSEO_API_KEY` (+ `OPENSEO_MCP_URL`) | Second choice for search data, when the person has it: difficulty, volume, results pages, backlinks, Search Console and Analytics. Check `mktg seo status --json`; verify free `whoami` before spending credits. Powers `openseo`, `seo-content`, `seo-audit`, `off-page-seo`, `ai-seo` (supporting data only; never claim OpenSEO measures direct AI answers). |
| **Postiz** (`gitroomhq/postiz-app`, HTTP REST) | `POSTIZ_API_KEY`, `POSTIZ_API_BASE` | 30+ social providers (`postiz`, `social-campaign`). AGPL firewall: raw HTTP `fetch` only, never link `@postiz/*`. Check `mktg catalog info postiz --json`. |
| **Resend** | `RESEND_API_KEY` | Transactional & campaign email sending (`send-email`, `mktg publish --adapter resend`). |
| **Typefully** | `TYPEFULLY_API_KEY` (+ `TYPEFULLY_SOCIAL_SET_ID`) | X/Twitter threads specialist, when the platform is not connected in `mktg accounts` (`social-campaign`). |
| **Gemini** (Nano Banana) | `GEMINI_API_KEY` | Single-shot image generation (`image-gen`). |

## API-vs-Browser Fork

Any platform that `mktg accounts --json` lists as connected -> `direct`, with no service in between. For the rest:

- X threads -> `typefully`.
- LinkedIn / Threads / Bluesky / Mastodon -> `postiz` -> `typefully` -> `file`.
- IG / TikTok / Reddit -> `postiz` -> browser profile (`brand/stack.md`) -> `file`.
- Facebook / YouTube -> `postiz` -> browser profile.
- Pinterest / Discord / Slack -> `postiz` -> `file`.

`mktg-native` only keeps a copy on this computer and never posts.

## Catalog Check Rule
`mktg catalog add <name> --input '<json>' --confirm` keeps a catalog in the project's own `catalogs-manifest.json`. It refuses license violations, adapter collisions and the catalogs that ship with mktg.
