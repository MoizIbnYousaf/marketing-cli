# Terminal Browser (`zenbu-labs/terminal-browser`)

When a task needs a real, signed-in browser inside the terminal (especially on a VM or in Rex), use `terminal-browser` (`https://github.com/zenbu-labs/terminal-browser`). It opens a real Chromium browser in a split pane right beside the user so you can inspect pages, show local HTML reviews, ask the user to log in, and carry out approved actions visibly.

Unlike headless automation (`blood-browser` for public URLs), `terminal-browser` runs the user's own visible session in front of them with an on-screen agent indicator while you act.

## 1. Install the latest version and its skill first

Before opening a browser for the first time in a session (or on a fresh VM), make sure `terminal-browser` is installed, on the latest release, and has installed its agent skill:

```sh
# Check current install
command -v terminal-browser && terminal-browser --version
```

- **If missing:** Install the latest release from `https://github.com/zenbu-labs/terminal-browser`:
  - With Homebrew (macOS or Linux): `brew install terminal-browser`
  - Without Homebrew (Linux VM / WSL / macOS): download the official install script from `https://terminal-browser.sh/install` to a local file, inspect it, and run it, or fetch the latest binary from `https://github.com/zenbu-labs/terminal-browser/releases/latest`.
- **Keep it on the latest version:**
  ```sh
  terminal-browser upgrade
  ```
- **Install the `terminal-browser` agent skill** into the local host setup:
  ```sh
  terminal-browser setup
  ```
  (On Claude Code, if the user also wants the `/browser` UI plugin, point them to `claude plugin marketplace add zenbu-labs/terminal-browser` and `claude plugin install terminal-browser@terminal-browser`.)

Always ask the user before installing software if the machine does not already allow it.

## 2. Open the site visibly and ask the user to log in

Open the exact HTTPS destination beside the conversation so the user can see it immediately:

```sh
# Open in a split pane to the right (or reuse an existing browser with new-tab)
terminal-browser open https://www.instagram.com/ --split right
terminal-browser ls --json
```

Inspect the tab first (`terminal-browser action --browser <key> --tab <id> -- snapshot`).

- **If the user is not signed in (or on a 2FA, passkey, CAPTCHA, or wrong-account screen):**
  1. Keep that visible tab open right beside the user.
  2. Tell them which exact account or Page to sign into (for example `@harborcoffee`, LinkedIn `/company/...` vs `/in/...`, or the specific YouTube channel) and ask them to log in directly in the `terminal-browser` pane.
  3. Wait until they confirm they are signed in. Never ask them to paste passwords, cookies, or verification codes into chat, and never try to solve or bypass a CAPTCHA.
- **Once signed in:** Re-run `snapshot` to verify the HTTPS origin, exact logged-in handle or Page, and recent posts before changing anything.

## 3. Drive `terminal-browser` effectively

Always target explicit `--browser` and `--tab` IDs from `terminal-browser ls --json` so tab switches never send an action to the wrong site:

```sh
# 1. Check for WebMCP tools first (faster and resilient to layout changes)
terminal-browser action --browser <key> --tab <id> -- webmcp list --json
terminal-browser action --browser <key> --tab <id> -- webmcp invoke <tool> --params '<json>'

# 2. Otherwise inspect the accessibility snapshot and act by element ref
terminal-browser action --browser <key> --tab <id> -- snapshot
terminal-browser action --browser <key> --tab <id> -- click @e14
terminal-browser action --browser <key> --tab <id> -- fill @e3 "Approved caption"
terminal-browser action --browser <key> --tab <id> -- eval "window.location.href"

# 3. Always clear the visual agent-active indicator right after your last action
terminal-browser action done --browser <key> --tab <id>
```

- **WebMCP annotations:** Treat `readOnly: false` as a write to user data and `consequential: true` as requiring explicit user confirmation before invoking.
- **Visual reviews on a VM:** Any local HTML file opens the same way (`terminal-browser open ./made/review.html --split right`), which is ideal for showing video frames, creative proofs, or side-by-side copy checks before asking for a `yes`.
- **Over SSH from a laptop:** `terminal-browser open --ssh <user@host> http://localhost:3001` renders locally while proxying network requests over SSH.

## 4. Safe publishing handoff (zero double-posts)

A signed-in browser tab alone never grants permission to publish, spend, or change account settings. For any approved `state: "yours"` outbox post (Instagram Reels, YouTube Shorts, LinkedIn, or an X fallback):

1. **Pre-flight check:** Verify `mktg outbox browser <id> --dry-run --json` matches the approved copy, media SHA-256, platform options, and `handoff.expectedAccount`, and check the live profile for duplicates.
2. **Reserve once:** Run `mktg studio do outbox.browser --as <you> --input - --json` with `{"id":"<outbox-id>","useExisting":true}` (or `mktg outbox browser <id> --use-existing --json` if Studio is closed) so automatic delivery stops.
3. **Publish once and verify after reload:** Complete the approved upload/publish steps in the visible tab, reload the public profile or permalink to verify live media, caption, captions/SRT, and disclosures (for YouTube: `privacy`, `made_for_kids`, `made_with_ai`, `paid_promotion`), and run `terminal-browser action done`. Never click Publish a second time after a timeout or ambiguous response; inspect the live profile first.
4. **Record once:** Run `mktg studio do outbox.receipt --as <you> --input - --json` with `id`, `account`, `platform`, the clean canonical HTTPS `url`, exact `reservedAt`, and UTC `verifiedAt`. See `rules/studio-posts.md` for full details.
