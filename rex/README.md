# Marketing Studio for Rex

Open full-pixel Retina Marketing Studio directly inside Rex. On Rex 1.1+ (API rev 64-77), `mktg rex-plugin` runs as a lean, zero-proxy compiled Blood supervisor (`com.moiz.mktg`) that launches `studio --rex-block` and hands the authenticated `rex.data.terminal` Unix socket straight to `studio` via `SCM_RIGHTS` (`sendmsg`), so zero pixel bytes ever pass through the supervisor.

On Rex 1.0.1 (API rev 31), `rex/mktg.lua` automatically falls back to `mktg studio --rex --project <dir>` with `shell = "none", login = false` so existing sessions and trusted resume rules continue working cleanly with zero config errors. Note that `rex capture` reads only VT text and omits Kitty Graphics pixel planes, so an empty VT capture on a full-pixel Studio pane does not mean Studio failed to render (check `rex block call -b <id> status`, `mktg cmo who --json`, or `GET /api/health` instead).

## Native Full-Pixel Rex 1.1 Blocks (`mktg rex-plugin`)

| Block Flavor | Purpose | `rex block call` RPCs |
| --- | --- | --- |
| `com.moiz.mktg.studio` | Unified full-pixel Retina Marketing Studio and hardware-accelerated video engine (Metal on macOS, Cairo + AVX2 on Linux) with `drop: ["file"]` creative drops and `open` MIME handlers for MP4, MOV, WebM, PNG, JPEG, WebP, and GIF. | `status`, `navigate`, `jump_to`, `theme`, `sidebar`, `drop`, `open`, `redraw` |
| `com.moiz.mktg.door` | Invisible detached workspace composer (`op`: `workspace`, `review_split`, `brand_files`, `cmo_attach`) combining full-pixel `com.moiz.mktg.studio` with `com.superlogical.fs.browser` and `com.superlogical.terminal.shell`. | `status`, `compose` |

### Zero-Proxy Architecture, State Survival, and Safety

- **Zero-proxy data plane:** When Rex opens a terminal stream (`terminal.open`), `mktg rex-plugin` dials `data_endpoint`, writes the 17-byte `[0x01] + secret` auth header, transfers the connected Unix socket FD directly into the `studio --rex-block` child over `SCM_RIGHTS`, and immediately closes the FD in the parent process.
- **Single-owner project protection:** Only one live `com.moiz.mktg.studio` block may own a canonical project directory per plugin instance. Creating a duplicate returns `conflict` naming the existing block ID so callers can focus or navigate it instead of double-locking.
- **State survival:** Strictly non-sensitive navigation state (`project`, `page`, `post_id`, `theme`, `sidebar`) is dual-written to both Rex's `block.snapshot` (`$dir/state.json`) and debounced atomic `hello.state_dir/blocks/<id>.json`. Drafts, post text, auth tokens, secrets, and confirmation prompts are never persisted.
- **Human-only approval safety:** No `block.call` RPC exposes approval, publishing, sending, or spending mutations. Human approvals stay strictly interactive inside Marketing Studio, and any open confirmation prompt is cleared immediately on stream detach or restore.
- **Clean process reaping:** Closing a block or stopping the plugin saves all states, sends `close`, closes the control socket, and waits/reaps `studio` children so zero orphan processes remain.

## Choose one installation

If this machine already has a Rex config file in `~/.config/rex/*.lua` that registers plugin `com.moiz.mktg` or block type `com.moiz.mktg.studio`, keep that setup. `mktg setup-rex` detects it automatically and suppresses the duplicate `require("mktg")` snippet, and `mktg.lua` yields plugin ownership at load time. **Do not add a second plugin registration or replace existing helpers.**

For a new installation, inspect the plan first.

```sh
mktg setup-rex --dry-run --json --fields blocked,changed,links,checked,module,snippet
```

- A blocked plan lists every occupied path. Keep the local files or choose separate `MKTG_REX_CONFIG_DIR` and `MKTG_INSTALL_DIR` directories. A dangling symlink counts as occupied.
- A clean plan verifies all destinations before adding anything. Run `mktg setup-rex` to install. The alias `mktg setup --rex` uses the same checks.
- The installer leaves `init.lua` untouched, including a symlink to managed dotfiles. If setup returns a nonempty snippet, put exactly that line in the config you manage (`require("mktg")`).
- Run `rex config check --json` and inspect `diagnostics`. It must be empty.

## Remove it

Delete the line `require("mktg")` from your `init.lua` first, because it asks for a file that will be gone. Then delete the four links that `mktg setup-rex` made:

```sh
rm ~/.config/rex/mktg.lua ~/.config/rex/mktg_radar.lua ~/.local/bin/mktg-radar ~/.local/bin/mktg-radar-open
rex config check --json
```

The first two are in `MKTG_REX_CONFIG_DIR`, and the last two in `MKTG_INSTALL_DIR`, if you set them when you ran it. `mktg setup-rex --dry-run --json --fields links` names all four places.

## Compatibility

| Verified Rex server | Registered actions and blocks |
| --- | --- |
| 1.0.1, API 31 | Palette actions launch full-pixel `mktg studio --rex` panes with `shell = "none", login = false` and trusted resume rules. The `if rex.plugin` guard keeps config clean with zero errors. |
| 1.1.0-preview.4, API 69 | All palette actions plus compiled Blood external plugin `com.moiz.mktg` (`mktg rex-plugin`) serving unified full-pixel `com.moiz.mktg.studio` and detached `com.moiz.mktg.door`. |
| 1.1.0-preview.5, API 72 to 77 | The same. The plugin speaks the newest revision that both know, so it also runs on a later Rex that still speaks 77. |

## Command Palette Actions

| Action | Title | Behavior |
| --- | --- | --- |
| `mktg_studio` | `Marketing Studio` | Open (or focus) full-pixel `com.moiz.mktg.studio` for the current project. |
| `mktg_studio_review` | `Marketing Studio: Review` | Open or navigate Studio to Review Stage (`page = "review"`). |
| `mktg_studio_calendar` | `Marketing Studio: Calendar` | Open or navigate Studio to Publishing Calendar (`page = "calendar"`). |
| `mktg_studio_results` | `Marketing Studio: Command Center` | Open or navigate Studio to Command Center (`page = "results"`). |
| `mktg_studio_leads` | `Marketing Studio: Leads` | Open or navigate Studio to Leads (`page = "leads"`). |
| `mktg_studio_made` | `Marketing Studio: Made for you` | Open or navigate Studio to Made for you (`page = "made"`). |
| `mktg_studio_brand` | `Marketing Studio: Brand` | Open or navigate Studio to Brand (`page = "brand"`). |
| `mktg_studio_accounts` | `Marketing Studio: Accounts` | Open or navigate Studio to Accounts (`page = "accounts"`). |
| `mktg_workspace` | `Marketing Studio: Compose Workspace` | Compose full-pixel Studio with Brand Files (`com.superlogical.fs.browser`) or CMO listener splits. |
| `mktg_studio_beside` | `Marketing Studio: Open beside this pane` | Split full-pixel Studio beside the active pane. |
| `mktg_studio_pane` | `Marketing Studio: Open in new tab` | Open full-pixel Studio in a new tab. |
| `mktg_cmo_feedback` | `Attach CMO Feedback Listener` | Attach `mktg cmo listen --follow --as <agent> --rex <target>` safely. |

## Direct RPC Examples (Rex 1.1+)

```sh
rex block types --json
rex block new com.moiz.mktg.studio '{"project":"/path/to/project","page":"review","theme":"night"}'
rex block call -s "$SESSION" -b "$STUDIO" status
rex block call -s "$SESSION" -b "$STUDIO" navigate '{"page":"calendar"}'
rex block call -s "$SESSION" -b "$STUDIO" navigate '{"post":21,"sidebar":false}'
rex block call -s "$SESSION" -b "$STUDIO" jump_to '{"sec":4.5,"play":true}'
rex block call -s "$SESSION" -b "$STUDIO" theme '{"theme":"day"}'
rex block call -s "$SESSION" -b "$STUDIO" sidebar '{"toggle":true}'
rex block call -s "$SESSION" -b "$STUDIO" redraw
rex api call server.plugin_restart '{"name":"com.moiz.mktg"}'
```
