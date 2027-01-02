# Privacy

marketing-cli is a command-line tool (`mktg`), a set of skills for AI agents, and a local app called Studio. All three run on your computer. There is no marketing-cli account and no marketing-cli server, so nothing you do is sent to the project or its author.

marketing-cli has no analytics, tracking or crash reports, and neither has Studio. The website, marketing-cli.com, counts its visits and the presses on a few buttons, without cookies and without knowing who you are. The page that Bluesky sends you back to is not counted.

Last checked against the code: 1 January 2027.

## What stays on your computer

- `brand/`, `marketing/` and `.mktg/` in your project: your brand memory, plans, drafts, results, and answers that were already asked for.
- `marketing/leads/`: the companies `mktg leads` found, with names and work addresses of people there when you asked for them. `mktg leads forget` takes somebody out again and keeps only a fingerprint, so that no list brings them back.
- `teardowns/` in your project: what `mktg teardown` found out about other brands.
- `.seo/` in your project: what `mktg seo` found, with your settings for it.
- `.aeo/` in your project: the questions you agreed to, what AI engines answered and what was read in it.
- `~/.mktg/`: check reports, speech models you downloaded, your monthly limits with what was spent, Studio's access token, and which port each open Studio uses, with its log.
- `~/.mktg/send/`: the accounts you connected with `mktg accounts`, with their keys in plain text in a file that only you can read, and your outbox with its pictures and videos. `mktg accounts remove` deletes a key.
- `~/.mktg/talk/`: the pictures you add when you write to your CMO in Studio, up to 500 MB for a project, as files that only you can read. Your agent opens them, so they go where everything goes that it reads. `mktg` sends them nowhere.
- `.env.local` in your project: the API keys you save, in plain text. Keep it out of Git.
- `marketing.db` in your project: Studio's database, with your posts and what you and your CMO wrote to each other in Studio.

Studio's pages and API answer only on your own computer, unless you change the address they listen on.

## Your AI agent

The skills are instructions that your agent follows. What the agent reads, your brand files included, goes to the company behind your agent and falls under that company's privacy policy.

When a session starts, the plugin runs `mktg status` on your computer, if `mktg` is installed, and gives the agent a short summary of your brand files. That command does not use the network.

The plugin also tells your agent about two outside servers. Your agent may connect to them when a session starts, before you ask for anything. Such a connection shows them your IP address and which app you use. They get your content only when the agent uses them:

| Server | Used for | What it gets |
|---|---|---|
| Firecrawl, `mcp.firecrawl.dev` | Searching the web and reading pages | Search words and page addresses, and one sentence about what you want to find out |
| OpenSEO, `app.openseo.so` | Search volume, rankings and backlinks | Keywords, domains and your OpenSEO sign-in |

Version 0.10.1 and older used Exa, `mcp.exa.ai`, where newer versions use Firecrawl. You can switch off either server in your agent's settings.

## The command-line tool

`mktg` uses the network only for these commands. Studio and your agent run them too:

| Command | Contacts | Sends |
|---|---|---|
| `mktg update --check`, `--upgrade` | npm | A request for the newest version |
| `mktg start <url>` | The site you name, and the servers its style sheets, fonts and pictures come from | Normal page requests: at most 16 to read it, and at most 9 pages of your own site to see what a stranger finds there |
| `mktg notebook look` | Your own site, your public profiles on Bluesky, Mastodon and YouTube, up to three brands like yours, and the name server your computer uses, for how your site sends mail | Normal page requests, up to 12 pages of your site |
| `mktg notebook write` | The pages a sentence names as its proof | A normal page request for each, once a day |
| `mktg teardown` | The brand's own site, public records about it such as the Internet Archive, the pages where companies list open jobs and its name records, and Firecrawl. `--level pasted` contacts nobody | The brand's name and site, search words, and one question for AI engines |
| `mktg leads` | Firecrawl, which reads the companies' sites, and treg when you set a monthly limit for it | What you look for, and the names and sites of the companies |
| `mktg init --from <url>`, `mktg compete`, `mktg browser read` | The site you name | A normal page request |
| `mktg brand truth check` | Your own pages that `brand/product-truth.json` names. `--offline` contacts nobody | A normal page request |
| `mktg catalog sync` | GitHub | The public project name, and `GITHUB_TOKEN` or `GH_TOKEN` if set |
| `mktg catalog status --probe` | The service in the catalog | An empty request, to see if it answers |
| `mktg transcribe <url>` | The site you name, through `yt-dlp` | A download request |
| `mktg voice` | ElevenLabs | Your key, the text to speak, and the voice and settings you chose |
| `mktg transcribe --with elevenlabs` | ElevenLabs | Your key, and the recording without its file name, or its web address |
| `mktg transcribe --summarize` | Whatever AI service your `summarize` tool uses | The transcript |
| `mktg seo health`, and Search in Studio | Your own site | A normal page request, one a second |
| `mktg seo found`, `ideas`, `metrics`, `places`, `links`, `others` | treg, or DataForSEO with your own key. `mktg seo overview` asks treg only for its prices | The searches, your site and the sites you put beside it |
| `mktg seo opportunities`, `cannibal`, `alerts`, and Search in Studio | Google Search Console, and for `opportunities` also Google Analytics, Plausible, PostHog or Umami, each only when you set its key | Your key for it, and the site and days you want numbers for |
| `mktg seo local run` | DataForSEO with your own key. The price is asked first | A search word, and the points on the map around your business |
| `mktg seo indexnow` | `check` asks your own site. `submit` tells Bing, and if it does not take it Yandex or Yep, after your yes. They share it with each other | The addresses of the pages that changed, and the key file on your site |
| `mktg aeo ask --confirm` | treg, then Firecrawl, which ask ChatGPT, Gemini, Google, Copilot and Perplexity. The price is asked first | The words of your questions and the country. Some of them name you |
| `mktg aeo look` | Your own site, and the pages the answers cite | A normal page request, one a second for each site. Your site is also asked in the name of each AI crawler |
| `mktg accounts connect`, `wait`, `answer`, `add`, `check` | The platform you connect | Your sign-in or key for it, to ask who you are, or with `check` if it still works |
| `mktg publish --adapter direct`, `mktg outbox` | The platform a post is for | The post, its files and your sign-in for that platform |
| `mktg publish` with another adapter | Typefully, Resend or Postiz | The posts or emails, their media and recipients, and that service's key |
| `mktg inventory import --from api` | X, after your yes | Your sign-in, to read your own posts and their numbers |
| `mktg browser install`, `update`, `check-update` | GitHub | A download request for the `blood-browser` program |
| `mktg tool <name>` | The service you name, listed below | Your request and that service's key |

`mktg notebook look` also runs once by itself, after you agreed to the card of the set-up. `MKTG_LOOK_BEHIND=none` in your shell stops that.

`mktg teardown`, `mktg leads` and `mktg aeo` reach Firecrawl through Firecrawl's own command line, with your sign-in there if you have one. `mktg` holds no key for it.

With `mktg accounts` and `mktg outbox`, a post goes straight to the platform, with no service in between: LinkedIn, X, Threads, Instagram, YouTube (Google), Bluesky, Mastodon (your own server), Discord, Slack or Telegram. While the timer is on or Studio is open, `mktg` also renews your sign-in there from time to time.

A post that you send yourself opens in your own browser, on the platform's page. For X, Threads and Bluesky the words are part of the link, and for Reddit the title is, so the platform receives them when the page opens, before you press Post. For the others the words are copied on your computer, and nothing is sent until you do it.

Signing in to Bluesky goes through your browser. `mktg` finds your account with `public.api.bsky.app` and `plc.directory`, and Bluesky sends the browser back through a page on `www.marketing-cli.com`, which hands the answer to `mktg` on your computer. That page cannot see your password, and the part of the address that holds the answer stays in your browser.

Installing or updating the plugin or the npm package downloads it from GitHub or npm. Both see your IP address, as with any download.

## Studio

Studio does what `mktg` does, so the table above covers it too. Its screens, its typeface and everything else it needs are in the package, and your browser asks no other site for anything while it shows them.

On its own, Studio fetches one thing more: the pictures on a teardown's canvas. It asks the site each picture stands on when you open the canvas.

If you run `mktg-cloud`, a server of your own that sends your posts while your computer sleeps, Studio gives it the posts you sync and asks it for news. It goes only to the address you gave it, and only when `MKTG_CLOUD_HMAC_SECRET` is set. Without such a server this does nothing.

## Services a skill can use

A skill can call these when you have set the key or signed in. Each key goes only to its own service, or to a server of your own whose address you set in your shell. The files of a project cannot send a key anywhere else. Without a key, nothing is sent there.

| Service | Set by | What it gets |
|---|---|---|
| Firecrawl | `FIRECRAWL_API_KEY`, or a sign-in with its own tool | What you search for, the pages it reads, and your questions for AI engines |
| treg | `TREG_TOKEN` | Names and domains of the companies you look up, job titles, search words, your site and the sites you put beside it, and your questions for AI engines. treg passes them to the provider that answers |
| OpenSEO | `OPENSEO_API_KEY`, or a sign-in | Keywords and domains |
| Google Gemini | `GEMINI_API_KEY` | Image prompts and reference images |
| ElevenLabs | `ELEVENLABS_API_KEY`, or the ElevenLabs connection of your agent app | Text to speak, and recordings to write down |
| Higgsfield | A sign-in with its own tool | Prompts, photos and other media |
| Typefully | `TYPEFULLY_API_KEY` | Posts and media |
| Postiz | `POSTIZ_API_KEY` | Posts and media |
| Resend | `RESEND_API_KEY` | Emails and recipient addresses |
| ScrapeCreators | `SCRAPECREATORS_API_KEY` | Names of companies you study |
| GitHub | `GITHUB_TOKEN` or `GH_TOKEN` | Names of projects you study |
| Google Search Console, Analytics and Ads | `GSC_ACCESS_TOKEN`, `GA4_ACCESS_TOKEN`, `GOOGLE_ADS_TOKEN` | Report requests and the changes you ask for |
| Meta Ads | `META_ACCESS_TOKEN` | Report requests and the changes you ask for |
| Moz | `MOZ_API_TOKEN` | Your site and the sites you put beside it |
| DataForSEO | `DATAFORSEO_API_KEY`, or `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` | Keywords and domains |
| PostHog, Umami | `POSTHOG_API_KEY`, `UMAMI_API_KEY` | Report requests for the visits to your site |
| Plausible, Dub, Beehiiv, Kit, Paddle, Tolt | `PLAUSIBLE_API_KEY`, `DUB_API_KEY`, `BEEHIIV_API_KEY`, `KIT_API_KEY`, `PADDLE_API_KEY`, `TOLT_API_KEY` | Report requests and the changes you ask for, which can include your subscribers or customers |

Some skills read public pages without a key: the site they audit, a competitor's site, and public records such as app stores, ad libraries, company filings and web archives. Those sites see the page request and your IP address.

A skill can also start another tool that you installed, or set up a service on a site you own, such as analytics. That tool or service has its own privacy policy.

## Deleting your data

First run `mktg studio --close`, and `mktg outbox timer off --confirm` if you turned the timer on. Then delete `brand/`, `marketing/`, `teardowns/`, `.seo/`, `.aeo/`, `.mktg/`, `marketing.db`, `marketing.db-wal`, `marketing.db-shm` and `.env.local` in your project, and `~/.mktg/` in your home folder. For anything sent to an outside service, ask that service.

## Questions

Open an issue at <https://github.com/MoizIbnYousaf/marketing-cli/issues>. Report a security problem through [a private advisory](https://github.com/MoizIbnYousaf/marketing-cli/security/advisories/new) instead.
