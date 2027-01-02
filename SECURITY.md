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

Paths, names and JSON that an agent or a file gives are checked before anything is read, written or run. What fails a check is refused with exit code `2` and a message that says why, or with the matching HTTP status in Studio.

### Path safety

**A path inside the project** goes through `core.project.inside` ([`blood/core/files/project.blood`](blood/core/files/project.blood)) or directly through `ground.inside.path` ([`blood/ground/inside.blood`](blood/ground/inside.blood)). It refuses:

- an absolute path (`/etc/passwd`)
- every path with `..` in it (`../../.ssh/id_rsa`)
- a symbolic link in any part of the path

`ground.inside.open` looks again at where the open file really lies, so a folder that is swapped for a link in between does not help.

**A file that Studio shows** goes through `core.inside.find` and `core.inside.open` ([`blood/core/files/inside.blood`](blood/core/files/inside.blood)). Here a link is fine as long as it stays inside the project. Hidden files and folders and `node_modules` are refused, because the folder also holds keys.

**A hidden dot or slash** is refused by `core.say.refuse_encoded` ([`blood/core/words/say.blood`](blood/core/words/say.blood)) in `core.project.inside`, and for the files of the rights register, the schedule and the inventory:

- encoded twice (`%252e`)
- encoded once: `%2e`, `%2f`, `%5c`, `%00`, `%09`, `%0a` and `%0d`, in capitals or not

What `mktg` keeps goes into `brand/`, `marketing/`, `teardowns/`, `.seo/`, `.aeo/` and `.mktg/`. A few commands that only read take a full path from anywhere on your computer, such as `mktg lint copy /path/to/draft.md`.

### Text inputs

**`core.say.refuse_control`** refuses control characters: bytes 0 to 31 except tab and line breaks, 127, and U+0080 to U+009F. Nothing is cut out silently.

**`core.resource_id`** ([`blood/core/refusal.blood`](blood/core/refusal.blood)) checks names that may end up in a path, such as those of ad campaigns, email templates and tools: lowercase letters, digits, `.`, `_` and `-`, beginning with a letter or digit, 128 characters at most.

### JSON inputs

- `--input` takes at most 64 KB ([`blood/mktg/call.blood`](blood/mktg/call.blood)). So does a request to Studio, unless its schema allows more, as for a picture ([`blood/server/body.blood`](blood/server/body.blood)).
- The keys `__proto__` and `constructor` are refused.
- Studio checks each body against the schema of its address. A field that the schema does not name is refused.

## Your yes

What goes public, reaches people, changes an account or costs money needs a yes from the person. `blood/core/send/gate.blood` asks for it in every command, and `marketing/yes.json` in the project keeps what was agreed: when, who, their words, what it covered and what came of it. For an account and the timer, which belong to the whole computer, it is `~/.mktg/yes/yes.json`.

**What this does.** It stops mistakes: a wrong account, a changed text, a second send, an agent that went ahead. It also shows afterwards what was agreed.

**What it does not do.** It cannot tell a true yes from an invented one. An agent that passes on words nobody said will be believed, and so will a program that types `yes` into a terminal. A program on the same computer that wants to lie can lie, or use your keys without mktg. The record then holds the words it claimed, so you can see them. Words that you wrote in the talk on Home are refused as a yes for a day, because the talk does not show what leaves. That stops an agent that takes them for one, and not an agent that puts them in other words.

- A hash over everything that leaves decides whether a yes still holds. The record keeps short lines, and no email address of a recipient.
- A yes counts only for what mktg has shown, and one that was refused stays refused: the command for the next one carries a code of what is shown now.
- An approval in `marketing/growth.json` counts only on the computer where it was given. It carries a mark made with a key in `~/.mktg/yes/`, so a project from somebody else cannot bring its own.
- A project's `.env.local` cannot set a standing yes, or say that a yes came from Studio.
- A yes given in Studio goes along with the one command that Studio starts, and holds for no other.
- What is the person's to do in Studio takes a yes from an agent by the same rule, and Activity shows their words. Five things take none and are only for the person in Studio: connecting an account with a key they type, letting posts go out without asking, a higher monthly limit, saying whether the CMO is right about something it doubts, and what they have seen.
- Studio in a browser that is not connected refuses every yes, and what only the person may do, with `403 TERMINAL_ONLY` ([`blood/server/browser_policy.blood`](blood/server/browser_policy.blood)). That also covers a message to the CMO. See [A connected browser](#a-connected-browser).
- `mktg seo`, `mktg aeo` and `mktg leads` spend inside a monthly limit instead. Only the person can raise it, in Studio, and without one nothing paid is asked. It is in `~/.mktg/spending.json`.
- The Typefully script inside the skill `social-campaign` is not an `mktg` command. It asks in the same way before it publishes, schedules, shares a link or changes a scheduled post, and writes into the same record. Deleting a draft there takes no yes.

## A connected browser

An agent can open Studio's address in a browser of its own, so the address alone proves nothing. A browser counts as yours when Studio opened the page in it ([`blood/server/guard.blood`](blood/server/guard.blood)).

- Studio opens a link that works once and for 60 seconds. It gives that browser a cookie (`HttpOnly`, `SameSite=Strict`). The secret in it is new at each start and is only in Studio's memory, so a connection ends when Studio stops.
- Studio opens the link only in the default browser, or in a well-known one that you named, such as Safari. A browser named by a path, or any other app, gets the plain address and is not connected. What `mktg studio` prints and its JSON have only the plain address.
- **Connect this browser** makes Studio open such a link in your default browser. An agent that presses it in its own browser connects yours, not its own.
- Only presses in the page count. A direct call to the API with the cookie is refused as before, and so are keys and passwords in every browser.

**What it does not do.** An agent that controls your own browser, for instance through an extension, can press Connect there, and then every other button. So can any program that can read that browser's cookies, and any other server on `localhost` that you open in that browser, because a browser sends a cookie to every port. When an agent runs a Google Chrome of its own, macOS can hand the link to that one instead of yours: look which browser the page opened in. A program that runs under your account can also take the link before the browser does: from the list of running programs, or by standing in for the program that opens it. Such a program could already use your keys without mktg. Do not let an agent drive the browser in which Studio is connected, and close Studio when you want the connection gone.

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
