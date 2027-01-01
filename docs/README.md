# docs/

Contracts and guides for `mktg`.

An agent that runs `mktg` starts with `CONTEXT.md` in the root and the /cmo
indexes under `skills/cmo/rules/`:
`cli-runtime-index.md`, `publish-index.md`, and `studio-api-index.md`.

| File | What it covers |
|------|----------------|
| [AGENT-SETUP.md](AGENT-SETUP.md) | Copy-paste setup prompt for any coding agent, Rex live-push listener, and Terminal Browser OAuth rules |
| [commands.md](commands.md) | All commands with their subcommands, and the flags every command takes |
| [settings.md](settings.md) | Every key and setting, and what a project's `.env.local` may not do |
| [agent-apps.md](agent-apps.md) | The lines to add, update and remove the skills in each agent app, and where each app looks |
| [architecture.md](architecture.md) | What happens when a command runs, Studio opens, or something goes out. Folders, database, built with |
| [grok-bot.md](grok-bot.md) | Grok Bot CMO template: import, Linux install, channels, approvals, costs, and limits |
| [skill-contract.md](skill-contract.md) | Skill format: frontmatter, body structure, manifest entry, cross-harness CI checks, and validation |
| [EXIT_CODES.md](EXIT_CODES.md) | Exit codes 0 to 6, their constructors, findings and failures, and the security helpers |
| [campaign-review.md](campaign-review.md) | `mktg lint campaign`: check all the posts of a campaign together |
| [claims-lint.md](claims-lint.md) | `brand/claims.md`, `mktg lint copy`, and `mktg lint media` for on-screen text |
| [rights.md](rights.md) | `mktg rights`: clearance of pictures, films and sounds, and how publishing reads it |
| [schedule.md](schedule.md) | `mktg schedule`: one ledger of planned, scheduled, sent, published, failed and held posts |
| [inventory.md](inventory.md) | `mktg inventory`: past posts and media, ranked for reuse |
| [account-limits.md](account-limits.md) | `mktg accounts limits`, `ready`, `health`, and `note`: sourced platform caps and what was seen of each account |
| [show.md](show.md) | `mktg show`: what is checked before the person sees a page, and what is not |
| [transcribe.md](transcribe.md) | `mktg transcribe`: usage, flags, pipeline, and dependencies |
| [PACKAGING.md](PACKAGING.md) | Multi-architecture native binary release matrix, archive layout, and distribution channels |
| [integration/postiz-api-reference.md](integration/postiz-api-reference.md) | What the Postiz adapter calls, sends and does with each answer |
