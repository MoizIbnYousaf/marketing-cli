# Commands

Every command takes `--json` and says what it can do with `--help`. `mktg schema --json` has the same list from the program itself, and `mktg schema <command> --json` every flag and the shape of every answer.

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
| `mktg brand` | `export`, `import`, `update`, `freshness`, `diff`, `append-learning`, `claims`, `evidence`, `kit`, `delete`, `reset`, `refs`, `research`, `truth` | Brand memory management: export, import, refs, research, freshness, and product truth |
| `mktg run` | - | Load a skill for an agent |
| `mktg route` | - | Ask in plain words how to do something |
| `mktg transcribe` | - | Transcribe audio or video from a file or an address (YouTube, TikTok, podcasts) with whisper.cpp, on this computer |
| `mktg voice` | `say`, `list`, `use` | Turn text into speech in the brand's one voice, with captions, on the person's own ElevenLabs account |
| `mktg context` | - | Compile brand files into a single token-budgeted JSON artifact for agent consumption |
| `mktg grow` | `goal`, `numbers`, `focus`, `move`, `plan`, `propose`, `answer`, `message`, `agree`, `made`, `approve`, `live`, `progress`, `measure`, `avoid`, `drop` | Run marketing from goal to result |
| `mktg plan` | `next`, `complete` | Task queue for this project: the next step toward the goal first, then brand files, unfinished work and distribution |
| `mktg publish` | - | Send posts and emails, after the person's yes: from this computer, through Postiz, Typefully or Resend, or into files |
| `mktg accounts` | `list`, `check`, `limits`, `ready`, `health`, `note`, `ways`, `connect`, `wait`, `answer`, `add`, `remove` | How posts get to each place, the accounts this computer posts with by itself, and whether a place can take a post or a schedule now |
| `mktg outbox` | `list`, `run`, `open`, `browser`, `retry`, `mark-sent`, `cancel`, `take-down`, `results`, `timer` | Posts this computer sends by itself, and posts it opens for the person to send: what waits, what went out, and what needs a person |
| `mktg schedule` | `list`, `add`, `update`, `verify`, `recheck` | One ledger of posts across every platform: planned, scheduled, sent, published, failed or held. `recheck` runs copy lint and rights checks again on everything not yet out |
| `mktg compete` | `scan`, `watch`, `list`, `diff` | Watch competitors' pages, see what changed since the last look, and which skill to use on it |
| `mktg catalog` | `list`, `info`, `sync`, `status`, `add` | List and check the outside open source projects marketing-cli works with, such as Postiz and OpenSEO, and add one |
| `mktg browser` | `install`, `update`, `check-update`, `doctor`, `read` | Install, verify, and update the pinned `blood-browser` companion binary and read public web pages locally |
| `mktg seo` | `health`, `overview`, `fixes`, `set`, `found`, `ideas`, `places`, `links`, `others`, `save`, `status`, `link-project`, `sync-keywords`, `open`, `metrics`, `indexnow`, `opportunities`, `cannibal`, `alerts`, `local`, `report`, `research-log` | Be found in search: native Open-SEO crawls, rendered CWV (`--render`), opportunities, cannibalization, 7-band Local Geo-Grid, IndexNow, and reports |
| `mktg aeo` | `questions`, `try`, `agree`, `track`, `ask`, `paste`, `save`, `read`, `look`, `sources`, `fixes`, `brief`, `compare`, `report`, `answers`, `fanout` | Find out whether ChatGPT, Claude, Gemini, Perplexity, Copilot, and Google's AI answers recommend you, who they pick instead and why, hand over the fix, and make a report a founder can read |
| `mktg leads` | `list`, `show`, `who`, `agree`, `find`, `bring`, `keep`, `add`, `column`, `remove-column`, `fill`, `stop`, `answer`, `contact`, `write`, `sender`, `sent`, `mark`, `no`, `forget`, `delete`, `export` | Find companies that fit, fill in what matters, and have a message ready for the few to write to today |
| `mktg notebook` | `look`, `write`, `answer`, `done` | The CMO's Notebook: how the marketing is going, the gaps that wait for a yes, and what each sentence rests on |
| `mktg studio` | `do`, `read` | Open Marketing Studio: a native window on macOS, a full-pixel view in the terminal in Rex or on Linux, or only its local HTTP API behind the command with `--json`. `do` acts in the open Studio, and `read` says what a page shows |
| `mktg show` | - | Show the person a page, a picture or a video you made, inside the open Studio |
| `mktg media` | `probe`, `check`, `encode`, `loudnorm`, `sample`, `readability`, `repurpose` | Inspect, validate, encode, loudness-normalize, sample, and repurpose video assets with ffprobe/ffmpeg |
| `mktg rights` | `add`, `list`, `check` | Keep the clearance of each picture, film and sound by its hash, and refuse a post whose file is not cleared for that place |
| `mktg email` | `list`, `get`, `new`, `save`, `versions`, `preview`, `snapshot`, `qa` | Manage versioned HTML email templates under brand/email-templates/ and run static/visual/copy QA |
| `mktg verify` | - | Run the test suites of marketing-cli and its Studio and add up the results |
| `mktg ship-check` | - | Go or no-go for releasing marketing-cli itself (its own repository and Studio, not your project) |
| `mktg cmo` | `brief`, `take`, `listen`, `who`, `leave`, `doubt`, `sure` | What matters today and where every part of the marketing stands (brief), the CMO role in the open Studio (take, who, leave), the talk with the person there (listen), doubt tracking (doubt, sure), or one prompt for the /cmo skill in an agent without a window (--runner claude \| codex \| agy \| auto) |
| `mktg scorecard` | `tag`, `record`, `import` | Which post formats work: tag a post, record what it brought, and read median and mean by format. Unknown stays unknown. A format is judged only after three counted posts |
| `mktg inventory` | `import`, `link`, `show` | Past posts and media with metrics, ranked for reuse. Unknown stays unknown |
| `mktg release` | - | Prepare a release of the marketing-cli repository itself: check that the tree is clean, run the tests, raise the version, write the CHANGELOG, commit and tag |
| `mktg index` | `build`, `query`, `status` | List and search the files this project keeps about its marketing (.mktg/index.json) |
| `mktg ad` | `init`, `concept`, `render`, `check`, `pack` | Make ad concepts that really differ, with the brand's own pictures locked by hash, a job file for each picture, and a check of the sizes |
| `mktg lint` | `campaign`, `copy`, `media` | Check marketing copy, briefs, emails, ads, social calendars, and on-screen text in pictures and films by fixed rules, without a model |
| `mktg community` | `list`, `check` | Seeded Reddit and Hacker News launch rules, and a local check of one draft. Nothing is posted |
| `mktg tool` | - | Run a small command for another marketing service, such as Google Search Console, Plausible, Dub or Resend |
| `mktg teardown` | `like-yours`, `plan`, `run`, `save`, `build`, `propose` | Find brands like yours, take their marketing apart, see it on one canvas, and get what a plan needs |
<!-- commands:end -->
