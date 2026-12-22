# Publishing

`mktg publish` takes a campaign manifest and hands each item to an adapter.
Two adapters need no account: `file`, which writes into the project, and
`mktg-native`, a local queue with connected-provider records. A publish is a
dry run unless `--confirm` is passed, and each item reports an honest status:
a local queue write is `queued-local`, never "sent".

## Sub-features

- `PUB-1` `publish --list-adapters` names every adapter and whether it is
  configured.
- `PUB-2` Without `--confirm`, a publish reports what it would do and writes
  nothing.
- `PUB-3` The `file` adapter writes each item to `.mktg/published/<filename>`
  and reports `written-file`.
- `PUB-4` The `mktg-native` adapter queues an item for a connected provider
  and reports `queued-local`.
- `PUB-5` `publish --native-list-posts` shows the queued post.
- `PUB-6` A native item with no matching provider fails with a message saying
  how to add one.

## How to get to it (user POV)

- `mktg publish <campaign-dir>/` where the directory holds `publish.json`.
- `mktg publish --adapter <name> ...` to restrict a run to one adapter.
- `mktg publish --native-upsert-provider --input '<json>'` to connect a local
  provider record; Studio's Publish tab does the same through the API.

## Driving it with control-mktg

Preconditions: the project is set up. Write the manifest to
`<run>/project/campaigns/launch/publish.json`:

```json
{"name":"launch","items":[
 {"type":"file","adapter":"file","content":"# Launch post\n\nHello.","metadata":{"filename":"launch-post.md"}},
 {"type":"social","adapter":"mktg-native","content":"We shipped.","metadata":{"providers":["linkedin"]}}
]}
```

- **List adapters (PUB-1):**
  `control-mktg cli --label adapters -- publish --list-adapters --json --fields adapters.name,adapters.configured`
  → names include `mktg-native` and `file`, both configured; `postiz`,
  `typefully` and `resend` are not, because keys are scrubbed.
- **Publish with no provider connected (PUB-6):**
  `control-mktg cli --label publish-no-provider -- publish campaigns/launch/ --json`
  → the `mktg-native` result has `"status":"failed"` and the detail
  `No connected native providers matched [linkedin]`. Exit code is 4.
- **Connect a provider:**
  `control-mktg cli --label native-provider -- publish --native-upsert-provider --input '{"identifier":"linkedin","name":"Verify LinkedIn","profile":"verify"}' --json --fields provider.identifier,provider.name`
  → `{"provider":{"identifier":"linkedin","name":"Verify LinkedIn"}}`.
- **Dry run (PUB-2):**
  `control-mktg cli --label publish-dry -- publish campaigns/launch/ --json --fields dryRun,published,failed,adapters.results.status`
  → `"dryRun":true`, `"published":0`, every status `skipped`. Then confirm
  `<run>/project/.mktg/published/` does not exist or is empty.
- **Publish for real (PUB-3, PUB-4):**
  `control-mktg cli --label publish-confirm -- publish campaigns/launch/ --confirm --json --fields dryRun,published,failed,adapters.results.status,adapters.results.detail`
  → `"dryRun":false`, `"published":0`, `"failed":0`, statuses `written-file` and
  `queued-local`. `published` counts only what a live provider accepted. `<run>/project/.mktg/published/launch-post.md` contains the
  item's content.
- **Read it back (PUB-5):**
  `control-mktg cli --label native-posts -- publish --native-list-posts --json --fields posts.campaign,posts.status`
  → `{"posts":{"campaign":["launch"],"status":["draft"]}}`.

## Gotchas

- `publish` exits 4 when any item fails, in a dry run too, and still returns the
  full result. Read `failed` and each item's `status`: a queued item is not a
  published one.
- The `file` adapter reads `metadata.filename` and always writes under
  `.mktg/published/`. A `metadata.path` is ignored and the file is named
  `item-<n>.txt`.
- Run the dry run after the provider is connected if you want every status to
  be `skipped`; before that, the native item fails in the dry run too.
- Postiz, Typefully and Resend cannot be proven here: their keys are scrubbed
  on purpose. Their adapters are covered by tests that run against a local
  HTTP server (`tests/integration/postiz-adapter.test.ts`,
  `tests/integration/typefully-adapter.test.ts`).
- `.mktg/native-publish/account.json` holds a generated local key. Cleanup
  leaves it out of the evidence snapshot; do not paste it into a report.
