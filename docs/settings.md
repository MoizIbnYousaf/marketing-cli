# Settings

Nothing has to be set. A setting is an environment variable, in your shell or, for keys, in `.env.local` in your project. [`.env.example`](../.env.example) is a list to copy from. Keys can also be typed in Studio.

## Keys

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

The small commands of `mktg tool` read the keys in [their table](../README.md#tools-it-can-use).

## How it behaves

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

## Studio

| Variable | What it does | Without it |
|---|---|---|
| `STUDIO_PORT` | Its port | `3001`. For an agent, the first free one from there |
| `DASHBOARD_HOST` | One more address to listen on. `0.0.0.0` opens Studio to your whole network | Only this computer |
| `MKTG_STUDIO_OPEN` | `false`: open no window and no browser tab, and do not open Studio by itself in a set-up | Opens it |
| `MKTG_STUDIO_BROWSER`, `BROWSER` | Which browser: an app's name on a Mac, or a path. By path, or with an app Studio does not know as a browser, the page opens [not connected](../SECURITY.md#a-connected-browser) | Your usual one |
| `MKTG_PROJECT_ROOT` | The project's folder | The folder you are in |
| `MKTG_STUDIO_DB` | Another path for the Studio database | `marketing.db` |
| `MKTG_STUDIO_INTENT`, `MKTG_STUDIO_SESSION` | What it was opened for, read by an agent at `/api/project/current` | Nothing |
| `MKTG_STUDIO_TOKEN`, `MKTG_STUDIO_TOKEN_PATH`, `MKTG_STUDIO_TOKEN_DIR` | The token itself (32 letters or more), its file, or its folder | `~/.mktg/.runtime/studio-token` |
| `MKTG_STUDIO_DEBUG` | `1`: say where the token is, never what it is | Silent |

## Other servers, tests and building

| Variable | What it does |
|---|---|
| `POSTIZ_API_BASE`, `TYPEFULLY_API_BASE`, `OPENSEO_MCP_URL`, `DATAFORSEO_API_BASE` | Another server for that service, for example your own Postiz |
| `FIRECRAWL_API_URL` | Your own Firecrawl server. Firecrawl's own command line reads it. Only from your shell |
| `OPENSEO_MCP_CONFIGURED` | `1`: your agent app is already connected to OpenSEO |
| `MKTG_STUDIO_BIN`, `MKTG_STUDIO_DISABLE_LOCAL` | Another starter for Studio; `1`: do not use the one in the package |
| `MKTG_CLI_ROOT`, `MKTG_CLI_PATH` | Which marketing-cli folder Studio and repository checks work with |
| `MKTG_STUDIO_AUTH` | `disabled` opens every address of Studio to every program. For tests only |
| `MKTG_STUDIO_UNDO_SECONDS` | How long an approved post can be taken back. For tests. Ten without it |
| `MKTG_START_TEST_SITE` | A made-up address and the local one that stands in for it. For tests |
| `MKTG_POSTINSTALL_FORCE`, `MKTG_POSTINSTALL_QUIET` | Always or never print the message after an install |
| `MKTG_PREPACK_QUIET`, `MKTG_RELEASE_SKIP_TESTS` | Quiet packing; no tests inside `mktg release`. For tests |
| `NPM_CONFIG_TOKEN` | A token for npm. With one, `mktg release` does not ask npm whether you are signed in |

## What a project's `.env.local` may not do

The file belongs to the project, and you may have cloned that project from somebody. So [`blood/core/files/env.blood`](../blood/core/files/env.blood) takes keys from it and refuses everything that decides how programs run or where your own keys go:

- what starts programs or changes them: `PATH`, `HOME`, `NODE_OPTIONS`, `BUN_OPTIONS`, every name ending in `_BIN`, `_PATH`, `_DIR`, `_HOME` or `_ROOT`, or starting with `LD_`, `DYLD_`, `NPM_CONFIG_`, `GIT_` or `BUN_CONFIG_`
- proxies and certificates, such as `HTTPS_PROXY`
- everything about Studio's token, address, folders and browser, and any yes
- where a sign-in comes back to: `MKTG_SIGN_IN_PORT`
- every address that a key could go to. That is every name with the word `URL`, `URI`, `ENDPOINT`, `HOST`, `BASE`, `ORIGIN`, `SERVER`, `DOMAIN`, `GATEWAY` or `PROXY` in it, or `_API` at its end, such as `FIRECRAWL_API_URL` or `MKTG_BLUESKY_SERVER`. Your key would go to a server the project chose

Two kinds of address still work there: `GSC_SITE_URL`, which is the site itself, and `POSTIZ_API_BASE`, `TYPEFULLY_API_BASE`, `OPENSEO_MCP_URL` and `DATAFORSEO_API_BASE`, when the key for that service stands in the same file and none is in your shell.

For a server of your own, set its address in your shell. mktg always takes it from there.
