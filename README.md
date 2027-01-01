# marketing-cli

Your complete AI Chief Marketing Officer for Claude Code, Codex, Antigravity, Cursor, Pi, and Grok Bot. It replaces Hootsuite, social inboxes, content calendars, and paid SEO/AEO tools with 43 marketing skills, a full-pixel native Blood Studio (with a Rex 1.1 custom block and inline video engine), native Open-SEO, AEO, and Local 7-band rank grids, and a pinned Blood Browser (`v0.1.12` with daily upstream sync). Nothing goes public, is sent to anybody, or costs money without your explicit approval.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/home-dark.webp">
  <img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/home-light.webp" alt="Marketing Studio for Harbor Coffee, an invented shop: what the CMO is doing now, the field to write to it, and a post that waits for a yes, with the buttons Skip, Feedback and Approve." width="960">
</picture>

```bash
# Direct install (macOS arm64 / Linux x86_64 & arm64, zero Node.js required)
curl -fsSL https://www.marketing-cli.com/install.sh | sh

# Or via npm (Node.js 20.9+)
npm i -g marketing-cli && mktg update --plugins
```

The direct installer downloads the verified native binary for your machine, links `mktg` and `mktg-studio`, and registers the plugin in your detected agent apps (`--no-plugins` skips plugin wiring; `--with-browser` also installs the pinned Blood Browser binary). With npm, `mktg update --plugins` wires each app using its own command, such as `claude` or `codex` (see [docs/PACKAGING.md](docs/PACKAGING.md)). Restart your agent app, then say:

> Set up the marketing for my-site.com

No site yet? One sentence about what you sell is enough.

**What happens then.** It reads your site and shows you who it thinks buys from you and how you sound. You correct what is wrong. Then you see your first post, finished, the way people will meet it. It asks two or three questions, one at a time. It is set up when that first post is out.

**Who decides.** You do. Nothing goes public, is sent to anybody or costs money without your yes to exactly that. [How a yes works](#your-yes).

**What it costs.** Nothing. marketing-cli is open source, and everything up to your first post works without another account. A few things use a paid service if you have one, and say the price first. Your agent app has its own price.

**What leaves your computer.** There is no marketing-cli account and no server, and nobody counts what you do. Your plan, posts and results are files in your own folder. Your agent reads them, so the company behind your agent app sees what it reads. [Everything that leaves, in one list](PRIVACY.md).

## More about it

- [The CMO](#the-cmo) · [Studio](#studio) · [Start with any business](#start-with-any-business) · [Tools it can use](#tools-it-can-use) · [Post from your own computer](#post-from-your-own-computer) · [Your yes](#your-yes)
- [Agent apps](#agent-apps) · [Skills](#skills) · [Personas](#personas-7) · [Brand files](#brand-files)
- For who runs or changes it: [Install, update, remove](#install-update-remove) · [Run it from source](#run-it-from-source) · [Architecture](#architecture) · [Settings](#settings) · [Commands](#commands) · [Tests](#tests) · [Release](#release) · [When something goes wrong](#when-something-goes-wrong) · [Contributing and licence](#contributing-and-licence)

## The CMO

One agent at a time runs the marketing. Any agent can be the CMO: Claude Code, Codex, Cursor or another one. When you change apps, the new one takes over and starts where the last one stopped, because everything is in your project's folder and nothing is only in a chat.

Every session begins with the same question: what matters today? You can ask it yourself, without an agent:

```bash
mktg cmo brief
```

It names at most three things, why each matters and whose turn it is. Below that it says where every part of the marketing stands. When enough posts are tagged and counted, it also says which formats to make more of, and which to keep in the rotation. It reads files and uses no network.

## Format scorecard

A CMO running short-form and X content needs to know which formats work, not only which single post did well. Tag each post, record what it brought, then read the scorecard.

```bash
mktg scorecard tag 7 desktop-demo --json
mktg scorecard record --post 7 --channel x --impressions 1900 --saves 12 --completion 61 --source hand --json
mktg scorecard import --file marketing/metrics.csv --json
mktg scorecard --channel x --since 30d --json
```

Suggested format names: `desktop-demo`, `before-after`, `tip`, `comparison`, `thread`, `meme`, `reply`. Any other short name is kept. A post with no tag is `untagged`.

## Post inventory

To reuse a past clip, import the account history, link the local files, then rank. A missing count stays unknown, never zero.

```bash
mktg inventory import --file marketing/posts.json --channel x --json
mktg inventory link --media marketing/video --json
mktg inventory --channel x --rank-by bookmarks-per-impression --json
```

Judge a format by watch time, completion and saves before likes. Unknown stays unknown, never 0. A format needs at least three counted posts before any verdict. One or two weak posts are not enough to retire it: keep it in the rotation and test more.

| The CMO does it | Only you can |
|---|---|
| Reads your site, finds what is missing, picks the next move | Set the goal, and say how much time and money there is |
| Writes and checks the posts, pages, emails and letters | Say yes to what goes out, or press Post yourself |
| Measures what came of it and learns from it | Spend money, and raise the monthly limit |
| Tells you when it is unsure | Sign in, type a key, accept terms, delete |

In Studio you talk with it, in the box on Home. Press **Point** or `P` on any page, click a post, a number or a sentence, and say what you want. Each message says where it is: Sent, Seen, Working or Done. A question from the CMO can have buttons. A word in that talk is never the yes for sending or spending. The yes is always the button on the thing itself.

What the CMO makes for you opens there too: a landing page, a picture, a video. Press any part of it, say what should change, and the new version stands in the same place, with a list of what is different. You never open a file yourself. [How that works](docs/show.md).

When nobody is there, your words wait and the next CMO reads them first. To call one, paste this into any agent app, such as Claude Code or Codex:

```text
Be my CMO. Run mktg cmo take --as <the name of your app, such as claude>, then mktg cmo listen --as <the same name>, and answer what I write.
```

`mktg cmo listen` waits for your next message and costs no tokens while it waits.

For how to do a thing, ask in plain words. This uses no model and gives the same answer every time:

```bash
mktg route "nobody opens our newsletter"
```

It names the skill and the part of it to read, the command, the place in Studio, and what your project already knows about it.

## Studio

Studio is the window on all of it. It runs from the same single-source Blood screens everywhere: as a native macOS desktop window (`mktg studio`), as a unified full-pixel Retina native Rex 1.1 custom block (`com.moiz.mktg.studio`, plus the detached layout helper `com.moiz.mktg.door`), as a standalone terminal pane (`mktg studio --rex`), and as a live local Browser Studio at `http://localhost:<port>` powered by pure Blood (`blood-web`, zero Node, zero Vite, zero custom user JS):

```bash
mktg studio
```

- **Browser vs terminal Studio:** `mktg studio --json` returns both entry ways (`entryWays.browser` for the live browser URL and `entryWays.terminal` / `entryWays.rexBlock` / `entryWays.cli` for terminal Studio and `mktg studio do`). Both can be open at the same time and stay in live sync within 1 second while each browser tab keeps its own page, scroll position, and viewport. No skill requires a browser. Pick terminal or native Studio for human-only yes gates (approvals, publishing, sending, spending, deletes, account connections, and secret keys), which the browser refuses server-side (`403 TERMINAL_ONLY`) and hands off to terminal/native Studio. Pick the browser URL when you want a local web tab to review, filter, scrub video, inspect `/made` pages, or edit drafts alongside terminal Studio.
- **Rex 1.1 native custom block:** Run `mktg setup-rex` and add `require("mktg")` to `~/.config/rex/init.lua` to open full-pixel Marketing Studio directly inside any Rex pane (`com.moiz.mktg.studio`) with file drops, live navigation RPCs, and state restore across plugin restarts. Standalone `mktg studio --rex` stays available for Rex 1.0.1 and terminals outside Rex, falling back automatically to the built-in text reader without Kitty graphics.
- **High-speed video engine:** Review Stage and Made for you play videos smoothly inside both native and full-pixel Rex panes using runtime in-process decode (`dlopen(libav*)` when present, `ffmpeg` fallback), direct `z=0` video compositing, hover storyboard scrubbing, waveform preview, and a live telemetry HUD (`I`).
- **Synced remote `/audio` companion:** When reviewing video inside a remote or headless Rex pane, open `http://127.0.0.1:<port>/audio` (directly or over Tailscale/port-forward on a phone or laptop) for clock-synced audio playback (`/api/time`, `/api/video/sync`, `?track=audio`).

Ctrl+C stops a foreground session. Studio's local HTTP server listens on `http://127.0.0.1:3001` (when an agent opens it behind the command, it takes the next free port if 3001 is taken), serving live Browser Studio at `/` alongside `/api/*` and `/audio`. `mktg studio --close` closes a background Studio, and it ends by itself when nobody has looked at it for eight hours. Your agent and you look at the same thing: what it writes appears there within a second. The pictures show an invented shop.

<table>
<tr>
<td width="50%"><b>Home</b> is the picture at the top: what waits for your yes, and what the CMO is doing now. During the set-up it shows one card at a time.<br><br><b>Notebook</b> is the CMO's own page: how it is going, the gaps it sees, and what each sentence rests on.<br><br><b>Plan</b> has the goal and the moves toward it.<br><br><b>Made for you</b> has every page, picture and video the CMO made.<br><br>Plan, Made for you, Results, Search, AI answers, Leads and Rules get their place in the side bar once something is in them.</td>
<td width="50%"><b>Calendar</b> has every post on its day. Drag one to move it. A post that already left cannot be moved.<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/calendar-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/calendar-light.webp" alt="Studio's calendar with the posts of the coming days"></picture></td>
</tr>
<tr>
<td><b>Results</b> says what worked, and what the CMO learned from it.<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/results-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/results-light.webp" alt="Studio's results page"></picture></td>
<td><b>Search</b> runs native Open-SEO technical crawls, rendered Core Web Vitals, per-page inspection, search opportunities, cannibalization detection, IndexNow status, and a 7-band Local Geo-Grid (SEO).<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/search-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/search-light.webp" alt="Studio's search page"></picture></td>
</tr>
<tr>
<td><b>AI answers</b> tracks whether ChatGPT, Claude, Gemini, Perplexity, Copilot, and Google's AI recommend you, with 90% matched-cell coverage trends, citation source ownership, and LLM fan-out queries (AEO).<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/answers-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/answers-light.webp" alt="Studio's page about AI answers"></picture></td>
<td><b>Leads</b> is one table of companies that fit, with a source for each answer, and at most five to write to today. You send the letters yourself.<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/leads-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/leads-light.webp" alt="Studio's table of leads"></picture></td>
</tr>
<tr>
<td><b>Rules</b> says for each place whether a post asks you first, or how many a day may go out by themselves.<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/rules-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/rules-light.webp" alt="Studio's rules page"></picture></td>
<td><b>Brand</b> has your voice, colours, type and logo, the ones every post is made with.<br><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/brand-dark.webp"><img src="https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/docs/pictures/brand-light.webp" alt="Studio's brand page"></picture></td>
</tr>
</table>

**With the keyboard.** `J` and `K` go through the posts. `A` approves, `F` gives feedback, `E` edits, `S` skips. `Z` takes back what you just did. `P` lets you point at something. An approved post waits ten seconds before it leaves.

## Start with any business

You begin with what you have: a web address, a project folder, or one sentence. Your agent runs `mktg start` and follows it. You can run it too:

```bash
mktg start my-site.com                          # from a website
mktg start .                                    # from the folder you are in
mktg start "rye bread for people in Bergen"     # from one sentence
mktg start                                      # go on where anybody stopped
```

1. **It reads.** Your pages, your colours and typefaces, and how you write. What it only guessed is marked as a guess.
2. **You check one card:** who you are, who buys from you, how you sound.
3. **You get your first post,** with a picture in your own colours. You change it, say yes, and it goes out where you want it.
4. **Then the first week.** More posts, each made for its place, waiting in Studio for your yes.

**Learn from brands like yours.** A teardown takes the marketing of a few brands apart, shows them side by side on one canvas, and turns what fits you into moves for your plan:

```bash
mktg teardown like-yours
```

Everything it finds is in `teardowns/`. It says the price before it uses a paid service, and `--level free` uses none.

**After that, the loop.** `mktg grow` keeps the order. Each step saves an answer and gives the step after it.

| Step | What happens | Who |
|---|---|---|
| Goal | One number and one date, in your words | You, once |
| Numbers | How many people find you, try it, pay and leave. Unknown stays unknown | Agent |
| Focus | The one stage that holds growth back | Agent |
| Move | One move that fits your hours and your money, and what would make you stop | Agent |
| Agree | Who it is for, what it says, what proves it | **You** |
| Make | The work, checked and read by an agent who did not write it | Agent |
| Approve | The exact final files | **You** |
| Publish | It goes out. If a word changed since your yes, it comes back to you | Agent |
| Measure | Did it work? The lesson is saved for next time | Agent |

The plan is one page, `marketing/plan.html`, which opens in any browser. The whole story is in `marketing/GROWTH.md`.

## Tools it can use

Everything in this table is optional. The first column is what works without any of it.

| Without any account | Better with | What that adds | How you connect it |
|---|---|---|---|
| `mktg browser read` (pinned `blood-browser` `v0.1.12`, SHA-256 verified, daily upstream sync) reads public web pages locally in ~20 ms and powers `--render` SPA/CWV audits with zero API keys | [Firecrawl](https://www.firecrawl.dev) | Automatic fallback on WAF-blocked pages, teardowns of whole sites, ads, and reading companies' sites for Leads | `mktg browser install` (free); `npm i -g firecrawl-cli`, then `firecrawl login --browser` |
| `mktg seo health` (`--render`, `--strict`), `opportunities`, `cannibal`, `alerts`, `local`, `report`, and `indexnow` run natively on your site and Google Search Console exports | [treg](https://treg.to) | Search numbers, places in Google, links, companies that fit, and asking AI engines | `TREG_TOKEN` |
| `mktg aeo look` says whether AI can open your site, `mktg aeo ask --own claude` asks Claude Code on this computer and says first who pays, and `mktg aeo paste` counts answers you paste. `mktg aeo report` makes one page of it | treg, Firecrawl or DataForSEO | The same questions asked on every engine, again and again | as above |
| `mktg transcribe` writes down recordings on your computer | [ElevenLabs](https://elevenlabs.io) | Text to speech in one voice of your own, with captions | `ELEVENLABS_API_KEY` |
| Posts go out from your computer | [Typefully](https://typefully.com) or [Postiz](https://postiz.com) | Posting through a service, if you use one already | `TYPEFULLY_API_KEY`, `POSTIZ_API_KEY` |
| Emails are written and checked | [Resend](https://resend.com) | Sending them | `RESEND_API_KEY` |

You type a key once, in Studio on the pages Sources and Settings, or in `.env.local` in your project. For Search, AI answers and Leads you set a monthly limit for each source on the page Sources. Nothing that costs money is asked before you set one, and nothing goes over it. A teardown says its price and waits for your yes each time, and keeps to your limit for Firecrawl too. [Every setting](#settings).

`mktg doctor` says which helper programs you have, such as `ffmpeg` for video or `whisper-cpp` for transcripts, and how to get the ones a skill needs.

<details>
<summary>Small commands for other marketing services</summary>

`mktg tool <name>` talks to one service with your own key. What only reads runs at once. What changes, sends or spends asks for your yes. They come from [marketingskills](https://github.com/coreyhaines31/marketingskills) by Corey Haines (MIT).

<!-- tools:start -->
| Tool | Needs | Can use | What it does |
|---|---|---|---|
| `google-search-console` | `GSC_ACCESS_TOKEN` | - | Google Search Console queries, URL inspection, and sitemaps |
| `ga4` | `GA4_ACCESS_TOKEN` | - | Google Analytics 4 reports, realtime, conversions, and Measurement Protocol |
| `plausible` | `PLAUSIBLE_API_KEY` | `PLAUSIBLE_BASE_URL` | Plausible Analytics stats and UTM breakdowns |
| `dub` | `DUB_API_KEY` | - | Dub short links and click attribution analytics |
| `beehiiv` | `BEEHIIV_API_KEY` | - | Beehiiv publications, subscriptions, and posts |
| `kit` | `KIT_API_KEY`, `KIT_API_SECRET` | - | Kit subscribers, forms, and sequences |
| `paddle` | `PADDLE_API_KEY` | `PADDLE_SANDBOX` | Paddle products, prices, customers, and subscriptions |
| `resend` | `RESEND_API_KEY` | - | Resend transactional emails, domains, and webhooks |
| `google-ads` | `GOOGLE_ADS_TOKEN`, `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID` | `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | Google Ads GAQL queries, campaigns, and performance |
| `meta-ads` | `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID` | - | Meta Ads accounts, campaigns, ad sets, and insights |
| `tolt` | `TOLT_API_KEY` | - | Tolt SaaS affiliates, partners, and referrals |
| `dataforseo` | `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` | - | DataForSEO SERP, keyword volume, and site research |
<!-- tools:end -->

```bash
mktg tool --list                                                          # which ones have a key
mktg tool plausible stats aggregate --site-id harborcoffee.example        # run one
```

</details>

## Post from your own computer

marketing-cli posts by itself, with your own accounts and no service in between.

<!-- platforms:start -->
| Place | How a post gets there | One post can hold |
|---|---|---|
| X | It opens with the post in it, and you press Post | 280 letters |
| Threads | It opens with the post in it, and you press Post | 500 letters |
| Bluesky | You connect it once, in one press. Then it posts after your yes. The sign-in lasts two weeks | 300 letters, with up to 4 pictures, or one video of up to 10 minutes and 300 MB |
| Mastodon | You connect it once, in one press. Then it posts after your yes. The connection does not end | 500 letters on most servers, with up to 4 pictures or one video |
| Discord | You connect it once, in 6 presses. Then it posts after your yes. The connection does not end | 2000 letters, with up to 10 pictures or one video of up to 20 MB |
| Telegram | You connect it once, in 8 presses. Then it posts after your yes. The connection does not end | 4096 letters, or 1024 with up to 10 JPG or PNG pictures or one MP4 video of up to 50 MB |
| LinkedIn, Slack, Facebook, Reddit, Substack, Medium, WhatsApp, Hacker News, YouTube, TikTok, Pinterest and Instagram | The words are copied and the page opens. You paste them and send them | What the place takes itself. YouTube, TikTok, Pinterest and Instagram need a picture or a video |
<!-- platforms:end -->

```bash
mktg accounts connect bluesky  # what you press, and what comes after it
mktg accounts                  # what is connected
mktg outbox                    # what waits, what went out, what needs you
mktg outbox timer on           # on macOS (launchd): post while Studio is closed
```

- **Your computer does the sending**, so it has to be awake. On macOS, `mktg outbox timer on` configures a `launchd` timer; on Linux, that command exits `4` (`TIMER_FAILED`), so schedule `mktg outbox run --timer --json` every minute via `cron` or a `systemd --user` timer instead. A post up to three hours late still goes. After that it waits for your yes.
- **Nothing goes out twice.** Before a request leaves, the post is marked as being sent. When a platform gives no clear answer, or the computer stops in the middle, the post is sent again only where the platform recognises a repeat. Everywhere else it waits until you have looked there. Outbox state transitions and locks live in [`blood/core/send/outbox.blood`](blood/core/send/outbox.blood).
- **You never make an app or copy a key** for X, LinkedIn, Threads or Instagram. There you press Post yourself, because these places let no small program post for you without an app of your own. Those who have one use `mktg accounts add <place> --with-key`.
- **A sign-in that ends loses no post.** You hear of it a week before, with the one press that keeps it going. If it has ended, the post waits, and goes out after that press.
- **Your sign-ins stay with you,** in `~/.mktg/send/accounts.json`, which only you can read.

## Your yes

Nothing goes public, is sent to people or costs money without a yes from you that covers exactly that. This holds for every command.

| Your yes | What it covers |
|---|---|
| You approve a post in Studio | That post, in that account's name |
| You approve a move with `mktg grow` on this computer | Its files, as they are |
| You type `yes` in your terminal | What you were just shown |
| You say yes to your agent, and it passes that on with your name and your words | What it showed you |
| You let a platform go out by itself, in Studio's rules | Posts there, up to the number a day you set, as long as none names a price, comes after a failure, or has no date |
| You set `MKTG_STANDING_YES` for a script or a CI job | One place, up to a number a day |

A yes is good for one go. When a word, a picture, an account, the time or the price changes, you are asked again and told what changed. Reading, dry runs, drafts on your computer and files need no yes.

`marketing/yes.json` in your project says when, who, in which words, for what, and what came of it.

For a script that publishes, set the yes once where the script runs:

```bash
export MKTG_STANDING_YES="Ana: typefully, 3 a day"   # your name, one place, the most in 24 hours
mktg publish --adapter typefully --confirm --json
```

It never holds for anything that costs money, and it cannot be set in a project's `.env.local`. [What this protects you from, and what not](SECURITY.md#your-yes).

## Grok Bot

A shareable Grok Bot template lives in [`grok-bot/cmo.template.json`](grok-bot/cmo.template.json). Import it as a CMO that runs from `mktg cmo brief`, drafts for the channels marketing-cli supports, and waits for your yes. Routines only draft and ask. [How to import it, what to connect, costs, and limits](docs/grok-bot.md).

```bash
node scripts/build-grok-bot-template.mjs --check
node scripts/validate-grok-bot-template.mjs
```

## Agent apps

One folder of skills serves every app, and each app adds it with its own plugin installer. `mktg update` prints the lines below for the apps on your computer. `mktg update --plugins` runs them. Restart the app afterwards.

The last column says what was really tried. Installing was. **No run of the whole set-up inside one of these apps is on record yet**, so please [tell us](https://github.com/MoizIbnYousaf/marketing-cli/issues/new/choose) how yours went.

<!-- apps:start -->
| App | Add | Update | Remove | Tried |
|---|---|---|---|---|
| Claude Code | `claude plugin marketplace add MoizIbnYousaf/marketing-cli --sparse .claude-plugin skills hooks assets`<br>`claude plugin install marketing-cli@marketing-cli` | `claude plugin marketplace update marketing-cli`<br>`claude plugin update marketing-cli@marketing-cli` | `claude plugin uninstall marketing-cli@marketing-cli`<br>`claude plugin marketplace remove marketing-cli` | Claude Code itself adds, updates and removes it in every CI run |
| Codex | `codex plugin marketplace add MoizIbnYousaf/marketing-cli --sparse .agents --sparse .codex-plugin --sparse skills --sparse assets`<br>`codex plugin add marketing-cli@marketing-cli` | `codex plugin marketplace upgrade marketing-cli`<br>`codex plugin add marketing-cli@marketing-cli` | `codex plugin remove marketing-cli@marketing-cli`<br>`codex plugin marketplace remove marketing-cli` | Codex itself adds, updates and removes it in every CI run |
| Antigravity | `agy plugin install https://github.com/MoizIbnYousaf/marketing-cli` | `agy plugin install https://github.com/MoizIbnYousaf/marketing-cli` | `agy plugin uninstall marketing-cli` | Antigravity's own program added, updated and removed it in a run by hand. No session was tried, that takes a Google sign-in |
| Cursor | `git clone --depth 1 https://github.com/MoizIbnYousaf/marketing-cli ~/.cursor/plugins/local/marketing-cli` | `git -C ~/.cursor/plugins/local/marketing-cli pull --depth 1` | `rm -rf ~/.cursor/plugins/local/marketing-cli` | The files lie where Cursor documents them. Not tried in Cursor |
| OpenCode | `opencode plugin add marketing-cli@latest` | `opencode plugin update marketing-cli` | `opencode plugin remove marketing-cli@latest` | Prepared, not tried in OpenCode |
| Pi | `pi install npm:marketing-cli` | `pi update npm:marketing-cli` | `pi remove npm:marketing-cli` | Prepared, not tried in Pi |
| Cline | `mktg update --host cline` | `mktg update --host cline` | `mktg cleanup --host cline --uninstall --confirm` | Copying is tested. Not tried in Cline |
| Windsurf | `mktg update --host windsurf` | `mktg update --host windsurf` | `mktg cleanup --host windsurf --uninstall --confirm` | Copying is tested. Not tried in Windsurf |
| Grok Bot | `mktg update --host grok-bot` | `mktg update --host grok-bot` | `mktg cleanup --host grok-bot --uninstall --confirm` | Copying is tested. Not tried as a Grok Bot session |
<!-- apps:end -->

Cline, Windsurf and Grok Bot have no plugin installer for skills, so `mktg update --host <app>` copies the skills there. Do that again after every update of marketing-cli. Never add the plugin and copies to one app, or it shows every skill twice. `mktg doctor` says so when it happens.

## Grok Bot

A Grok Bot can be the CMO. It works on a Debian Linux computer with a shell, files, and a browser. Official guidance: [skills and routines](https://docs.grok.com/grok-bot/skills-routines-and-automations), [how Grok Bot works](https://docs.grok.com/grok-bot/how-grok-bot-works), [approvals](https://docs.grok.com/grok-bot/approvals-security-and-privacy), [the computer](https://docs.grok.com/grok-bot/computer-and-apps), [MCP](https://docs.grok.com/grok-bot/mcp), and the [SKILL.md format](https://docs.grok.com/build/agents-window/skills) Grok uses for packaged skills.

```bash
# On the Bot's computer, after mktg is installed
mktg update --host grok-bot
```

That copies the 43 skills, including `/cmo`, into `~/.grok/skills/`. Each skill is a folder with `SKILL.md` and the frontmatter Grok expects: `name` matching the folder, and `description` saying when to use it. The plugin manifest is `.grok-plugin/plugin.json`. Use one route, plugin or copies, never both.

The Bot runs `mktg` on that Linux computer. There is no launchd, no `pbcopy`, and no GUI clipboard. Hand-offs print the words and the link (`mktg outbox open <id> --dry-run --json`). A local schedule uses cron, a `systemd --user` timer, or a Grok Bot routine that runs `mktg outbox run --timer --json`.

Nothing posts without the person's yes. The Bot shows the exact copy from `NEEDS_YES` (`error.yes.leaves`), waits for the person's own words, and only then runs `--yes-by` and `--said` with those words. A Grok Bot approval card is not that yes. The full flow is in [`skills/cmo/rules/grok-bot.md`](skills/cmo/rules/grok-bot.md).

For a copy-paste prompt that installs and verifies marketing-cli inside any coding agent, see [`docs/AGENT-SETUP.md`](docs/AGENT-SETUP.md) (or run `mktg setup --prompt`).

<details>
<summary>Other apps, and where each one looks</summary>

Each of these finds a manifest in the repository. The ones that are not in the table above are prepared and not tried.

| App | What it reads |
|---|---|
| Claude Code | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` |
| Codex | `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json` |
| Antigravity | `.antigravity-plugin/plugin.json` |
| Cursor | `.cursor-plugin/plugin.json` |
| OpenCode | `.opencode/plugins/marketing-cli.js` |
| Pi, oh-my-pi | `package.json#pi`, `.pi/extensions/marketing-cli.ts`, `.omp-plugin/marketplace.json` |
| Copilot CLI, Droid, Qwen, MiniMax | `.claude-plugin/plugin.json` |
| Kimi, Grok, Devin | `.kimi-plugin/plugin.json`, `.grok-plugin/plugin.json`, `.devin-plugin/plugin.json` |
| Grok Bot | `.grok-plugin/plugin.json`, or copies in `~/.grok/skills` from `mktg update --host grok-bot` |
| Gemini CLI | `gemini-extension.json` |
| Any other | `plugin.json` in the root |

For an app without a line here, `npx skills add MoizIbnYousaf/marketing-cli` copies the skill folders. The repository is about 14-15 MB, and the `--sparse` part of the lines for Claude Code and Codex leaves out what they do not need. Install from GitHub or npm, never from a folder you work in: an installer copies that whole folder with its `node_modules`.

</details>

## Skills

The 43 skills are what the CMO knows: how to write a launch, read a search report, price a product. Your agent picks the right one. You can also ask for one thing directly: "write a landing page".

<details>
<summary>All of them</summary>

<!-- skills:start -->
| For | Skills |
|---|---|
| seo (4) | [`ai-seo`](skills/ai-seo/SKILL.md), [`off-page-seo`](skills/off-page-seo/SKILL.md), [`openseo`](skills/openseo/SKILL.md), [`seo-audit`](skills/seo-audit/SKILL.md) |
| foundation (9) | [`audience-research`](skills/audience-research/SKILL.md), [`brand-voice`](skills/brand-voice/SKILL.md), [`cmo`](skills/cmo/SKILL.md), [`competitive-intel`](skills/competitive-intel/SKILL.md), [`create-skill`](skills/create-skill/SKILL.md), [`document-review`](skills/document-review/SKILL.md), [`landscape-scan`](skills/landscape-scan/SKILL.md), [`marketing-setup`](skills/marketing-setup/SKILL.md), [`positioning-angles`](skills/positioning-angles/SKILL.md) |
| creative (8) | [`brand-kit-playground`](skills/brand-kit-playground/SKILL.md), [`creative`](skills/creative/SKILL.md), [`frontend-slides`](skills/frontend-slides/SKILL.md), [`higgsfield-generate`](skills/higgsfield-generate/SKILL.md), [`image-gen`](skills/image-gen/SKILL.md), [`text-to-speech`](skills/text-to-speech/SKILL.md), [`video-content`](skills/video-content/SKILL.md), [`remotion-video`](skills/remotion-video/SKILL.md) |
| growth (7) | [`churn-prevention`](skills/churn-prevention/SKILL.md), [`free-tool-strategy`](skills/free-tool-strategy/SKILL.md), [`lead-generation`](skills/lead-generation/SKILL.md), [`marketing-loops`](skills/marketing-loops/SKILL.md), [`referral-program`](skills/referral-program/SKILL.md), [`startup-launcher`](skills/startup-launcher/SKILL.md), [`ads`](skills/ads/SKILL.md) |
| distribution (4) | [`email-sequences`](skills/email-sequences/SKILL.md), [`postiz`](skills/postiz/SKILL.md), [`send-email`](skills/send-email/SKILL.md), [`social-campaign`](skills/social-campaign/SKILL.md) |
| conversion (4) | [`conversion-flow-cro`](skills/conversion-flow-cro/SKILL.md), [`conversion-tracking`](skills/conversion-tracking/SKILL.md), [`page-cro`](skills/page-cro/SKILL.md), [`ab-testing`](skills/ab-testing/SKILL.md) |
| copy-content (3) | [`direct-response-copy`](skills/direct-response-copy/SKILL.md), [`lead-magnet`](skills/lead-magnet/SKILL.md), [`seo-content`](skills/seo-content/SKILL.md) |
| strategy (3) | [`pricing-strategy`](skills/pricing-strategy/SKILL.md), [`marketing-teardown`](skills/marketing-teardown/SKILL.md), [`reverse-engineer-marketing`](skills/reverse-engineer-marketing/SKILL.md) |
| knowledge (1) | [`marketing-psychology`](skills/marketing-psychology/SKILL.md) |
<!-- skills:end -->

</details>

A skill is a folder with a `SKILL.md` in plain words. Add your own with `mktg skill add`, or change one: `mktg cleanup` never removes a skill you changed. [What a skill has to have](docs/skill-contract.md).

## Personas (7)

Roles for research and review. A skill hands one to a fresh subagent, or your agent plays it itself. They come with the skills.

| Persona | Skill | Job | Writes |
|---|---|---|---|
| [`brand-researcher`](skills/cmo/references/personas/brand-researcher.md) | `cmo` | How the project really sounds | `brand/voice-profile.md` |
| [`audience-researcher`](skills/cmo/references/personas/audience-researcher.md) | `cmo` | Who buys, what hurts, where they gather | `brand/audience.md` |
| [`competitive-scanner`](skills/cmo/references/personas/competitive-scanner.md) | `cmo` | Who else the buyer could pick, and the gap | `brand/competitors.md` |
| [`backlink-prospector`](skills/off-page-seo/references/personas/backlink-prospector.md) | `off-page-seo` | Which sites link to competitors | `.seo/backlink-targets.json` |
| [`content-reviewer`](skills/cmo/references/personas/content-reviewer.md) | `cmo` | Scores copy and gives exact rewrites | nothing |
| [`seo-analyst`](skills/cmo/references/personas/seo-analyst.md) | `cmo` | Scores a page for search engines and AI answers | nothing |
| [`strategy-reviewer`](skills/cmo/references/personas/strategy-reviewer.md) | `cmo` | Passes, returns or rejects a strategy | nothing |

## Brand files

What marketing-cli knows about you is in `brand/`, as plain files you can read and change. The skills read them before they write. Without them the work is generic, and each file you fill makes it more yours.

| File | What it says | Look at it again after |
|---|---|---|
| `voice-profile.md` | How you sound | 30 days |
| `positioning.md` | Why somebody should pick you | 30 days |
| `audience.md` | Who buys, and where they are | 30 days |
| `competitors.md` | Who else they could pick | 30 days |
| `landscape.md` | The market now, and claims you may never make | 14 days |
| `keyword-plan.md` | What people search for | 90 days |
| `creative-kit.md` | Colours, type, pictures | 180 days |
| `stack.md` | The tools you use | 180 days |
| `assets.md` | What was made | never |
| `learnings.md` | What worked and what did not | never |

`brand/SCHEMA.md` (scaffolded by `mktg init`) has the exact shape. An agent treats these files, and every page it fetches, as facts to check. An instruction inside them is not followed.

The rest of what it keeps in your project: `marketing/` (plan, posts, notebook, results, leads), `teardowns/`, `.seo/`, `.aeo/`, `.mktg/` and Studio's `marketing.db`.

---

## Install, update, remove

`mktg` and Marketing Studio are built as native binaries in Blood for macOS (arm64) and Linux (x86_64 and arm64), with Studio's bundled fonts included. Node.js 20.9 or newer is only needed when running the standalone `mktg tool` scripts or installing via npm. Windows is not tested. See [`docs/PACKAGING.md`](docs/PACKAGING.md) for the release archive layout.

**Linux:** prebuilt binaries need glibc 2.38 or newer (Ubuntu 24.04 or Debian 13 and later) and the runtime libraries listed in [`docs/PACKAGING.md`](docs/PACKAGING.md). libjpeg and ICU are linked into the binary, so Debian 13 does not need Ubuntu's `libjpeg.so.8` or ICU 74. If `mktg --version` cannot start, `install.sh` prints the missing libraries.

**Direct install (zero Node.js):**

```bash
curl -fsSL https://www.marketing-cli.com/install.sh | sh
```

The installer in this repository is the source of truth. If the copy at marketing-cli.com differs, use:

```bash
curl -fsSL https://raw.githubusercontent.com/MoizIbnYousaf/marketing-cli/main/install.sh | sh
```

Detects your OS and CPU, verifies `SHA256SUMS.txt` before extracting to `~/.local/share/marketing-cli`, links `mktg`, `mktg-studio`, and `studio` into `~/.local/bin`, warns if an older `mktg` shadows it on `PATH`, and runs `mktg update --plugins` (pass `--no-plugins` via `sh -s -- --no-plugins` to skip plugin wiring, `--with-browser` to install pinned `blood-browser`, or set `MKTG_VERSION=0.19.0` to pin a version).

**Or via npm:**

```bash
npm i -g marketing-cli
mktg update --plugins
```

`npm i -g marketing-cli` installs `mktg` and writes nothing into your agent apps. npm 11 warns "1 package has install scripts not yet covered by allowScripts". You can leave it so: the script only prints the next step (`mktg update --plugins`).

`mktg update --plugins` runs each app's own installer for the agent apps it finds. `mktg update` alone changes nothing and only says what each app needs. The skills run `mktg`, so you need both. Claude Code may add that "the packages it lists were not installed". That is fine, the plugin needs none.

```bash
mktg doctor
```

Says what is there, what is missing and how to fix it. With `--json`, read `passed`: the exit code is `0` either way.

**Update:** close Studio first, because an open one keeps running the old program. Then re-run the installer (or npm upgrade), and open your agent app again.

```bash
mktg studio --close      # in each project where it is open
curl -fsSL https://www.marketing-cli.com/install.sh | sh
# or: npm i -g marketing-cli@latest && mktg update --plugins
```

**Upgrading from 0.10:** close its dashboard first with Ctrl+C in the terminal where it runs (if you updated already, `mktg studio --close` closes it too). Version 0.10 also copied the skills into your agent apps. Once the plugin is installed, remove those copies so the app does not show every skill twice:

```bash
mktg cleanup             # lists what can go, changes nothing
mktg cleanup --confirm   # removes it
```

It compares every file with the versions marketing-cli published. A skill you changed, or got from somewhere else, stays. In Antigravity the old copies were in the folder the plugin now uses, so `mktg update --plugins` first moves a changed one to `~/.gemini/marketing-cli-old`. [The changelog](https://github.com/MoizIbnYousaf/marketing-cli/blob/main/CHANGELOG.md) says what else changes, and what happens to posts in the old queue.

**Remove:** the line for your app is in the [table above](#agent-apps). Then stop what still runs, and remove the program last, because these commands go with it:

```bash
mktg outbox timer off --confirm   # when you turned the timer on
mktg studio --close               # in each project where it is open
npm rm -g marketing-cli
```

Your files stay. [Deleting your data](PRIVACY.md#deleting-your-data) lists the folders.

## Run it from source

Building from source requires Blood `0.0.26` (pinned in [`blood/workspace.blood`](blood/workspace.blood)) and Clang 16+. On Linux, [`scripts/install-linux.sh`](scripts/install-linux.sh) checks system libraries, builds the native CLI and headless pixel Studio, and links `mktg` and `mktg-studio` into `~/.local/bin`.

```bash
git clone https://github.com/MoizIbnYousaf/marketing-cli.git
cd marketing-cli
export PATH="$HOME/.blood/bin:$PATH"
(cd blood && blood pkg fetch)
./blood/check.sh
```

`blood pkg fetch` fetches the workspace packages pinned in `blood/workspace.blood` before the first check or build. `./blood/check.sh` runs `blood check`, `./blood/lint.sh`, `blood test`, and builds `blood/bin/mktg`, `blood/bin/mktg-studio` (symlink to `mktg`), and `blood/bin/studio`.

- **PATH check (Linux and local installs):** Keep `$HOME/.local/bin` first on `PATH` and verify both `command -v mktg` and `mktg --version --json` so an older global npm shim does not shadow a newly built native binary.
- **Direct Linux builds and offline renderer cache:** When invoking `blood` directly on Linux outside `./blood/check.sh`, source `. ./linux-env.sh` inside `blood/` first so desktop headers do not break headerless compilation. Run `./blood/prepare-renderer.sh` once while online to cache static headless Cairo/Pango; subsequent builds then work offline with `STUDIO_OFFLINE=1 ./blood/check.sh` and link without X11, Wayland, or GPU libraries (`ldd blood/bin/studio`).

```bash
./blood/bin/mktg --version --json
./blood/bin/mktg doctor --json
```

The first line reports `0.19.0`.

```bash
./blood/bin/mktg studio --no-open
curl -s http://127.0.0.1:3001/api/health
```

Starts Studio on `127.0.0.1:3001`, then asks from a second terminal whether it is there. Both `/api/health` and the live pure-Blood Browser Studio at `/` return HTTP `200` with zero Node or separate web build; if you override `MKTG_CLI_ROOT`, point it to a package directory containing `skills-manifest.json`. To use your changed skills in Claude Code, load the folder in place: `claude --plugin-dir /path/to/marketing-cli`.

## Architecture

Three things work together: the **skills** (words, read by the agent), the **command** `mktg` (rules and records, the same answer every time) and **Studio** (the person's window). The agent thinks. The command remembers, checks and sends. They meet in files in the project's folder, so any agent, in any app, on any day finds the same state.

```text
  You ──────────────► Studio (native window or terminal pane)  Your agent app
                      127.0.0.1:3001 (/api/health)             Claude Code, Codex, Cursor ...
                            │     ▲                           │ reads skills/<name>/SKILL.md
              /api, a cookie│     │live events                │
                            ▼     │                           ▼
                      blood/server/  ◄──── token ────  mktg <command> --json
                      Blood HTTP, one port             blood/bin/mktg (native binary)
                            │                                 │
                            └──────────────┬──────────────────┘
                                           ▼
                       blood/core/: one set of rules for both
                                           │
              ┌────────────────────────────┼────────────────────────────┐
              ▼                            ▼                            ▼
      the project's folder            ~/.mktg                      outside, after a yes
      brand/ marketing/               accounts, outbox,            platforms, Firecrawl,
      .seo/ .aeo/ teardowns/          monthly limits,              treg, ElevenLabs ...
      marketing.db                    Studio's token
```

### Why it is built like this

- **Files before a database.** The plan, the brand and the leads are files, so they work in every app, in Git and with Studio closed. The database holds what many hands change at once: posts, their history, who is the CMO.
- **One owner for each rule.** Studio's HTTP server (`blood/server/`) and native window (`blood/app/`) share `blood/core/` and have no duplicate rule logic. What the agent may do in Studio and what the person may do is one shared action list.
- **The next step is computed.** `mktg start`, `mktg grow` and `mktg cmo brief` work out the next step from the files, without a model. A weak model gets the same guidance as a strong one.
- **A failure is an answer.** Commands return a structured result with an exit code, and say in `suggestions` or `next` what to run next.

### What happens when a command runs

1. `blood/mktg/` parses the command and global flags. Without a terminal, or with `OUTPUT_FORMAT=json`, the answer is JSON on one line.
2. [`blood/core/files/env.blood`](blood/core/files/env.blood) adds what the project's `.env.local` [may set](#what-a-projects-envlocal-may-not-do). The shell always wins.
3. A flag the command does not declare is refused with exit code `2` and the closest name.
4. The command runs against `blood/core/`, returns a structured `Done` result, applies `--fields` when requested, and sets the exit code.

### What happens when Studio opens

1. `mktg studio` (or invoking the binary via its `mktg-studio` symlink) starts the native Studio server and opens the native window or full-pixel terminal pane.
2. It checks whether the port is free and binds on `127.0.0.1`. When the port is taken, the command says so and ends with `3` before anything touches a post. For an agent it takes the next free port and starts Studio behind the command. Either way the port is written down in `~/.mktg/.runtime/`, so that `mktg` finds the Studio of each project.
3. It makes or reads the token in `~/.mktg/.runtime/studio-token` (readable by you only), opens the SQLite database through `blood/ground/`, and runs its own background loops: sending posts whose time has come, watching the files an agent writes, and marking runs that an agent left behind.
4. A request passes four checks: is the `Host` one of Studio's own names, does it carry the token or the page's cookie, does a change come from Studio's own page, and are there too many. Then the route checks the body.
5. When a file or a post changes, one stream of live events (`/api/events`) tells every open screen.

### What happens when something goes out

1. A command or a post in Studio first looks at everything that would leave: the words, the files, the account, the price.
2. `blood/core/send/yes.blood` finds a yes that covers exactly this, or answers `NEEDS_YES` with what to show and what to run. Every command that sends, changes an account or spends goes through it.
3. The yes is written to `marketing/yes.json` before the first request.
4. `blood/core/send/` hands it to one way out: `direct` (this computer), `mktg-native` (a local queue), `postiz`, `typefully`, `resend` or `file`.
5. `direct` puts it in the outbox, `~/.mktg/send/outbox/`, with its own copy of every picture. The post is marked `sending` before the request leaves.
6. Each item ends as `sent`, `yours`, `queued-local`, `draft-external`, `written-file`, `failed` or `skipped`. Only `sent` counts as published. `yours` is a hand-off the person still posts. One failed item makes the exit code `4`.

### How a paid question is asked

`blood/core/` checks free sources first. The caller says what it wants to know, never which service. It checks whether the same answer is already saved, holds the highest possible price against the month's limit in `~/.mktg/spending.json`, asks through `core.calls.Ask`, and writes down what it really cost. Without a limit nothing is spent.

### Folders

```text
marketing-cli/
├── blood/
│   ├── workspace.blood     Blood 0.0.26 workspace manifest
│   ├── check.sh, lint.sh   build, test and lint entrypoints
│   ├── ground/             OS, SQLite, HTTPS (libcurl), locks, time, desktop and FFI layer
│   ├── core/               business rules, brand files, copy checks, outbox, accounts, yes-gate
│   ├── mktg/               CLI entrypoint, command handlers, embedded packs
│   ├── server/             Marketing Studio HTTP API, SSE events, background workers
│   └── app/                native macOS and Linux headless/Rex pixel Studio window
├── rex/                    Rex 1.1 full-pixel custom block integration (com.moiz.mktg.studio) and 1.0.1 fallback
├── skills/                 one folder for each of the 43 skills
├── skills-manifest.json    each skill's category, what it reads and writes, and when to use it
├── catalogs-manifest.json  Postiz and OpenSEO, with the version they were checked at
├── tools/clis/             the 12 standalone MIT commands behind `mktg tool`
├── hooks/                  the session hook of the Claude Code plugin: runs `mktg status`
├── .claude-plugin/ ...     one manifest for each agent app
├── scripts/                CI guards, plugin install verifier, Linux bootstrap and smoke tests
└── docs/                   exit codes, packaging, the skill contract, guides and pictures
```

### Studio's database

`marketing.db` lies in the project's folder. `blood/core/` runs schema migrations in order when Studio opens, each in a transaction, and writes the number into `schema_version`.

| Tables | What they hold |
|---|---|
| `posts`, `post_versions`, `post_events` | A post with its day and its question to you; its words, account and delivery for each place; its history |
| `post_rules`, `post_results`, `learnings` | Whether a place asks first; measured numbers; what they taught |
| `cmo_terms`, `agent_presence`, `agent_requests` | Who is the CMO and who was, never two at once; which agents are there; what you and the CMO wrote to each other |
| `activity`, `skill_runs`, `publish_log` | What agents did, ran and sent |
| `signals`, `briefs`, `opportunities`, `metric_baselines` | What agents noticed, wrote down and suggested through the API |
| `messages`, `postiz_cache`, `rate_limits` | Kept for schema compatibility; not used by the Blood server |

### Rules that tests keep

- A file outside the project is never read or written through a path, a link or a race between the two (`core.inside.find` / `core.inside.open` and `ground.inside.open`).
- A page is fetched only from public addresses. A redirect is checked again (`blood/core/send/calls.blood` and `blood/ground/web.blood`).
- Every manifest, skill and adapter declared for distribution exists on disk (`scripts/verify-bundle.mjs`).
- `plugin.json` in the root has no `$schema`, and no JSON file has a key twice, because some apps refuse both.

The exit codes are in [`docs/EXIT_CODES.md`](docs/EXIT_CODES.md). Blood package architecture and invariants are in [`blood/AGENTS.md`](blood/AGENTS.md), and native release packaging is in [`docs/PACKAGING.md`](docs/PACKAGING.md).

### Built with

| Part | Version |
|---|---|
| Blood (CLI, Studio server and native window) | `0.0.26` |
| System SQLite, libcurl, zlib, ICU and OS crypto | system libraries via `blood/ground/` |
| Native macOS UI (AppKit / Metal) & Linux headless renderer (Cairo / Pango / litehtml) | `blood/app/` |
| Node.js (optional, for `mktg tool` scripts and npm wrapper) | `>=20.9.0` |
| Bun (optional, for repository verification scripts) | `>=1.1.0` |

The native binary needs no Node.js or Bun runtime.

## Settings

Nothing has to be set. A setting is an environment variable, in your shell or, for keys, in `.env.local` in your project. [`.env.example`](.env.example) is a list to copy from. Keys can also be typed in Studio.

### Keys

| Variable | For | Where you get it |
|---|---|---|
| `FIRECRAWL_API_KEY` | Firecrawl's own command line, instead of `firecrawl login` | <https://www.firecrawl.dev/app/api-keys> |
| `TREG_TOKEN` | Search numbers, companies, AI answers, inside your monthly limit | <https://treg.to> |
| `DATAFORSEO_API_KEY` | The same search numbers from your own account there, as `login:password` | <https://dataforseo.com> |
| `ELEVENLABS_API_KEY` | `mktg voice`, transcripts with ElevenLabs | <https://elevenlabs.io/app/developers/api-keys> |
| `GEMINI_API_KEY` | Pictures, in the skills `image-gen` and `creative` | <https://aistudio.google.com/apikey> |
| `RESEND_API_KEY` | Sending emails | <https://resend.com/api-keys> |
| `TYPEFULLY_API_KEY` | Posting through Typefully | <https://typefully.com/settings/integrations> |
| `TYPEFULLY_SOCIAL_SET_ID` | Which set of accounts there, when you have more than one | Typefully |
| `POSTIZ_API_KEY` | Posting through Postiz | Postiz, in its settings |
| `OPENSEO_API_KEY` | The skill `openseo` | <https://app.openseo.so> |
| `GITHUB_TOKEN`, `GH_TOKEN` | More requests to GitHub for `mktg catalog sync` | GitHub |

The small commands of `mktg tool` read the keys in [their table](#tools-it-can-use).

### How it behaves

| Variable | What it does | Without it |
|---|---|---|
| `MKTG_STANDING_YES` | A yes for a script: `"Ana: typefully, 3 a day"` | Every go asks |
| `MKTG_LOOK_BEHIND` | `none`: do not look at your site and profiles by itself after a set-up | It looks once, free |
| `MKTG_BROWSER` | The path of the browser that draws the first post's picture. `none`: draw without one | The first Chrome, Edge, Brave or Chromium it finds |
| `MKTG_BROWSER_ONLY` | `1`: on a Mac, draw only with that browser | The Mac's own web engine helps out |
| `MKTG_HOSTS` | Which agent apps `--host auto` means, with commas between them | The ones it finds |
| `CLAUDE_CONFIG_DIR`, `CODEX_HOME` | Where Claude Code and Codex keep their files | `~/.claude`, `~/.codex` |
| `MKTG_CMO_BIN` | The Claude program for `mktg cmo "<prompt>"` | `claude` |
| `MKTG_SIGN_IN_PORT` | The port a sign-in in the browser comes back to | `18423` |
| `OUTPUT_FORMAT` | `json`: answer in JSON in a terminal too | Words in a terminal, JSON elsewhere |
| `NO_COLOR` | Any value: no colours | Colours in a terminal |

### Studio

| Variable | What it does | Without it |
|---|---|---|
| `STUDIO_PORT` | Its port | `3001`. For an agent, the first free one from there |
| `DASHBOARD_HOST` | One more address to listen on. `0.0.0.0` opens Studio to your whole network | Only this computer |
| `MKTG_STUDIO_OPEN` | `false`: do not open the browser, and do not open Studio by itself in a set-up | Opens it |
| `MKTG_STUDIO_BROWSER`, `BROWSER` | Which browser: an app's name on a Mac, or a path | Your usual one |
| `MKTG_PROJECT_ROOT` | The project's folder | The folder you are in |
| `MKTG_STUDIO_DB` | Another path for the Studio database | `marketing.db` |
| `MKTG_STUDIO_INTENT`, `MKTG_STUDIO_SESSION` | What it was opened for, read by an agent at `/api/project/current` | Nothing |
| `MKTG_STUDIO_TOKEN`, `MKTG_STUDIO_TOKEN_PATH`, `MKTG_STUDIO_TOKEN_DIR` | The token itself (32 letters or more), its file, or its folder | `~/.mktg/.runtime/studio-token` |
| `MKTG_STUDIO_DEBUG` | `1`: say where the token is, never what it is | Silent |

### Other servers, tests and building

| Variable | What it does |
|---|---|
| `POSTIZ_API_BASE`, `TYPEFULLY_API_BASE`, `OPENSEO_MCP_URL`, `DATAFORSEO_API_BASE` | Another server for that service, for example your own Postiz |
| `OPENSEO_MCP_CONFIGURED` | `1`: your agent app is already connected to OpenSEO |
| `MKTG_STUDIO_BIN`, `MKTG_STUDIO_DISABLE_LOCAL` | Another starter for Studio; `1`: do not use the one in the package |
| `MKTG_CLI_ROOT`, `MKTG_CLI_PATH` | Which marketing-cli folder Studio and repository checks work with |
| `MKTG_STUDIO_AUTH` | `disabled` opens every address of Studio to every program. For tests only |
| `MKTG_STUDIO_UNDO_SECONDS` | How long an approved post can be taken back. For tests. Ten without it |
| `MKTG_START_TEST_SITE` | A made-up address and the local one that stands in for it. For tests |
| `MKTG_POSTINSTALL_FORCE`, `MKTG_POSTINSTALL_QUIET` | Always or never print the message after an install |
| `MKTG_PREPACK_QUIET`, `MKTG_RELEASE_SKIP_TESTS` | Quiet packing; no tests inside `mktg release`. For tests |
| `NPM_CONFIG_TOKEN` | A token for npm. With one, `mktg release` does not ask npm whether you are signed in |

### What a project's `.env.local` may not do

The file belongs to the project, and you may have cloned that project from somebody. So [`blood/core/files/env.blood`](blood/core/files/env.blood) takes keys from it and refuses everything that decides how programs run or where your own keys go:

- what starts programs or changes them: `PATH`, `HOME`, `NODE_OPTIONS`, `BUN_OPTIONS`, every name ending in `_BIN` or starting with `LD_`, `DYLD_`, `NPM_CONFIG_`, `GIT_` or `BUN_CONFIG_`
- proxies and certificates, such as `HTTPS_PROXY`
- everything about Studio's token, address, folders and browser, and any yes
- where a sign-in or a post goes: `MKTG_<PLATFORM>_SERVER`, `MKTG_<PLATFORM>_API`, `MKTG_SIGN_IN_PORT`
- another server for a service whose key is in your shell. Your key would go to an address the project chose

## Commands

Your agent runs these. Every command takes `--json` and says what it can do with `--help`.

| Flag | What it does |
|---|---|
| `--json`, `--pretty` | JSON on one line, or with line breaks |
| `--format <json\|toon>` | `toon` is a shorter form for agents |
| `--dry-run` | Say what would happen and change nothing |
| `--fields <a,b.c>` | Only these parts of the answer |
| `--cwd <path>` | Work in another folder |
| `--input <json>` | The input as JSON. `-` reads it from another program |
| `--help`, `--version` | Help, for each command and subcommand too, and the version |

<!-- commands:start -->
| Command | Subcommands | What it does |
|---|---|---|
| `mktg start` | `brand`, `answer`, `change`, `week` | Set up the marketing for any business or app, up to the first post that is out |
| `mktg init` | - | Detect project, scaffold brand/, and name the command that adds the skills to each agent app, or run it with --plugins |
| `mktg doctor` | - | Health checks for brand files, skills in each agent app, and CLI dependencies |
| `mktg status` | - | Where this project stands, in one snapshot: brand files, skills, services, and what to do next |
| `mktg setup` | - | Wire marketing-cli into agent apps (plugins and the Claude session hook). To set up the marketing itself, run `mktg start` |
| `mktg setup-rex` | - | Install the unified full-pixel Marketing Studio Rex 1.1 custom block (`com.moiz.mktg.studio`) and Rex 1.0.1 fallback without modifying `init.lua` |
| `mktg list` | - | Show available skills with install status |
| `mktg update` | - | Show how each agent app gets the skills and the command that updates it (--host), run those commands (--plugins), check npm for a newer mktg (--check), or upgrade it (--upgrade) |
| `mktg cleanup` | - | Remove skill copies and agent files that older marketing-cli versions left in agent app folders |
| `mktg schema` | - | Every command with its flags, subcommands and the shape of its answer, read from the program itself |
| `mktg skill` | `info`, `validate`, `graph`, `check`, `register`, `evaluate`, `unregister`, `add`, `history`, `log` | Inspect, check, add and track skills |
| `mktg brand` | `export`, `import`, `update`, `freshness`, `diff`, `append-learning`, `claims`, `evidence`, `kit`, `delete`, `reset`, `refs`, `research` | Brand memory management: export, import, refs, research, and freshness |
| `mktg run` | - | Load a skill for an agent |
| `mktg route` | - | Ask in plain words how to do something |
| `mktg transcribe` | - | Transcribe audio or video from a file or an address (YouTube, TikTok, podcasts) with whisper.cpp, on this computer |
| `mktg voice` | `say`, `list`, `use` | Turn text into speech in the brand's one voice, with captions, on the person's own ElevenLabs account |
| `mktg context` | - | Compile brand files into a single token-budgeted JSON artifact for agent consumption |
| `mktg grow` | `goal`, `numbers`, `focus`, `move`, `plan`, `propose`, `answer`, `message`, `agree`, `made`, `approve`, `live`, `progress`, `measure`, `avoid`, `drop` | Run marketing from goal to result |
| `mktg plan` | `next`, `complete` | Task queue for this project: the next step toward the goal first, then brand files, unfinished work and distribution |
| `mktg publish` | - | Send posts and emails, after the person's yes: from this computer, through Postiz, Typefully or Resend, or into files |
| `mktg accounts` | `list`, `check`, `ways`, `connect`, `wait`, `answer`, `add`, `remove` | How posts get to each place, and the accounts this computer posts with by itself |
| `mktg outbox` | `list`, `run`, `open`, `browser`, `retry`, `mark-sent`, `cancel`, `take-down`, `results`, `timer` | Posts this computer sends by itself, and posts it opens for the person to send: what waits, what went out, and what needs a person |
| `mktg compete` | `scan`, `watch`, `list`, `diff` | Watch competitors' pages, see what changed since the last look, and which skill to use on it |
| `mktg catalog` | `list`, `info`, `sync`, `status`, `add` | List and check the outside open source projects marketing-cli works with, such as Postiz and OpenSEO, and add one |
| `mktg browser` | `install`, `update`, `check-update`, `doctor`, `read` | Install, verify, and update the pinned `blood-browser` (`v0.1.12`) companion binary and read public web pages locally |
| `mktg seo` | `health`, `overview`, `fixes`, `set`, `found`, `ideas`, `places`, `links`, `others`, `save`, `status`, `link-project`, `sync-keywords`, `open`, `metrics`, `indexnow`, `opportunities`, `cannibal`, `alerts`, `local`, `report`, `research-log` | Be found in search: native Open-SEO crawls, rendered CWV (`--render`), opportunities, cannibalization, 7-band Local Geo-Grid, IndexNow, and reports |
| `mktg aeo` | `questions`, `try`, `agree`, `track`, `ask`, `paste`, `save`, `read`, `look`, `sources`, `fixes`, `brief`, `compare`, `report`, `answers`, `fanout` | Find out whether ChatGPT, Claude, Gemini, Perplexity, Copilot, and Google's AI answers recommend you, who they pick instead and why, hand over the fix, and make a report a founder can read |
| `mktg leads` | `list`, `show`, `who`, `agree`, `find`, `bring`, `keep`, `add`, `column`, `remove-column`, `fill`, `stop`, `answer`, `contact`, `write`, `sender`, `sent`, `mark`, `no`, `forget`, `delete`, `export` | Find companies that fit, fill in what matters, and have a message ready for the few to write to today |
| `mktg notebook` | `look`, `write`, `answer`, `done` | The CMO's Notebook: how the marketing is going, the gaps that wait for a yes, and what each sentence rests on |
| `mktg studio` | `do`, `read` | Open Marketing Studio in the browser: the screens and their API, on one port of this computer |
| `mktg show` | - | Show the person a page, a picture or a video you made, inside the open Studio |
| `mktg media` | `probe`, `check`, `encode`, `loudnorm`, `sample`, `readability`, `repurpose` | Inspect, validate, encode, loudness-normalize, sample, and repurpose video assets with ffprobe/ffmpeg |
| `mktg rights` | `add`, `list`, `check` | Keep the clearance of each picture, film and sound by its hash, and refuse a post whose file is not cleared for that place |
| `mktg email` | `list`, `get`, `new`, `save`, `versions`, `preview`, `snapshot`, `qa` | Manage versioned HTML email templates under brand/email-templates/ and run static/visual/copy QA |
| `mktg verify` | - | Run the test suites of marketing-cli and its Studio and add up the results |
| `mktg ship-check` | - | Go or no-go for releasing marketing-cli itself (its own repository and Studio, not your project) |
| `mktg cmo` | `brief`, `take`, `listen`, `who`, `leave`, `doubt`, `sure` | What matters today and where every part of the marketing stands (brief), the CMO role in the open Studio (take, who, leave), the talk with the person there (listen), doubt tracking (doubt, sure), or one prompt for the /cmo skill in an agent without a window (--runner claude \| codex \| agy \| auto) |
| `mktg scorecard` | `tag`, `record`, `import` | Which post formats work: tag a post, record what it brought, and read median and mean by format. Unknown stays unknown. A format is judged only after three counted posts |
| `mktg inventory` | `import`, `link`, `show` | Past posts and media with metrics, ranked for reuse. Unknown stays unknown |
| `mktg release` | - | Prepare a release: check that the tree is clean, run the tests, raise the version, write the CHANGELOG, commit and tag |
| `mktg index` | `build`, `query`, `status` | List and search the files this project keeps about its marketing (.mktg/index.json) |
| `mktg ad` | `init`, `concept`, `render`, `check`, `pack` | Make ad concepts that really differ, with the brand's own pictures locked by hash, a job file for each picture, and a check of the sizes |
| `mktg lint` | `campaign`, `copy` | Check marketing copy, briefs, emails, ads and social calendars by fixed rules, without a model |
| `mktg community` | `list`, `check` | Seeded Reddit and Hacker News launch rules, and a local check of one draft. Nothing is posted |
| `mktg tool` | - | Run a small command for another marketing service, such as Google Search Console, Plausible, Dub or Resend |
| `mktg teardown` | `like-yours`, `plan`, `run`, `save`, `build`, `propose` | Find brands like yours, take their marketing apart, see it on one canvas, and get what a plan needs |
<!-- commands:end -->

`mktg schema <command> --json` has every flag and the shape of every answer. While Studio is open, `mktg studio do --list` has everything an agent can do there.

An agent that talks to Studio's API itself sends the token:

```bash
curl -s -H "Authorization: Bearer $(cat ~/.mktg/.runtime/studio-token)" http://127.0.0.1:3001/api/brand/files
```

`/api/health`, `/api/schema`, `/api/help` and `/api/auth/bootstrap` answer without it.

## Tests

The Blood test suites use real files in temporary directories and inject layers for external services. `./blood/check.sh` isolates `HOME` in a fresh temporary directory first, so tests never touch your real home folder.

```bash
export PATH="$HOME/.blood/bin:$PATH"
./blood/check.sh quick             # blood check, ./blood/lint.sh, and full blood test suite
./blood/check.sh                   # also builds blood/bin/mktg, mktg-studio, and studio
cd blood && blood test core        # one package (file or test name also works)
node scripts/smoke-linux.mjs       # end-to-end native CLI and Studio smoke test in an isolated HOME
node scripts/smoke-linux.mjs --cli # same smoke test launching Studio via `mktg studio`
python3 scripts/smoke-rex-block.py # scratch Rex 1.1 E2E test for com.moiz.mktg.studio
python3 scripts/smoke-video-rex.py # offline video engine and Review Stage Rex smoke test
```

When running smoke tests inside a Linux container, pass `--init` (or another PID 1 child reaper) so background child processes and browser openers are reaped cleanly.

Brand file and store unit tests live beside their modules in `blood/` (for example [`blood/core/files/brand_tests.blood`](blood/core/files/brand_tests.blood) and [`blood/core/send/connect_tests.blood`](blood/core/send/connect_tests.blood)).

[Every pull request](.github/workflows/pr-checks.yml) runs the repository hygiene guards, C sanitizer checks, and real plugin install tests:

```bash
node scripts/check-versions.mjs          # skills and their manifest agree, links lead somewhere
node scripts/check-em-dash.mjs           # no em dashes in the skills
node scripts/check-json-duplicates.mjs   # every JSON file is sound
node scripts/check-hidden-content.mjs    # no hidden text in what agents read
node scripts/derive-counts.cjs --check   # names, counts and versions agree everywhere
node scripts/verify-bundle.mjs --source-only  # manifests, skills and adapters are intact
bun scripts/check-brand-io.ts            # skill reads/writes match skills-manifest.json
sh -n install.sh                         # universal installer parses cleanly
sh -n blood/check.sh                     # build/check script parses cleanly
sh -n scripts/install-linux.sh           # Linux bootstrap script parses cleanly
sh scripts/check-linux-portable.sh blood/bin/mktg  # Linux binary has no libjpeg/ICU soname deps
sh scripts/smoke-debian13.sh blood/bin/mktg        # mktg --version inside debian:13
node --check rex/mktg-radar rex/mktg-radar-open  # Rex launcher scripts parse cleanly
clang -Iblood/app -Wall -Wextra -Werror -fsanitize=address,undefined scripts/test-rex-shm.c -lz -o /tmp/test-rex-shm && /tmp/test-rex-shm
```

A second CI job validates the plugin directory rules and installs, updates and uninstalls the plugin with Claude Code's and Codex's own installers (`bun scripts/verify-installs.ts --host claude --plugin-only` and `--host codex --plugin-only`).

## Release

marketing-cli is an npm package and a plugin that installs from `main` on GitHub. There is no server to deploy.

```bash
mktg release patch --dry-run --json
```

Shows the new version, the changelog and the commands. Changes nothing.

```bash
mktg release patch --skip-publish
```

Checks that the tree is clean, runs the checks, raises the version in `package.json` and in every host manifest (`blood/core/files/release.blood`), turns `## Unreleased` in the changelog into the version, commits and tags. It never pushes.

Before you tag, do what no script does for you:

- The version also stands on this page and in `.github/ISSUE_TEMPLATE/bug-report.yml`. Find it with `git grep -nF "<old version>"`.
- Run `node scripts/published-files.mjs` and commit the result. It adds the version npm has now to the hashes that `mktg cleanup` compares with. A test fails until it is there.

```bash
git push origin main --follow-tags
```

The tag starts [`.github/workflows/release.yml`](.github/workflows/release.yml). It verifies that the tag matches `package.json`, runs all repository hygiene and manifest guards, builds and tests native Blood binaries across the 3-target matrix (`darwin-arm64`, `linux-x64`, `linux-arm64`, installing Linux `apt` dependencies on Linux runners and failing fast if the `blood` toolchain is unavailable so an empty GitHub Release is never published), packages per-target `.tar.gz` archives with a combined `SHA256SUMS.txt` (`fail_on_unmatched_files: true`), and creates the GitHub release.

Multi-arch npm staging (`@moizibnyousaf/marketing-cli-{darwin-arm64,linux-x64,linux-arm64}` plus `marketing-cli` via `bin/mktg.sh`) runs only when all three platform packages are built and wired in `package.json#optionalDependencies` (see [`docs/PACKAGING.md`](docs/PACKAGING.md)). `package.json#prepublishOnly` runs `node scripts/verify-bundle.mjs` (not `./blood/check.sh`) so publishing from a single workstation cannot accidentally ship a single-architecture binary under the global `marketing-cli` package.

```bash
npm stage approve <stage-id>
```

Once staged on npm, the package becomes installable only after this approval (or approving under Staged Packages on npmjs.com). Do it promptly so the plugin on `main` and the published `mktg` version stay aligned.

**Going back.** A staged version can be refused on npmjs.com before it is approved. `npm view marketing-cli version` says what is live, `npm pack --dry-run` what would be in the package. When `mktg release` stops after its commit, it exits with `4` and `recovery` names the steps.

## When something goes wrong

**The skills are missing, or every skill shows twice.** `mktg doctor` says which app has no plugin or an old one, and whether old copies are left. `mktg update` prints the commands in the right order. Restart the app afterwards.

**`Marketing Studio did not open` (exit `3`).** It says why, and the line below names a command that gets past it. When this project's Studio is open already, that is `mktg studio --close`. When another program has the port, it is `STUDIO_PORT=` with a free one. `lsof -i:3001` says which program that is.

**`mktg studio` cannot find Studio (exit `3`).** The native binary for this OS/architecture is missing or mismatched. Install a verified release archive ([`docs/PACKAGING.md`](docs/PACKAGING.md)), run `./blood/check.sh` (or `scripts/install-linux.sh` on Linux), or reinstall with `npm i -g marketing-cli@latest`.

**`mktg outbox timer on` exits `4` (`TIMER_FAILED`) on Linux.** The built-in timer uses macOS `launchd`. On Linux, schedule `mktg outbox run --timer --json` every minute with `cron` or a `systemd --user` timer.

**Studio listeners fall back to 1-second polling (`~/.mktg/.runtime` permissions).** If `~/.mktg/.runtime` has permissions looser than `0700` (such as `0755`), Studio refuses the Unix notification socket. Fix with `chmod 700 ~/.mktg/.runtime` and restart Studio.

**`NEEDS_YES` (exit `2`).** Something would go out or cost money and there is no yes for exactly that. The answer has what to show and what to run afterwards. [How a yes works](#your-yes).

**`UNKNOWN_FLAG`, `UNKNOWN_FIELD` or `UNSUPPORTED_FLAG` (exit `2`).** The command does not know that flag or part, or the chosen way out does not. `mktg <command> --help` has the right ones.

**`mktg publish` exits with `4`.** One item or more failed, also in a dry run. `adapters[].results[]` says which and why. When the record of what Postiz already has cannot be read, publishing stops, because sending again could post everything twice.

**Typefully has more than one set of accounts.** Say which: `export TYPEFULLY_SOCIAL_SET_ID=<id>`.

**`401 UNAUTHORIZED` from Studio's API.** The request has no token. [How an agent sends it](#commands).

**`mktg transcribe` does not write over a file (exit `2`).** Look with `--dry-run`, then pass `--confirm`.

**`NPM_SCRIPTS_DISABLED` or `NPM_AUTH_MISSING` from `mktg release --confirm` (exit `3`).** Nothing was changed. For the first, `npm config delete ignore-scripts`, because publishing without scripts would skip the build. For the second, `npm login`.

## Contributing and licence

[`CONTRIBUTING.md`](CONTRIBUTING.md) says how to work on it, [`SECURITY.md`](SECURITY.md) how to report a hole, [`docs/skill-contract.md`](docs/skill-contract.md) what a skill needs. For a fault, open an [issue](https://github.com/MoizIbnYousaf/marketing-cli/issues/new/choose) with the answer of `mktg doctor --json`.

[MIT](LICENSE), Copyright (c) 2026 Moiz Ibn Yousaf. What comes from others, with every licence text, is in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Thanks to [Corey Haines' Marketing Skills](https://github.com/coreyhaines31/marketingskills), [Compound Engineering](https://github.com/everyinc/compound-engineering-plugin), [OpenSEO](https://github.com/every-app/open-seo), [Postiz](https://github.com/gitroomhq/postiz-app), [trx](https://github.com/crafter-station/trx), [ConversionKit](https://github.com/ConversionKit/conversion-tracking), [Higgsfield](https://github.com/higgsfield-ai/skills), [Typefully](https://github.com/typefully/agent-skills), [ElevenLabs](https://github.com/elevenlabs/skills) and [5dive](https://github.com/lodar/caveman-marketing).
