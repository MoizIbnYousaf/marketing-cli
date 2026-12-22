# FAQ

Pre-emptive answers to the questions we expect most often. For anything that looks like a problem, go to `docs/SUPPORT-RUNBOOK.md` first -- the runbook is actionable; this page is conceptual.

---

## Product

### What is Studio?
A local-first marketing dashboard that runs on your machine. A Bun API server on `:3001` + a Next.js dashboard on `:3000`, driven by the `/cmo` skill in your AI coding agent terminal (Claude Code, Codex, Cursor, Antigravity, OpenCode, Pi, etc.). Studio ships inside `marketing-cli` and launches via `mktg studio`. You don't type in a chat window inside Studio; you talk to `/cmo` in your agent host, `/cmo` orchestrates 51 marketing skills (`50` playbook + `/cmo`), and Studio visualizes the state: Pulse, Signals, Publish, Brand, and Settings.

### What isn't Studio?
- It is not a hosted SaaS. No cloud account, no login.
- It is not an LLM wrapper. It never calls the Anthropic or OpenAI API. Your agent host runs `/cmo`.
- It is not a Postiz fork. It talks to Postiz over their public HTTP API with a bare `Authorization` header and no `@postiz/*` imports (AGPL firewall).
- It is not a replacement for a marketing team. It is one for a solo operator who wants leverage.

### Who is this for?
Solo builders, small teams, and founders who want to run their own marketing without setting up a full stack. If you already have a marketing team with HubSpot + Sprout + a brand agency, you're not the target.

### Why two processes (`:3000` + `:3001`)?
Separation of concerns. The Bun server owns SQLite, the `brand/` watcher, and the SSE stream. The Next dashboard is a pure UI that reads/writes through the API. Either can restart without bringing down the other.

### Why does `/cmo` live in my agent host instead of the studio?
Because the studio is not an LLM wrapper. `/cmo` is a modular orchestrator (`skills/cmo/SKILL.md` + `skills/cmo/rules/*.md`) that routes across 51 skills and 7 agents; it needs a real agent runtime with tool use and file-write primitives. The studio is eyes, `/cmo` is brain.

### Do I need an AI coding agent (like Claude Code, Codex, or Cursor)?
For the full experience, yes. You can open the dashboard and use every read-only surface without it (browse signals, view/edit brand files, inspect the publish queue). But every "do something smart" action (generate content, refresh trends, rewrite voice) runs `/cmo` under the hood.

### Does it work offline?
Partially, after the first start of each version, which downloads the dashboard's packages. The dashboard, SQLite, brand file editing, and reading existing signals work offline. `/cmo` requires network. Any skill that calls Exa, OpenSEO, Postiz, Typefully, Resend, or Gemini requires network.

---

## Data & privacy

### Where is my data stored?
Entirely on your machine:
- `./brand/*.md`: 10 markdown files that are your brand memory
- `./marketing.db`: SQLite for signals, activity, skill runs, publish log
- `./.env.local`: API keys (plaintext)

Nothing is uploaded unless `/cmo` runs a skill that explicitly calls an external API (Postiz, Resend, Exa, OpenSEO, Typefully, Gemini, ElevenLabs). You control which keys are set.

### Are my API keys encrypted?
No. `.env.local` is plaintext. Anyone with access to the project directory can read them. `.env.local` is gitignored by default. If your threat model needs encryption, use a tool like `direnv` + `sops` or your OS keychain and export at shell-launch.

### Does anything phone home?
The studio itself does not. `/cmo` and skills you invoke do, to the APIs you configured. There is no telemetry from the studio server.

### Can I run it on a shared machine?
You can, but the data directory will be visible to anyone who reaches your project dir. Both ports bind to loopback, and every API route except `/api/health`, `/api/schema`, `/api/help`, and `/api/auth/bootstrap` needs the bearer token stored at `~/.mktg/.runtime/studio-token` (the dashboard uses an HttpOnly session cookie). Do not run the studio on a shared or publicly-reachable machine without a firewall + reverse proxy + auth.

### Can I sync `brand/` across machines?
Yes: `brand/` is plain markdown in your project. Commit to git + push, or sync the folder. The SQLite DB (`marketing.db`) is not portable across machines cleanly; consider each machine its own.

---

## Skills & agents

### What's a skill?
A structured Markdown file under `skills/<name>/SKILL.md` that tells `/cmo` how to do one thing. 51 ship out of the box (`50` playbook skills + `/cmo`): brand voice extraction, keyword research, content atomizer, Postiz publishing, native publishing, etc. `mktg list --json` shows them all.

### What's an agent?
A sub-agent `/cmo` spawns for bounded research or independent review. 7 ship: 4 researchers (brand, audience, competitors, backlinks) and 3 reviewers (content, SEO, strategy). Research agents write to their declared target files (`brand/*.md`, or `.seo/backlink-targets.json` for `mktg-backlink-prospector`); reviewers never write.

### Skills never call skills?
Correct. That's the contract. `/cmo` orchestrates; skills are leaf nodes. If skill A needs skill B's output, it goes through `/cmo`, not through a direct call.

### Can I add my own skill?
Yes. `skills/create-skill/SKILL.md` is the how-to. Drop a new `SKILL.md` under `skills/<name>/`, register it in `skills-manifest.json`, run `mktg update` (or `mktg update --host all`), and restart your agent host to index it.

### Can I override a built-in skill?
Yes, by editing the installed copy in your host's skill directory (for example `~/.claude/skills/<name>/SKILL.md`). `mktg update` will re-copy the bundled version on next run, so commit your overrides to a fork or keep a patch.

---

## Integrations

### Postiz: which plan do I need?
Any plan with API access. The hosted plan works; self-hosted works. The studio hits:
- `GET /public/v1/integrations`: list connected providers
- `POST /public/v1/posts`: create post (draft / schedule / now, depending on your Postiz plan)
- `GET /public/v1/posts?startDate=...&endDate=...`: scheduled/published queue
- `GET /public/v1/is-connected`: heartbeat

Rate limit: 30 POST `/posts` per hour per org.

Postiz remains the network-publishing backend when configured. The native Studio publish surface also keeps a local provider registry, queue, and history for `x`, `tiktok`, `instagram`, `reddit`, and `linkedin`.

### Do I need Exa / OpenSEO / Typefully / Resend / Gemini / ElevenLabs?
No, all are optional. Each key unlocks a subset of skills:
- Exa (`EXA_API_KEY`) -> research skills (`landscape-scan`, `competitive-intel`, `audience-research`, `lead-generation`)
- OpenSEO (hosted OAuth or `OPENSEO_API_KEY` + `OPENSEO_MCP_URL`) -> measured SEO data (`openseo`, `keyword-research`, `seo-audit`, `off-page-seo`)
- Typefully (`TYPEFULLY_API_KEY`) -> `typefully` skill (X / LinkedIn threads)
- Resend (`RESEND_API_KEY`) -> `email-sequences`, `send-email`, `newsletter`, `mktg publish --adapter resend`
- Gemini (`GEMINI_API_KEY`) -> `image-gen`, `creative` image modes, `mktg ad render --backend gemini`
- ElevenLabs (`ELEVENLABS_API_KEY`) -> `text-to-speech`

### How does X / Twitter publishing work?
Publishing to X starts in the native local queue/history (`mktg-native`), then uses Typefully (`typefully` skill / adapter), Postiz (`postiz`), or browser automation for real external posting depending on the configured credentials and workflow.

---

## Dev & contributions

### I found a bug. Where do I file it?
- Visible in the dashboard: `docs/SUPPORT-RUNBOOK.md` first, then `github.com/MoizIbnYousaf/marketing-cli/issues`. Studio ships inside the same repo, so the CLI tracker is the right place.
- Under the hood in `/cmo` or a skill: same tracker. Include the skill name + `/cmo` transcript.

### Where's the architecture doc?
- `studio/CLAUDE.md`: Studio development standards and driver/dashboard contract.
- `docs/architecture.md`: code-level architecture.
- `docs/cmo-integration.md`: how `/cmo` <-> studio HTTP + SSE traffic flows.

### How do I run the tests?
```sh
bun run test          # unit + server + integration + dx + agent-dx (never bare `bun test`)
bun run test:e2e      # Playwright against a live server
bun run typecheck     # tsc --noEmit
bun run lint:em-dash  # zero U+2014 in shipped UI/lib/bin
```

### Bun vs Node: which?
The **server** (`server.ts`) and bin launcher (`bin/mktg-studio.ts`) are `bun run` only. The Next dashboard compiles under Node 20+. You need both on PATH.

### Why Tailwind v4 instead of v3?
For `@theme` custom-properties. The studio colors live in CSS variables, not Tailwind config. See `app/globals.css`.

---

## Customization

### Can I change the colors?
Edit `app/globals.css` -- the palette is the `:root` block, mapped to Tailwind utilities by the `@theme inline` block. There is no dark theme.

### Can I hide tabs I don't use?
Edit the shared workspace navigation contract first, then keep the sidebar, workspace tabs, mobile dock, command palette, shortcuts, and `/api/navigate` remaps in lockstep. The current primary surfaces are `pulse`, `signals`, `publish`, `brand`, and `settings`; legacy `content`, `trends`, `audience`, and `opportunities` must keep remapping to their new homes instead of hard-breaking.

### Can I swap Postiz for something else?
Yes. Implement an adapter in `src/core/publish/` and register it in `src/commands/publish.ts` (the CLI-side publish registry). The studio picks up new adapters automatically via `mktg publish --list-adapters --json`.

---

## Misc

### What's Bug #8?
A historical SSE subscription drop in the dashboard. The Activity panel would silently stop receiving events a few seconds after mount. Resolution: hoisted `<SSEBridge />` to the root layout and hardened `EventSource.onerror` to recover from stuck CONNECTING states.

### Why no em-dashes in docs?
A 2026-04-13 style audit pulled 51 of them from public docs. Em-dash is a writing-assistant tell. See the broader style guide in `CLAUDE.md`. `bun run lint:em-dash` enforces this in shipped UI/lib/bin source.

### What does "local-first" mean here?
Your data, your disk, your control. The studio works without an internet connection for everything that doesn't depend on external APIs. SQLite > remote DB. Markdown > database. File watcher > webhooks. Git > cloud sync. State lives on your filesystem, versioned with your project, portable between machines.

### How does this compare to hosted alternatives?
See `brand/competitors.md` after running `/competitive-intel` (or asking `/cmo` to refresh competitor research). The short version: hosted marketing stacks optimize for team collaboration + enterprise controls. Studio optimizes for one operator with leverage, local data ownership, and an agent brain.
