# CONTEXT.md: Agent Cheatsheet

Read this before calling `mktg`. Live schema always wins: `mktg schema --json`.

## Rules of Engagement

1. **Always use `--json`** (auto-enabled when piped). Compact single-line JSON by default; omit `--pretty`.
2. **A project without marketing starts with `mktg start --json`**, as the skill `marketing-setup` says. `mktg doctor --json` says which tools this computer has.
3. **Never hardcode skill or command counts.** Query `mktg list --json` / `mktg schema --json`.
4. **Always `--dry-run` before mutations.** `--confirm` runs what cannot be undone here. What leaves this computer or costs money also needs the person's yes: see [Their Yes](#their-yes).
5. **Pass `--cwd <path>`** whenever operating outside `process.cwd()`.

## Core Syntax & Global Flags

```text
mktg <command> [subcommand] [--json] [--dry-run] [--fields <dot.path>]
```

| Flag | Purpose |
|---|---|
| `--json` / `--pretty` | Compact JSON contract (errors are always JSON) / 2-space indent for humans |
| `--format toon` | ~40% smaller TOON encoding for large successful list reads |
| `--fields` | Dot-notation field filter (e.g. `brandSummary.populated,integrations`) |
| `--input <json>` | Raw JSON payload for mutating commands. `--input -` reads stdin |
| `--dry-run` / `--confirm` (cmd) | Preview without side effects / run what cannot be undone here |
| `--yes-by` / `--said` / `--yes-to` (cmd) | Pass on the person's yes: their name / their own words / the code of what they saw, which `error.yes.command` has |
| `--ndjson` (cmd) | Streaming newline-delimited JSON for list/batch commands |
| `--verbose` / `--full` (cmd) | Expanded item shapes / full schema dump |
| `--cwd <path>` | Override target project root (exits 2 if missing) |

## Exit Codes

| Code | Meaning | Action |
|---|---|---|
| 0 | Success (incl. non-blocking findings like `ship-check` warn) | Branch on data fields |
| 1 | Not found | Check ID via `mktg list` / `mktg schema` |
| 2 | Invalid args (`UNKNOWN_FLAG`, `UNKNOWN_FIELD`, `UNSUPPORTED_FLAG`, `CONFLICT`, `IDEMPOTENCY_CONFLICT`, `VERSION_CONFLICT`, `EPHEMERAL_URL_REJECTED`) | Follow `Did you mean` hint or fix conflict |
| 3 | Missing dependency (`MISSING_DEPENDENCY`, `PLAYWRIGHT_UNAVAILABLE`) | Run `mktg doctor --json` for install hint |
| 4 | Execution failed (`publish` partial/failed, `ship-check` block, `TIMEOUT`, `FFMPEG_ERROR`) | Read stdout JSON payload (`adapters[].results[]`, `blockers[]`) |
| 5 | Network error | Retry once or check connectivity |
| 6 | Not implemented | Check `mktg schema <cmd> --json` |

## Start Here: Set Up, Then Grow
```bash
mktg start their-site.com --as <you> --json  # read a site and set up its marketing; `.` reads the folder, a sentence in quotes does too
mktg start --json                            # go on where anybody stopped
```
Every answer has one `next`. Say `next.say` word for word. Then ask `next.question` and run the `command` beside their answer, or do `next.do`, fill in `next.example` and run `next.command`. State lives in `marketing/start.json`. A project is set up when `live` is filled: its first post is out. Then the growth loop takes over.

## Brands Like Yours, Then a Plan
```bash
mktg teardown --json                         # how far each brand is + the next command
mktg teardown like-yours --json              # what to look for, and the price for all of them
mktg teardown run <domain> --max-credits <n> # asks for their yes, see below. --level free uses no account
mktg teardown build <domain> --json          # findings + the canvas, then choose the pictures by eye
mktg grow plan --input - --json < plan.json  # three to five moves; the yes on each is the person's
```
Every answer names the next command. State lives in `teardowns/`, the plan in `marketing/plan.json`. The `marketing-teardown` skill says how to judge.

## The Growth Loop
```bash
mktg grow --json                             # where things stand + the one next step
mktg grow <step> --input '{...}' --json      # save the step's answer, get the step after it
mktg grow <step> --input - --json < in.json  # same, from stdin (text with apostrophes)
```
`next.who` is `owner` when a person has to answer: show them what the step lists and stop. Data lives in `marketing/growth.json`; people read `marketing/GROWTH.md`. Never edit either by hand.

## Common Agent Workflows

### Bootstrap & Discovery
```bash
mktg init --yes --json                       # blank brand/ files + the plugin command for each agent app. The set-up needs neither
mktg update --host all --dry-run --json      # what each agent app needs to have the current skills (--plugins does it)
mktg setup --json                            # wire plugins into agent apps. Marketing set-up is mktg start, not this
mktg start <site> --json                     # set up the marketing for a site, a folder or one sentence
mktg doctor --json --fields passed,checks
mktg status --json --fields health,brandSummary,integrations,nextActions
mktg index status --json                     # compiled .mktg/index.json health
mktg index query "<term>" --json             # look a word up in brand/, the plan, teardowns, .seo/, .aeo/, emails, research
mktg cmo brief --json                        # what matters today (at most three things), then where every part of the marketing stands
mktg scorecard --channel x --since 30d --json # which formats work: median, save rate, completion, and a verdict only after 3 counted posts
mktg inventory --channel x --rank-by bookmarks-per-impression --json # past posts and media, ranked for reuse. Unknown stays unknown
mktg route "<any question>" --json           # how: the skill, the part to read, the command, the Studio action, what this project knows, which outside tool
```

### Run & Close the Loop
```bash
mktg run <skill> --with-context --budget 4000 --json    # loads skill + relevant brand context
mktg run <skill> --strict --json                        # exit 3 if prereqs missing
mktg run <skill> --complete --writes <paths> --result success --json
mktg brand append-learning --input '{"action":"...","result":"...","learning":"...","nextStep":"..."}'
```
Only `completed` events with `--result success` count as finished work in `mktg plan` and publish readiness.

### The CMO's Notebook
```bash
mktg notebook --json                                     # your page: how it is going, the gaps, and in `due` what changed since
mktg notebook look --json                                # what a stranger sees of them: site, profiles, those like them. Free, once a day
mktg notebook write --as <your name> --input - --json    # save what changes; send `rev` as you read it
mktg notebook answer <part> --as <your name> --input - --json   # {"choice": "yes | later | not-for-us | take-back", "said": "<their words>"}
mktg notebook done <part> --input - --json               # {"what": "<what is there now>"}, for a gap they said yes to
```
Every sentence names its proof: a page with its exact words, a number by its id, what you looked for, or what they said. All faults come back at once and nothing is saved until they are gone. After a yes, `next` is the work: begin it, and ask nothing first.

### Find Companies & Write to Them
```bash
mktg leads --json                                        # who to write to today (at most five), and what comes next
mktg leads find "20 roasters in Ontario that sell online" --dry-run --json   # the search it makes of a sentence, and its price
mktg leads find "20 roasters in Ontario that sell online" --json             # asks for their yes first, then shows them; `mktg leads keep` puts them in the table
mktg leads column "Do they ship to the US?" --json       # one more question about every company
mktg leads fill --dry-run --json                         # the price; without --dry-run and after their yes it reads their sites and asks treg
mktg leads list --find "<words>" --json                  # the table, the best first; `mktg leads show <id>` has every source
```
Every answer has its source. `mark` says when it is a guess, when sources disagree, or when nobody knows. `agree`, `sender` and `sent` need the person's name: ask them, never sign for them. Nothing is sent by itself. `forget`, `delete` and `remove-column` need `--confirm`.

### Brand Memory, References & Evidence Rigor
```bash
mktg brand freshness --json
mktg brand truth check --json                           # live site and copy against brand/product-truth.md
mktg brand kit --json                                   # typed colors/typography/visual tokens
mktg brand claims --json                                # Claims Blacklist hard gate
mktg brand evidence --strict --include-refs --json      # epistemic tags, em dashes, attributions
mktg brand refs scan --json                             # read-only discovery (add --write to save)
mktg brand refs add <slug> --category brand-design --source <path> --dry-run --json
mktg brand refs verify --strict --json
mktg brand research init <slug> --question "..." --depth full --json
mktg brand research check <slug> --strict --json
mktg brand research blind-review-packet <slug> --json   # strips conclusion for unbiased review
mktg lint campaign marketing/calendar.json --json        # local report with profile and date checks
mktg lint copy <file...> --json                         # structural anti-slop, Claims Blacklist, and brand/claims.md
mktg lint media <file...> --json                        # banned on-screen text in pictures and films, with timestamps
mktg community list --for window-manager --json         # seeded Reddit and HN places, ranked, with source URLs
mktg community check draft.md --to r/MacOS --at 2027-01-02T12:00:00Z --json  # local pre-post check; nothing is posted
```

### Campaign Email Studio (no sending)
```bash
mktg email list --json
mktg email new <slug> --file draft.html --subject "..." --idempotency-key k1 --json
mktg email save <slug> --file v2.html --expected-sha <sha> --json
mktg email versions <slug> --diff 1..2 --json
mktg email snapshot <slug> --viewports desktop-640,mobile-390 --images-off --json
mktg email qa <slug> --reader-state state.json --json
```
Email dispatch stays strictly in `mktg publish --adapter resend`, which asks for the person's yes.

### Video Craft & Delivery
```bash
mktg media probe <file> --json
mktg media encode <in> <out> --preset x --fps 60 --loudnorm --dry-run --json
mktg media loudnorm <in> <out> --target-lufs -14 --true-peak -1.0 --dry-run --json
mktg media sample <file> --count 12 --cuts --mobile-width 390 --json
mktg media readability <file> --mobile-width 390 --json
mktg media check <file> --platform both --check-audio --json
mktg media encode clip.mov demo.mp4 --audio-file effects.wav --dry-run --json
mktg media check demo.mp4 --require-audio --json
mktg media repurpose clip.mp4 --platforms ig,tiktok,shorts,linkedin,x --dry-run --json
mktg media check marketing/video/clip/ig/video.mp4 --platform ig --json
```

### Asset rights and clearance
```bash
mktg rights list --json
mktg rights add marketing/video/launch/final.mp4 --input '{"audio":"sfx-only","people":"none","clearedPlatforms":["instagram","tiktok","youtube-shorts"],"clearedBy":"<who cleared it>"}' --dry-run --json
mktg rights check marketing/video/launch/final.mp4 --platform youtube --caption "Launch film" --json
```
The register is `marketing/assets/rights.json`, keyed by the hash of the file, or by the address of one on the web. Without it publishing warns and goes on. Once it exists, `mktg publish`, the outbox and a scheduled send refuse what is missing from it, on hold, not cleared for that place, or whose credit is not in the caption. YouTube long-form and YouTube Shorts are different places: `metadata.settings.youtube.short: true` says that it is a Short. See `docs/rights.md`.

### The Brand's Voice (ElevenLabs, the person's own characters)
```bash
mktg voice --json                                                     # connected? characters left? which voice?
mktg voice list --find "british calm" --json                          # voices with a sample; the person chooses
mktg voice use <voice id> --json                                      # save it once in brand/spoken-voice.json
mktg voice say script.txt --out audio/vo.mp3 --captions --dry-run --json
```
Every new recording needs the person's yes, however short: it uses their characters. The same text in the same voice again costs nothing and asks nothing. An existing file needs `--confirm`.

### Visual Ad Packs
```bash
mktg ad init <campaign> --direction "..." --brand-assets logo.svg --confirm-direction --json
mktg ad concept add <campaign> --id c1 --angle-type proof --premise "..." --headline "..." --json
mktg ad render <campaign> --backend html --dry-run --json
mktg ad check <campaign> --strict --json
mktg ad pack <campaign> --json
```

### Publishing & Status Truth

Use the [calendar and media guide](docs/campaign-review.md) for existing posts. Confirm the provider draft ID, exact profile and current state before a write. A planned Typefully draft stays inert even when it has a date. Scheduled edits affect delivery.

```bash
mktg publish --list-adapters --json
mktg publish --adapter postiz --diagnose --json
mktg publish --adapter <name> --dry-run --input '<manifest>' --json
mktg publish --adapter <name> --confirm --input '<manifest>' --json   # answers NEEDS_YES before anything leaves
mktg publish --adapter postiz --cancel <remoteId> --confirm --json   # take back a scheduled post, with their yes
mktg accounts --json                                                 # what is connected, and what each place takes
mktg accounts limits [place] --json                                  # sourced upload, schedule, caption and rate limits
mktg accounts ready <place> --kind short --when now --json           # yes | no | unknown, for any place. posts nothing
mktg accounts health --json                                          # noted verification, limits hit, missing sign-in
mktg accounts note <place> --input - --dry-run --json                # write down what the platform showed
mktg accounts connect <place> --json                                 # get one place ready, when a post first needs it
mktg outbox --json                                                   # what waits, what went out, needsYou[]
mktg outbox open <id> --json                                         # one they send themselves: its page opens, with the words in it or copied
mktg outbox cancel <id> --confirm --json                             # keep a waiting post from going out
mktg schedule list --json                                            # one ledger across every platform
mktg schedule add --platform youtube --account <name> --caption <file> --planned-at <time-with-zone> --dry-run --json
mktg schedule recheck --json                                         # lint and rights on everything not yet published
```
A ledger row is `scheduled` only with an external id, and `published` only with a permalink. `sent` is out without a link. A row that may be out already is `held`, not `failed`. A planned YouTube upload that was blocked stays `planned` or `held`. After brand rules change, run `mktg schedule recheck --json` before anything still waiting goes out. See [docs/schedule.md](docs/schedule.md).
Status enum (definitions in `skills/cmo/rules/publish-index.md`): `queued-local` (native queue, NOT sent) | `yours` (direct hand-off, the person posts it) | `draft-external` (external draft, NOT scheduled) | `sent` (confirmed sent/scheduled) | `written-file` | `failed` (check provider if Unconfirmed) | `skipped`. `published` counts `sent` only. Any `failed` item exits `4`.

### Their Yes
Nothing goes public, is sent to people, changes an account or costs money without a yes that covers exactly that. `publish`, `outbox`, `tool`, `teardown run`, `voice say`, `transcribe --with elevenlabs` and `release` then exit 2 with `NEEDS_YES` and do nothing. Show the person all of `error.yes.leaves`, ask `error.yes.say`, and run `error.yes.command` with their name and their own words. Never make up a yes. It is good for one go: when anything changed, the answer says what, and you ask again. Run a refused command again and it is refused again: only the new `error.yes.command` takes their new yes. `marketing/yes.json` keeps what was agreed.

`mktg seo`, `mktg aeo` and `mktg leads` spend only inside the monthly limit that the person sets in Studio.

### SEO, Catalogs, Compete & Studio
```bash
mktg catalog list --json
mktg seo overview --json                    # is it getting better, what comes next, everything measured, what a source costs. Free
mktg seo set --site example.com --follow "coffee beans" --beside other.com --json
mktg seo set --no-search-console --json     # they have no Search Console: its numbers are not asked for again for 90 days
mktg seo health --json                      # each fault of the site with its pages, why and the fix. Free, no key
mktg seo fixes --json                       # what to do about search, the first one first, each as a move for mktg grow propose. Free
mktg seo found --file <zip> --json          # the Search Console export, free. Without --file: an estimate, which costs
mktg seo ideas "coffee beans" --dry-run --json   # the price first. Also: places, links, others
mktg seo save places --source openseo --input '{"rows":[...]}' --json   # numbers from another tool
mktg seo save setup --source openseo --input - --dry-run --json  # check a dated setup snapshot on stdin, with no provider call
mktg seo status --json                      # OpenSEO, when the person has an account there
mktg seo link-project --input '{"projectId":"proj_123","domain":"example.com"}' --json
mktg seo sync-keywords --dry-run --json
mktg aeo --json                             # does AI recommend you, who instead, and the one next step. Free
mktg aeo ask --dry-run --json               # what asking the engines costs. --confirm asks
mktg aeo look example.com --json            # can the readers of AI open a site. Free, needs no questions
mktg aeo ask --own claude --top --dry-run --json  # begin without a paid source: Claude Code on this computer. Says who pays
mktg aeo paste --engine chatgpt --json      # one file of questions to ask in the app by hand; then mktg aeo save --from <file>
mktg aeo sources --json                     # which sites the answers rest on
mktg aeo brief --json                       # the first fix nobody has planned, as a file for whoever does it. Also: brief 2
mktg aeo report --json                      # one page about AI answers for the person, in made/. --dry-run writes nothing
mktg compete list --json                    # offline; use `compete scan` to fetch
mktg studio --json --intent cmo --session <id>   # opens Studio, returns both browser URL (`urls.dashboard` / `entryWays.browser`) and terminal/Rex & CLI entry ways. --close closes it
mktg cmo take --as <you> --json              # become the CMO in the open Studio; answers with the same brief (also: who, leave)
mktg cmo listen --as <you> --json            # wait for what the person writes in Studio; --to <id> --reply "..." answers first. Loop on `next`
mktg show <file> --as <you> --json           # check a page you made and open it in front of the person, in Studio. Pictures and videos too. Do this in place of `open file.html`
mktg studio do --list --json                 # everything you can do there, and who may do it
mktg studio do <name> --as <you> --json '{...}'   # do it; --input - reads stdin, --dry-run only checks
mktg tool --list --json                     # list 12 standalone MIT CLIs in tools/clis/ (run: mktg tool <name> [args])
```

**Browser vs terminal Studio:** `mktg studio --json` returns both entry ways (`entryWays.browser` at `http://localhost:<port>` served live in pure Blood with zero Node/Vite, and `entryWays.terminal` / `entryWays.rexBlock` / `entryWays.cli`). No skill requires a browser. Pick terminal/native Studio (`mktg studio`, `mktg studio --rex`, or Rex block `com.moiz.mktg.studio`) and `mktg studio do` for approvals, publishing, spending, deletes, account sign-ins, and secret env keys. In a browser the person can do those too once they connected it, except keys and passwords; any other browser gets `403 TERMINAL_ONLY`. Never press **Connect this browser** or a yes in a page for them: ask them. Pick the live browser URL when the person prefers viewing, reviewing, or commenting in a browser alongside terminal Studio; edits sync both ways within 1 second.

### Research Backend Matrix
| Job | Preferred | Fallback |
|---|---|---|
| Site faults, rankings, volumes, links, Search Console | `mktg seo overview` (says what is measured and what a source costs) | Mark numbers `unknown` |
| What ChatGPT, Gemini, Perplexity, Claude and Google's AI answers say | `mktg aeo ask --dry-run` (treg, then Firecrawl, with the price first) | Claude Code on this computer, which says who pays: `mktg aeo ask --own claude`. Or answers they paste: `mktg aeo paste`, then `mktg aeo save --from`. Or OpenSEO |
| Open-web discovery / communities | Firecrawl MCP (no key needed, daily limit) | The host's own web search, then local context marked `~` estimated |
| Posting to social | `direct`, with the accounts in `mktg accounts --json` | Postiz (`POSTIZ_API_KEY`) / Typefully, then the `file` adapter |

## Brand Files (Contract in `brand/SCHEMA.md`)

All in project-root `brand/`: `voice-profile.md` (30d), `positioning.md` (30d), `audience.md` (30d), `competitors.md` (30d), `landscape.md` (14d), `keyword-plan.md` (90d), `creative-kit.md` (180d), `stack.md` (180d), `assets.md` (append-only), `learnings.md` (append-only). Non-templated companions: `cmo-preferences.md` (90d), `product-truth.md` (pricing, plans, platforms, shipped features, and the source URLs that state them), `claims.md` (banned phrases, retired claims, required wording).
