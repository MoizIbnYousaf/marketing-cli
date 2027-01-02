# Grok Bot

How a Grok Bot runs marketing-cli as the CMO on its Linux computer. Other apps follow `publish-index.md` as usual. Read this when the CMO is a Grok Bot, or when `mktg update --host grok-bot` put the skills on this computer.

## Skills on this computer

Grok Bot skills are `SKILL.md` folders with YAML frontmatter. `name` and `description` are required. `name` matches the folder. The description is what the Bot uses to decide when the skill applies. Extra keys that marketing-cli already writes (`reads`, `writes`, `allowed-tools`) stay; Grok ignores keys it does not use.

Install or refresh them with the same copy route as Cline and Windsurf:

```bash
mktg update --host grok-bot --json
```

That copies every skill into `~/.grok/skills/<name>/SKILL.md`. Grok also reads `~/.agents/skills/`. Copy to one place only, or each skill shows twice. After a marketing-cli update, run the same command again. To take the copies away: `mktg cleanup --host grok-bot --uninstall --confirm`.

The repository plugin manifest is `.grok-plugin/plugin.json`, with `"skills": "./skills/"`. Use that when a Grok plugin install is available. Do not also copy the skills into the same Bot, or every skill shows twice.

Ask for a skill by name, or start with `/cmo`. `mktg route "<their words>" --json` still names the skill and the command.

## The Linux computer

A Grok Bot works on a Debian Linux computer with a shell, files, and a browser. There is no launchd, no `pbcopy`, and no GUI clipboard. Do not call those.

- Run every `mktg` command with `--json`.
- Keep writes in the project: `brand/`, `marketing/`, `teardowns/`, `.seo/`, `.aeo/`, `.mktg/`.
- Hand-offs print the words and the link. Run `mktg outbox open <id> --dry-run --json` and show `words` and `link` in the chat. Do not copy to a clipboard, and do not tell the person to paste with Cmd+V.
- A post the person sends themselves stays `yours` until they say it is out.
- `mktg outbox timer on` is launchd on macOS and fails on this computer. For a local schedule, keep Studio open, or run `mktg outbox run --timer --json` every minute with cron or a `systemd --user` timer. A Grok Bot routine can run that same command on a schedule. The computer has to be awake when a local post is due. Typefully and Postiz keep their own schedule on their servers.
- Never paste a password, key, or token into the chat. Sign-in goes through Studio, Vault, a Secure Form, or the person's own terminal.

## Their yes

Nothing goes public, is sent to anybody, or costs money without a yes that covers exactly that. Grok Bot Auto Review and an approval card decide whether the Bot may run a command. They are not the marketing-cli yes. A reaction is not a yes. A standing yes is only what the person set themselves.

When a command answers `NEEDS_YES` (exit 2):

1. Show the person all of `error.yes.leaves`, word for word: the exact copy, pictures, account, time, and price.
2. Ask `error.yes.say`. Wait for their own words in this chat.
3. Only then run `error.yes.command` with `--yes-by "<their name>" --said "<their words>"`. Leave the code after `--yes-to` as it is: it says what they saw.
4. If a word, a picture, an account, the time, or the price changed, ask again. The old yes does not cover the new thing.

Never invent a yes, never reuse an earlier yes: each answer has a code of its own, and an old one is refused. Never treat "Allow once" on a Grok Bot card as `--said`. Their words stand in `marketing/yes.json`.

A dry run (`mktg publish ... --dry-run --json`) changes nothing and needs no yes. `--confirm` without their yes must stop at `NEEDS_YES` and send nothing.

## Routines

A routine may draft, lint, brief, and report. It stops at the same yes. Unattended posting, sending, or spending is out unless the person already set a standing yes for that place, and never for money.
