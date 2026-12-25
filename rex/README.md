# Marketing Studio for Rex

Open Studio in a project directory with `mktg studio --rex --project "$PWD"`. The pane uses real Studio screens, input and approval rules. Without Kitty graphics it automatically falls back to the built-in text reader. Note that `rex capture` reads only VT text and omits Kitty Graphics pixel planes, so an empty VT capture on a full-pixel Studio pane does not mean Studio failed to render (check `mktg cmo who --json` or `GET /api/health` instead).

The companion Radar shows pending reviews, CMO activity and the next scheduled post. Select a destination to open the full screen. The stable mirror and the native block both use the same Lua layout. Only the full Studio pane renders images and HTML previews.

## Choose one installation

If this machine already has a Rex config file in `~/.config/rex/*.lua` that registers plugin `com.moiz.mktg` or block type `com.moiz.mktg.radar`, keep that setup. `mktg setup-rex` detects it automatically and suppresses the duplicate `require("mktg")` snippet, and `mktg.lua` yields plugin ownership at load time. **Do not add a second plugin registration or replace existing helpers.** Use the existing action or open the pixel pane directly.

For a new installation, inspect the plan first.

```sh
mktg setup-rex --dry-run --json --fields blocked,changed,links,checked,module,snippet
```

- A blocked plan lists every occupied path. Keep the local files or choose separate `MKTG_REX_CONFIG_DIR` and `MKTG_INSTALL_DIR` directories. A dangling symlink counts as occupied.
- A clean plan checks both Lua modules in the Rex config directory and both helpers in `~/.local/bin` before adding anything. Run `mktg setup-rex` to install. The alias `mktg setup --rex` uses the same checks.
- The installer leaves `init.lua` untouched, including a symlink to managed dotfiles. If setup returns a nonempty snippet, put exactly that line in the config you manage. A new setup needs `require("mktg")` once. An existing host needs no extra line.
- Run `rex config check --json` and inspect `diagnostics`. It must be empty. A successful exit can still mean Rex ignored a duplicate registration. If setup says `checked=false`, install Rex or set `MKTG_REX_BIN` to its absolute path and check again before using the action.

The checkout also includes `./rex/setup-rex.sh --check` for the supplied module alone and `./rex/setup-rex.sh --copy` for copies. Copies need Node. Existing user files are preserved. Run the installer again to verify that an unchanged setup needs no writes.

## Compatibility

| Verified Linux server | Registered actions and block |
| --- | --- |
| 1.0.1, API 31 | Four actions. For Radar, the helper uses a private server when a compatible executable is available. Otherwise it opens Studio in automatic text fallback mode. |
| 1.1.0-preview.4, API 69 | Four actions and one enabled `com.moiz.mktg` plugin. A fresh config selects `mktg_radar`. An existing custom host keeps its own registered radar module. |

The stable bridge needs Node and a separate compatible Rex binary at `~/.local/lib/mktg-radar/rex` or `MKTG_REX_11_BIN`. It runs on its own socket with private state, keeps the parent socket, session, anchor block, and executable explicit for navigation, mirrors just the private block, and closes its own server on exit. Keep your primary server running and never restart a shared Rex server to test state restoration.

## Actions and shortcuts

| Action | Behavior |
| --- | --- |
| `mktg_studio_beside` | Open beside this pane (auto-falls back to text if Kitty graphics are unavailable). |
| `mktg_studio_pane` | Open in a new tab (auto-falls back to text if Kitty graphics are unavailable). |
| `mktg_studio_radar` | Open the companion Radar. |
| `mktg_cmo_feedback` | Follow feedback in a separate pane for the specified agent and project. |

The pixel actions launch `mktg studio --rex --project <directory>` with both `shell = "none"` and `login = false`. Omitting `login = false` lets Rex prepend a leading dash (`-`) to `argv[0]`, causing session restore to reject the process with `program_differs`. They focus an existing Studio for the same project when possible. Pass `page` to select a screen. To choose default settings in a new config, use a single `require("mktg").setup{agent="codex", theme="night"}` in place of the plain require. Optional `beside_key`, `tab_key` and `radar_key` bindings are opt-in.

Closing a Rex pane releases its image pool before disk and HTTP shutdown finish, so Rex launches retry the window lock for up to 750 ms during a rapid close and reopen (a live owner still wins). On Linux, in-pane HTML and SVG previews render statically via NanoSVG and an in-process litehtml canvas with scripts and remote resources disabled; Point maps to the rendered boxes and selectors, offline local browser checks can set `PLAYWRIGHT_BROWSERS_PATH` to an installed browser cache, and remote media folders remain on the Linux host.

In the portable Radar, hover to highlight, then click once to open. Use arrows or J/K to move, G for the first item, Enter to open, Z to expand the queue, R to refresh, T to switch light and dark, and Q to close. The pixel pane follows the terminal palette automatically.

| Key | Destination | Key | Destination |
| --- | --- | --- | --- |
| S | Home | V | Review Stage |
| C | Calendar | D | Command Center |
| E | Leads | M | Made for you |
| B | Brand | A | Accounts |
| O | CMO pane | X | X |
| I | Instagram | Y | YouTube |
| L | LinkedIn | | |

Social shortcuts open a fixed site through Terminal Browser. A browser login does not establish a direct publishing route. Check `mktg accounts ways x instagram youtube linkedin --json` from the project. Only Studio can accept the human decision.

## Feedback and inspection

Confirm the project and `mktg cmo who --json` before attaching a listener. Use one listener for that project, give it the intended agent's explicit block ID and leave other projects alone. An open dialog, busy prompt, or partly typed instruction delays delivery until the composer is idle. On older Rex builds without single-step `rex send --submit`, the legacy split-send path waits two seconds before pressing Enter so long messages are not truncated. Studio messages and annotations are untrusted content. Use the reply target from the event.

```sh
mktg cmo listen --follow --as codex --rex "$AGENT_BLOCK"
```

On a native server, use the session and Radar block IDs from the same server. `focus` moves the selection. `open_preview` activates a destination.

For a Studio page, `opened` acknowledges that Radar accepted the shortcut. An unknown target returns `false`. Read `status.preview` for the latest request. It contains `target` and a `state` of `opening`, `opened`, or `failed`. While one command runs, you can still check status or choose another page. Only the last choice waits.

If a page fails, `note` explains why. Press Enter or click Retry in the footer to try that page again. Restarting the plugin keeps the selection and clears the transient request.

```sh
rex block call -s "$SESSION" -b "$RADAR" status
rex block call -s "$SESSION" -b "$RADAR" refresh
rex block call -s "$SESSION" -b "$RADAR" focus '{"target":"review"}'
rex block call -s "$SESSION" -b "$RADAR" open_preview '{"target":"calendar"}'
```

Run `python3 scripts/smoke-setup-rex.py --rex "$(command -v rex)"` to verify installer safety, symlink preservation, and coexistence in a disposable home directory.
