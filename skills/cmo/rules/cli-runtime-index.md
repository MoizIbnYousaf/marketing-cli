# Looking up a command

No list of commands is kept here: it would be wrong after the next release. Ask `mktg` itself.

```bash
mktg route "<what you want to do>" --json                      # the command for it, with the skill
mktg schema --json --fields commands.name,commands.description # all of them, one line each
mktg schema <command> --json                                   # its flags, parts, answer and examples
mktg studio do --list --json                                   # what you can do in the open Studio, and what runs it
mktg studio read <page> --json                                 # what a page of Studio shows the person
mktg doctor --json --fields passed,checks                      # what is not set up on this computer
```

`mktg verify`, `ship-check` and `release` are for releasing marketing-cli itself, not for a project.

## Discipline

- Always pass `--json`, and `--fields` to keep the answer small.
- Always pass `--dry-run` before anything that changes files or goes outside. `--confirm` is for what cannot be undone here. What leaves the computer or costs money needs the person's yes: `publish-index.md`.
- Always pass `--cwd <path>` for another project. The current folder may not be the one you mean.
- `mktg run <skill> --complete` leaves out the skill's text unless you add `--with-skill`.

## Backup Terminal Browser Publishing

When a due, approved direct post fails definitively, waits on sign-in, or uses a manual route (never when delivery is `unclear` or `mayBeOut` is true), hand off that single post safely instead of opening tabs ad hoc:

```bash
mktg outbox browser <id> --dry-run --json                      # preview expectedAccount, exact approved draft, media, and fixed first-party URL
mktg outbox browser <id> --json                                # atomically reserve this post (state=yours, browserAt) and open the verified site in Terminal Browser
mktg studio do outbox.browser --as <you> --json '{"id":"<id>"}'
mktg studio do outbox.receipt --as <you> --json '{"id":"<id>","account":"@handle","platform":"x","url":"https://x.com/handle/status/...","reservedAt":"...","verifiedAt":"..."}'
```

- Always preview with `--dry-run` first. Never pass draft text in a URL, shell argument, or clipboard.
- Reconnecting an API app later will not re-queue a post with `browserAt` set; it stays reserved for the browser handoff.
- Verify the signed-in account in the open Terminal Browser tab matches `handoff.expectedAccount` and check recent posts before publishing.
- Record the clean public permalink with `outbox.receipt` only after verifying the live post on the intended account, or let the person confirm in Studio. Never retry an uncertain delivery.
