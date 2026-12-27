# Marketing Studio and Marketing OS for Rex

Open full-pixel Studio in a project directory with `mktg studio --rex --project "$PWD"`. The pane uses real Studio screens, input, and approval rules. Without Kitty graphics it automatically falls back to the built-in text reader. Note that `rex capture` reads only VT text and omits Kitty Graphics pixel planes, so an empty VT capture on a full-pixel Studio pane does not mean Studio failed to render (check `mktg cmo who --json` or `GET /api/health` instead).

On Rex 1.1+ (API rev 64-69), `mktg rex-plugin` runs as a single compiled Blood external block plugin (`com.moiz.mktg`) serving five native custom blocks directly from in-process SQLite and `core` project reads with zero CLI subprocess forks. On Rex 1.0.1 or when no compiled binary is present, `rex/mktg.lua` falls back cleanly with zero config errors (`mktg_radar.lua` remains intact as the Lua fallback).

## Compiled Blood Native Blocks (`mktg rex-plugin`)

| Block Flavor | Purpose | `rex block call` RPCs |
| --- | --- | --- |
| `com.moiz.mktg.radar` | CMO Command and Approval Radar with pending queue, live CMO state, clickable SGR mouse rows, and `j`/`k`/Enter/`r`/`f`/`z`/`t`/`q` keys. | `status`, `refresh`, `focus`, `open_preview`, `filter` |
| `com.moiz.mktg.calendar` | Live publishing schedule pinned beside CMO panes, reading `marketing.db` directly with day grouping and `[VID]`/`[IMG]` badges. | `status`, `goto_date`, `filter`, `focus_post`, `refresh` |
| `com.moiz.mktg.metrics` | Live Command Center, Results, SEO, AEO, and Leads KPI scoreboard with Unicode sparklines and aligned tables. | `status`, `tab`, `range`, `refresh` |
| `com.moiz.mktg.review` | Focused interactive Review and Media Queue with `drop: ["file"]` (same-host Finder / `com.superlogical.fs.browser` creative drops) and `open` MIME handler for video, image, and HTML files. | `status`, `select_post`, `jump_to`, `highlight`, `drop`, `open`, `refresh`, `filter` |
| `com.moiz.mktg.door` | Detached headless workspace composer (`op`: `workspace`, `review_split`, `brand_files`, `cmo_attach`). | `status`, `compose` |

### State Survival and Safety

- Non-sensitive navigation state (`project`, `tab`, `selected_post`, `date`, `filter`, `platform`, `theme`, `cursor`, `expanded`, `range`) is dual-written to both Rex's `block.snapshot` (`$dir/state.json`) and debounced atomic `hello.state_dir/blocks/<id>.json`. Panes survive `SIGKILL`, `server.plugin_restart`, and full Rex restarts.
- Drafts, tokens, and secrets are never persisted in plugin navigation state.
- Any open confirmation prompt is cleared immediately on stream disconnect or block restore so stale input can never trigger a sensitive action.
- No `block.call` RPC exposes approval, publishing, or spending mutations. Human approvals stay strictly interactive inside Marketing Studio.

## Choose one installation

If this machine already has a Rex config file in `~/.config/rex/*.lua` that registers plugin `com.moiz.mktg` or block type `com.moiz.mktg.radar`, keep that setup. `mktg setup-rex` detects it automatically and suppresses the duplicate `require("mktg")` snippet, and `mktg.lua` yields plugin ownership at load time. **Do not add a second plugin registration or replace existing helpers.**

For a new installation, inspect the plan first.

```sh
mktg setup-rex --dry-run --json --fields blocked,changed,links,checked,module,snippet
```

- A blocked plan lists every occupied path. Keep the local files or choose separate `MKTG_REX_CONFIG_DIR` and `MKTG_INSTALL_DIR` directories. A dangling symlink counts as occupied.
- A clean plan verifies all destinations before adding anything. Run `mktg setup-rex` to install. The alias `mktg setup --rex` uses the same checks.
- The installer leaves `init.lua` untouched, including a symlink to managed dotfiles. If setup returns a nonempty snippet, put exactly that line in the config you manage (`require("mktg")`).
- Run `rex config check --json` and inspect `diagnostics`. It must be empty.

## Compatibility

| Verified Rex server | Registered actions and blocks |
| --- | --- |
| 1.0.1, API 31 | Palette actions work with `shell = "none", login = false` full-pixel Studio splits and `mktg-radar` bridge fallback. `if rex.plugin` guard keeps config clean with zero errors. |
| 1.1.0-preview.4, API 69 | All palette actions plus compiled Blood external plugin `com.moiz.mktg` (`mktg rex-plugin`) serving all 5 native block flavors. Falls back to `mktg_radar` Lua module if no compiled binary is installed. |

## Palette Actions and Shortcuts

| Action | Behavior |
| --- | --- |
| `mktg_studio_radar` | Open the native Marketing Radar block (`com.moiz.mktg.radar`). |
| `mktg_calendar` | Open the live Publishing Calendar block (`com.moiz.mktg.calendar`). |
| `mktg_metrics` | Open the live Metrics KPI scoreboard block (`com.moiz.mktg.metrics`). |
| `mktg_review` | Open the Review and Media Queue block (`com.moiz.mktg.review`). |
| `mktg_workspace` | Compose a multi-pane Marketing OS layout (`workspace`, `review_split`, `brand_files`, or `cmo_attach`). |
| `mktg_studio_beside` | Open full-pixel Studio beside this pane (`shell = "none", login = false`). |
| `mktg_studio_pane` | Open full-pixel Studio in a new tab (`shell = "none", login = false`). |
| `mktg_cmo_feedback` | Attach `mktg cmo listen --follow --as <agent> --rex <target>` safely. |

## Direct RPC Examples (Rex 1.1+)

```sh
rex block types --json
rex block new com.moiz.mktg.radar '{"project":"/path/to/project"}'
rex block call -s "$SESSION" -b "$RADAR" status
rex block call -s "$SESSION" -b "$RADAR" refresh
rex block call -s "$SESSION" -b "$RADAR" focus '{"target":"review"}'
rex block call -s "$SESSION" -b "$CAL" goto_date '{"date":"2026-12-28"}'
rex block call -s "$SESSION" -b "$METRICS" tab '{"tab":"seo"}'
rex block call -s "$SESSION" -b "$REVIEW" select_post '{"id":1}'
rex api call server.plugin_restart '{"name":"com.moiz.mktg"}'
```
