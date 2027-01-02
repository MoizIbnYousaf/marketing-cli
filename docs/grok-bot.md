# Grok Bot CMO template

This folder ships a shareable Grok Bot template for marketing-cli. The bot is a CMO and social media manager. It drafts, measures, and asks. It does not post, email, or spend without the owner's yes.

The machine-readable recipe is [`grok-bot/cmo.template.json`](../grok-bot/cmo.template.json). Rebuild it from source with `node scripts/build-grok-bot-template.mjs`. Check it with `node scripts/validate-grok-bot-template.mjs`.

## What the official docs say

Start at [docs.grok.com/llms.txt](https://docs.grok.com/llms.txt). The pages that govern this template:

| Topic | Page |
|---|---|
| Share and import a bot template | [Create and manage Bots](https://docs.grok.com/grok-bot/bots.md) |
| Skills and routines | [Skills and routines](https://docs.grok.com/grok-bot/skills-routines-and-automations.md) |
| Approvals | [Approvals, security, and privacy](https://docs.grok.com/grok-bot/approvals-security-and-privacy.md) |
| Plugins and MCP | [MCP support](https://docs.grok.com/grok-bot/mcp.md), [Use the computer and apps](https://docs.grok.com/grok-bot/computer-and-apps.md) |
| Routine limits | [Routine triggers](https://docs.grok.com/grok-bot/routine-triggers.md) |
| Deep links for plugins | [Deep links](https://docs.grok.com/grok-bot/deep-links.md) |

The public docs describe the share flow and say a template exposes identity, description, skills, and routines. They do not publish the JSON schema. The recipe fields match public marketplace templates (`profile`, `memory`, `skills`, `routines`, `plugins`, `gettingStarted`). A public template must not contain API keys, tokens, customer data, or anything else you would not put in a public document.

## Import the template

Grok Bot imports a published template from a share link. This repository stores the recipe so anyone can inspect it, rebuild it, and publish their own copy.

1. Open Grok Bot and create a bot, or use a bot you own.
2. Give that bot the contents of `grok-bot/cmo.template.json`: profile, memories, skills, routines, and the optional X plugin.
3. When the bot matches the recipe, open its details, choose Share, then Create a copy. Publish the template and copy the link.
4. The recipient opens the preview and chooses Add to Grok Bot. Adding a template copies the configuration. It does not copy the computer, logins, or chat history.

On first chat, the imported bot runs the `getting-started` skill. It asks one question at a time: install `mktg`, copy skills with `mktg update --host grok-bot`, `mktg start <site>`, channels, approval preferences, then cadence. After the answers it writes memories and creates the three draft-only routines.

Grok Bot host support already lives in this repo: [`skills/cmo/rules/grok-bot.md`](../skills/cmo/rules/grok-bot.md) and `mktg update --host grok-bot`. The template packs playbooks from the same `SKILL.md` files that copy route installs, so the two stay in sync. After marketing-cli is on the computer, prefer the installed skill copies if they are newer.

Until a public share link for this recipe exists, import is a local rebuild: paste or load the JSON into a bot you control, then share that bot.

## Install marketing-cli on the bot's Linux computer

Grok Bot works on a persistent Linux cloud computer. The getting-started skill installs marketing-cli there.

Native binary, no Node.js:

```bash
curl -fsSL https://www.marketing-cli.com/install.sh -o /tmp/mktg-install.sh
# read the file, then:
sh /tmp/mktg-install.sh --no-plugins
export PATH="$HOME/.local/bin:$PATH"
mktg doctor --json
```

Build from source when the native binary cannot run. On Debian or Ubuntu, `scripts/install-linux.sh` needs clang, lld, pkg-config, curl, meson, ninja-build, xz-utils, g++, and the `-dev` libraries listed in that script, plus ffmpeg:

```bash
sudo apt-get update && sudo apt-get install -y clang lld pkg-config curl meson ninja-build xz-utils g++ liblitehtml-dev libgumbo-dev libjson-c-dev libpixman-1-dev libnanosvg-dev libssl-dev libsqlite3-dev libcurl4-openssl-dev libicu-dev libbrotli-dev zlib1g-dev libcairo2-dev libpango1.0-dev libfreetype6-dev libfontconfig1-dev libharfbuzz-dev libpng-dev libwebp-dev libjpeg-dev fonts-dejavu-core ffmpeg
./scripts/install-linux.sh
```

Then:

```bash
mktg start their-site.com --as grok-bot --json
mktg cmo brief --json
```

On Linux, `mktg outbox timer on` is not available. If the owner later wants timed sends, schedule `mktg outbox run --timer --json` with cron or a systemd user timer. Timed sends still need a yes that covers that post.

## What the owner connects, per channel

marketing-cli never asks the owner to make a developer app for the common hand-off places. Connecting is at most one sign-in on the platform's own page. Where a platform will not let a small program post, the bot drafts, copies the words, opens the page, and the owner presses the last button.

| Place | Official API from this computer | Hand-off | Notes |
|---|---|---|---|
| Bluesky | Yes, after one connect. Posts after a yes. Sign-in lasts two weeks. | | 300 letters, up to 4 pictures or one video |
| Mastodon | Yes, after one connect. Posts after a yes. | | Limits depend on the server |
| Discord | Yes, after one connect. Posts after a yes. | | 2000 letters |
| Telegram | Yes, after one connect. Posts after a yes. | | 4096 letters |
| X | Only with the owner's own app keys (`mktg accounts add x --with-key`). Each post can cost X API credits. | Default: print the words and the link. The owner presses Post. | 280 letters. No standing permission. No clipboard on this Linux computer. |
| Threads | Same as X: own keys, or hand-off. | Default hand-off | 500 letters |
| LinkedIn | Hand-off unless the owner already has a posting path they chose | Words copied, page opened | |
| Instagram | Hand-off. Needs a picture or video. | Words copied, page opened | |
| TikTok | Hand-off. Needs a picture or video. | Words copied, page opened | |
| Reddit | Hand-off. Disclose affiliation. No engagement bait. | Words copied, page opened | |
| YouTube, Pinterest, Facebook, Slack, Substack, Medium, WhatsApp, Hacker News | Hand-off unless a later adapter or Postiz is connected | Words copied, page opened | YouTube and Pinterest need media |

Optional extras, never assumed:

- Postiz, with `POSTIZ_API_KEY`, for channels the owner already connected there
- Typefully, for X threads
- Resend, for email
- The X Grok Bot plugin (`pluginId` 49086599) for reading posts. Reading is not posting.

Secrets stay in Vault, a Secure Form, or the secure secret card. They do not go in chat, memory, or this template.

## Approval rules

Nothing posts, schedules, DMs, emails, connects an account, or spends money without the owner's explicit yes on the exact copy, account, and time.

When `mktg` answers `NEEDS_YES`, the bot shows `error.yes.leaves`, asks, and runs `error.yes.command` with `--yes-by "<their name>" --said "<their words>"`. The code after `--yes-to` in it says what the person saw. The record is `marketing/yes.json`.

There is no standing permission for X, email, or paid spend. Routines only draft and ask.

A Grok Bot approval card and a marketing-cli yes are both required when both apply. Auto-review Ask first rules are a useful extra: ask first before sending email, publishing, or purchasing.

## Costs and limits

- marketing-cli is open source. The first plan needs no paid marketing-cli account.
- Grok Bot usage is billed on the owner's Grok Bot plan. Each routine run spends usage. See [How much does Grok Bot cost?](https://docs.grok.com/grok-bot/faq.md).
- X API posts, when the owner uses their own keys, cost X credits. The CLI names the price before a paid call.
- Postiz, Typefully, Resend, OpenSEO, ads, and other outside services have their own prices. The bot says the price first and stays under a limit only the owner can raise.
- Grok Bot allows 50 routines per bot. This template ships 3.
- Channel letter limits are in the table above and in `mktg accounts`.
- Before a post or a schedule, run `mktg accounts ready <place> --json`. Sourced caps, including YouTube's daily upload limit, are in `mktg accounts limits --json`.

## Skills in the template

`getting-started` and `approval-gate` belong to the template. The other skills are packed from `skills/<name>/SKILL.md` so they stay in sync with the repo:

- CMO and setup: `cmo`, `marketing-setup`, `marketing-loops`
- Channels: `social-campaign`, `postiz`, `send-email`, `video-content`, `direct-response-copy`, `brand-voice`, `audience-research`
- SEO and AEO: `seo-audit`, `seo-content`, `off-page-seo`, `ai-seo`, `openseo`
- Competitors: `competitive-intel`, `landscape-scan`, `marketing-teardown`

The packed `cmo` skill includes the pointer to `rules/grok-bot.md`. If a later change adds a native Grok Bot skill export under `grok-bot/exported-skills/`, the builder uses those files instead of `SKILL.md`.

## Rebuild and check

```bash
node scripts/build-grok-bot-template.mjs
node scripts/build-grok-bot-template.mjs --check
node scripts/validate-grok-bot-template.mjs
node --test scripts/grok-bot-template.test.mjs
```
