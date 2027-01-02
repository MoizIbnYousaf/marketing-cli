# Agent apps

How each agent app gets the skills of marketing-cli, and where it looks for them. The short list is in the [README](../README.md#agent-apps).

`mktg update` prints the lines below for the apps on your computer. `mktg update --plugins` runs them. Restart the app afterwards.

The last column says what was really tried. Installing was. **No run of the whole set-up inside one of these apps is on record yet**, so please [tell us](https://github.com/MoizIbnYousaf/marketing-cli/issues/new/choose) how yours went.

<!-- apps:start -->
| App | Add | Update | Remove | Tried |
|---|---|---|---|---|
| Claude Code | `claude plugin marketplace add MoizIbnYousaf/marketing-cli --sparse .claude-plugin skills hooks assets`<br>`claude plugin install marketing-cli@marketing-cli` | `claude plugin marketplace update marketing-cli`<br>`claude plugin update marketing-cli@marketing-cli` | `claude plugin uninstall marketing-cli@marketing-cli`<br>`claude plugin marketplace remove marketing-cli` | Claude Code itself adds, updates and removes it in every CI run |
| Codex | `codex plugin marketplace add MoizIbnYousaf/marketing-cli --sparse .agents --sparse .codex-plugin --sparse skills --sparse assets`<br>`codex plugin add marketing-cli@marketing-cli` | `codex plugin marketplace upgrade marketing-cli`<br>`codex plugin add marketing-cli@marketing-cli` | `codex plugin remove marketing-cli@marketing-cli`<br>`codex plugin marketplace remove marketing-cli` | Codex itself adds, updates and removes it in every CI run |
| Antigravity | `agy plugin install https://github.com/MoizIbnYousaf/marketing-cli` | `agy plugin install https://github.com/MoizIbnYousaf/marketing-cli` | `agy plugin uninstall marketing-cli` | Antigravity's own program added, updated and removed it in a run by hand. No session was tried, that takes a Google sign-in |
| Grok Build (formerly Cursor) | `git clone --depth 1 https://github.com/MoizIbnYousaf/marketing-cli ~/.cursor/plugins/local/marketing-cli` | `git -C ~/.cursor/plugins/local/marketing-cli fetch --depth 1 origin main`<br>`git -C ~/.cursor/plugins/local/marketing-cli checkout -B main FETCH_HEAD` | `rm -rf ~/.cursor/plugins/local/marketing-cli` | The files lie where the app documents them. Not tried in the app |
| Grok Build (terminal) | `grok plugin install https://github.com/MoizIbnYousaf/marketing-cli --trust` | `grok plugin update marketing-cli` | `grok plugin uninstall marketing-cli --confirm` | Grok 2.0.31 itself added it, turned it off and on, and removed it in a run by hand, and listed the 43 skills. No session was tried |
| OpenCode | `opencode plugin marketing-cli@latest --global` | `rm -rf ~/.cache/opencode/packages/marketing-cli@latest`<br>`opencode plugin marketing-cli@latest --global` | Take `marketing-cli@latest` out of the plugin list in `~/.config/opencode/opencode.jsonc` | OpenCode 1.19 itself added it and listed the skills and commands in a run by hand. No session was tried |
| Pi | `pi install npm:marketing-cli` | `pi update npm:marketing-cli` | `pi remove npm:marketing-cli` | Prepared, not tried in Pi |
| Cline | `mktg update --host cline` | `mktg update --host cline` | `mktg cleanup --host cline --uninstall --confirm` | Copying is tested. Not tried in Cline |
| Windsurf | `mktg update --host windsurf` | `mktg update --host windsurf` | `mktg cleanup --host windsurf --uninstall --confirm` | Copying is tested. Not tried in Windsurf |
| Grok Bot | `mktg update --host grok-bot` | `mktg update --host grok-bot` | `mktg cleanup --host grok-bot --uninstall --confirm` | Copying is tested. Not tried as a Grok Bot session |
<!-- apps:end -->

Cursor is called Grok Build now, and there are two: the app window and the `grok` command in the terminal. Each has its own place for plugins, so add it in the one you use, or in both. The app window's folder is still `~/.cursor`, and `mktg update --host cursor` is still the name `mktg` uses for it. Did you make commits of your own in that folder? Give them a branch before you update: `git -C ~/.cursor/plugins/local/marketing-cli branch mine`.

With the plugin come the skills, one line about your project when a session starts, and the two servers named in [PRIVACY.md](../PRIVACY.md#your-ai-agent). Not every app gets all of it:

- **Antigravity** gets all three. Its own program finds the 43 skills, the hook and both servers. No session was tried.
- **Grok Build (terminal)** gets the skills and both servers. It runs the hook too, but does not pass on what a hook says at the start of a session, so your agent hears nothing about your project until you ask. If you have the plugin in Claude Code, Grok shows those skills as well, and you need not add it again.
- **Grok Build (formerly Cursor)**, the app window, gets the skills only. Add the servers there yourself if you want them.

Did you try marketing-cli in OpenCode before 0.19.1? Then use the two lines under Update, also when OpenCode does not show it yet.

Cline, Windsurf and Grok Bot have no plugin installer for skills, so `mktg update --host <app>` copies the skills there. Do that again after every update of marketing-cli. Never add the plugin and copies to one app, or it shows every skill twice. `mktg doctor` says so when it happens.

## OpenClaw and Hermes

They have no plugin here, and `--host` does not know them. Install `mktg`, and the agent uses the skills through the command:

```bash
mktg route "nobody opens our newsletter"   # names the skill and the part of it to read
mktg run email-sequences                   # gives the skill to the agent
```

Both commands work in any app that has a shell. They were not tried inside OpenClaw or Hermes.

## Where each app looks

Each of these finds a manifest in the repository. The ones that are not in the table above are prepared and not tried.

| App | What it reads |
|---|---|
| Claude Code | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` |
| Codex | `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json` |
| Antigravity | `.antigravity-plugin/plugin.json`, `mcp_config.json`, `hooks.json` |
| Grok Build (formerly Cursor) | `.cursor-plugin/plugin.json` |
| OpenCode | `.opencode/plugins/marketing-cli.js` |
| Pi, oh-my-pi | `package.json#pi`, `.pi/extensions/marketing-cli.ts`, `.omp-plugin/marketplace.json` |
| Copilot CLI, Droid, Qwen, MiniMax | `.claude-plugin/plugin.json` |
| Kimi, Grok Build (terminal), Devin | `.kimi-plugin/plugin.json`, `.grok-plugin/plugin.json`, `.devin-plugin/plugin.json` |
| Grok Bot | `.grok-plugin/plugin.json`, or copies in `~/.grok/skills` from `mktg update --host grok-bot` |
| Gemini CLI | `gemini-extension.json` |
| Any other | `plugin.json` in the root |

For an app without a line here, `npx skills add MoizIbnYousaf/marketing-cli` copies the skill folders. The repository is about 14-15 MB, and the `--sparse` part of the lines for Claude Code and Codex leaves out what they do not need. Install from GitHub or npm, never from a folder you work in: an installer copies that whole folder with its `node_modules`.
