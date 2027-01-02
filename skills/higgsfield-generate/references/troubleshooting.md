# Troubleshooting

## Authentication

- `Session expired.` → `higgsfield auth login`
- `Stored credentials are for ... but current environment ...` → `higgsfield auth login` for the current API URL.
- `Not authenticated.` → first `higgsfield auth login`.
- `No workspace selected.` → its hint names `hf workspace set`, and version 1.2.5 (21 December 2026) says the same when nobody is signed in. So first `higgsfield auth login`. Only when it comes back after that: `higgsfield workspace list`, then `higgsfield workspace set <id>` with the one the person names.

## Validation

- `Missing required params: prompt`: user gave no prompt. Ask.
- `Invalid values: <param>=<v> (allowed: ...)`: pick from allowed enum.
- `Unknown params: <name>`: schema doesn't accept this flag. Run `higgsfield model get <jst>` and check.

## Job lifecycle

- `Job ended with status "failed"`: server-side failure. Often prompt content / safety. Try rephrasing.
- `nsfw` / `ip_detected`: content policy. Rephrase.
- `Timeout after 10m`: model is slow today. The job goes on and is paid for: find it with `higgsfield generate list` and rejoin it with `higgsfield generate wait <id> --timeout 30m`. With `create --wait` the flag is `--wait-timeout 30m`. Do not submit it again.

## Rate limits

`Higgsfield API error (HTTP 429)`: too many requests. Back off.

## CloudFlare / DataDome

If `Failed to decode response. Body: <html>...captcha-delivery...` appears, the server's anti-bot fired. Wait 30s and retry. If it stays, tell the person and try later.

## Cost

`higgsfield generate cost <jst> ...` returns credit estimate without submitting. Use it before every job. Local files are uploaded for it.
