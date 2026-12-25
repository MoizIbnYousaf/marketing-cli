# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| Latest release on npm | Yes |
| Older releases | No. Upgrade with `mktg update --upgrade` |

## Reporting a vulnerability

Report vulnerabilities through [GitHub Security Advisories](https://github.com/MoizIbnYousaf/marketing-cli/security/advisories/new). Do not open a public issue.

Expect an initial response within 72 hours. Confirmed vulnerabilities get a fix timeline in the advisory.

## Threat model

mktg runs commands on behalf of AI agents. The agent is not a trusted operator. All inputs (skill names, brand file content, JSON payloads, path arguments) are treated as potentially adversarial.

## Input validation

Every input passes through a validation pipeline before reaching any file system or command operation. All validators return `{ ok, message }` and never throw.

### Path safety

**`sandboxPath(root, untrusted)`**: Resolves a path and verifies it stays within the project root.

- Rejects absolute paths (`/etc/passwd` → blocked)
- Rejects traversal (`../../.ssh/id_rsa` → blocked)
- Rejects symlink escapes (symlink pointing outside root → blocked)
- What `mktg` keeps goes into `brand/`, `marketing/`, `teardowns/`, `.seo/`, `.aeo/` and `.mktg/`

**`detectDoubleEncoding(input)`**: Catches percent-encoding bypass attempts.

- Blocks double-encoded sequences (`%252e%252e` → would decode to `..`)
- Blocks single-encoded path characters (`%2f` → `/`, `%5c` → `\`, `%2e` → `.`)
- Blocks null-byte injection (`%00`), CRLF injection (`%0a`, `%0d`), tab injection (`%09`)
- Case-insensitive; `%2E` and `%2e` are both caught

### Text inputs

**`rejectControlChars(input)`**: Strips the attack surface from text fields.

- Blocks bytes `0x00`–`0x08`, `0x0B`, `0x0C`, `0x0E`–`0x1F` (C0 controls)
- Blocks `0x7F` (DEL) and `0x80`–`0x9F` (C1 controls)
- Allows tabs (`0x09`) and newlines (`0x0A`, `0x0D`), which are needed for markdown content

**`validateResourceId(id)`**: Constrains skill names, brand file names, and command names.

- Allows only `[a-z0-9][a-z0-9._-]*`
- Rejects `?`, `#`, `%`, spaces, slashes, uppercase, and unicode
- Enforces 128-character maximum length

### JSON inputs

**`parseJsonInput(raw)`**: Parses agent-supplied JSON with safety limits.

- Enforces 64KB size limit
- Detects prototype pollution (`__proto__`, `constructor` keys → rejected)

### Combined pipeline

**`validatePathInput(input)`**: Chains all path-relevant validators in sequence: control character rejection, double-encoding detection, then sandbox path resolution. One call, all checks.

## Your yes

What goes public, reaches people, changes an account or costs money needs a yes from the person. `blood/core/send/gate.blood` asks for it in every command, and `marketing/yes.json` in the project keeps what was agreed: when, who, their words, what it covered and what came of it. For an account and the timer, which belong to the whole computer, it is `~/.mktg/yes/yes.json`.

**What this does.** It stops mistakes: a wrong account, a changed text, a second send, an agent that went ahead. It also shows afterwards what was agreed.

**What it does not do.** It cannot tell a true yes from an invented one. An agent that passes on words nobody said will be believed, and so will a program that types `yes` into a terminal. A program on the same computer that wants to lie can lie, or use your keys without mktg. The record then holds the words it claimed, so you can see them. Words that you wrote in the talk on Home are refused as a yes for a day, because the talk does not show what leaves. That stops an agent that takes them for one, and not an agent that puts them in other words.

- A hash over everything that leaves decides whether a yes still holds. The record keeps short lines, and no email address of a recipient.
- An approval in `marketing/growth.json` counts only on the computer where it was given. It carries a mark made with a key in `~/.mktg/yes/`, so a project from somebody else cannot bring its own.
- A project's `.env.local` cannot set a standing yes, or say that a yes came from Studio.
- A yes given in Studio goes along with the one command that Studio starts, and holds for no other.
- What is the person's to do in Studio takes a yes from an agent by the same rule, and Activity shows their words. Four things take none and are only in the window: connecting an account, letting posts go out without asking, a higher monthly limit, and what they have seen.
- `mktg seo`, `mktg aeo` and `mktg leads` spend inside a monthly limit instead. Only the person can raise it, in Studio, and without one nothing paid is asked. It is in `~/.mktg/spending.json`.
- Scripts inside a skill, such as the Typefully one, are not `mktg` commands and ask for nothing.

## Exit codes

Structured exit codes (0–6) with typed error envelopes on every command. See [`docs/EXIT_CODES.md`](docs/EXIT_CODES.md).

## Scope

This policy covers the `mktg` CLI package (`marketing-cli` on npm). Chained-in tools (ffmpeg, playwright-cli, whisper-cpp, yt-dlp, etc.) have their own security policies; report vulnerabilities in those tools to their respective maintainers.

## Disclosure history

### 2026-04-16: Next.js preview keys in committed `website/.next/` build artifacts

Commit `2f952f4` accidentally committed a `website/.next/` build cache snapshot containing six auto-generated Next.js preview-mode keys (HMAC + AES) used to sign Next.js `<PreviewMode>` cookies for the `website/` Next.js subdirectory. The artifacts were reverted in `91794de` ("chore: drop accidentally committed website/.next + website/out artifacts").

The keys are dead build artifacts:
- They were generated by Next.js per build, never set by the maintainer.
- The `website/` subdirectory containing the Next.js app was never deployed under those keys at this repo's domain.
- The keys do not protect any active service.
- The keys remain reachable via `git log --all` for historical commits but are not referenced by any current build, deployment, or runtime.

No rotation is required because the keys never gated a live system. The history is left intact rather than rewritten because (a) the keys are inert, (b) `git filter-repo` would invalidate already-cloned SHAs without reducing risk, and (c) published `marketing-cli` npm tarballs do not include the `website/` directory in any case.

If you discover a concrete exploit path that depends on these dead keys, please open a private security advisory per the reporting flow above.
