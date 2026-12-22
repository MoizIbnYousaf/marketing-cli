# Security Policy

## Scope

`mktg-studio` is the local-first dashboard companion to `marketing-cli`. It runs on the user's laptop (`http://localhost:3000` + `:3001`), reads `brand/*.md` from disk, talks to a local SQLite database, and exposes an HTTP API that `/cmo` drives via Bash. The studio never calls the Anthropic API directly and stores no data outside the user's machine.

In scope:

- Cross-site scripting (XSS), HTML injection in the dashboard
- Path traversal in `/api/brand/read`, `/api/brand/write`
- Authentication/authorization gaps in any HTTP route
- SQL injection in any SQLite query path
- Server-side request forgery (SSRF) via studio-driven fetches
- Secret leakage from `.env.local` or `.mktg-studio/`
- Insecure dependency advisories

Out of scope:

- Vulnerabilities in Postiz: report upstream at [`gitroomhq/postiz-app`](https://github.com/gitroomhq/postiz-app)
- Self-XSS that requires the user to paste malicious content

Studio ships inside the `marketing-cli` monorepo (`studio/`). For CLI-wide security policy and disclosure history, also see [`../SECURITY.md`](../SECURITY.md).

## Reporting a vulnerability

Email **moizibnyousaf@gmail.com** with the subject line `[mktg-studio security]`, or file a [GitHub Security Advisory](https://github.com/MoizIbnYousaf/marketing-cli/security/advisories/new).

Please do not open a public issue.

Expect an initial response within 72 hours. Confirmed vulnerabilities receive a fix timeline in the advisory.

## Disclosure window

Responsible disclosure: please give us 90 days from initial report before public disclosure. Reporters are credited unless they request anonymity.

## Threat model

The studio assumes:

- The local user is trusted (they run the studio on their own machine).
- The local network may be hostile (so the API binds to `127.0.0.1` only and is not exposed externally by default).
- Inputs from `/cmo` over HTTP are NOT trusted: every endpoint validates path inputs, JSON shapes, and applies `?dryRun=true` / `?confirm=true` safety rails on mutations.
- Inputs from the browser UI are NOT trusted: the same validators apply server-side.
- WebMCP tools inherit the authenticated browser session, so authentication is
  never treated as consent. Tools are same-origin only; persistent local
  mutations require a visible human confirmation dialog. Credential writes,
  destructive reset, and direct external publishing are not exposed as tools.
- Tool outputs containing brand, signal, content, activity, or upstream data
  are marked untrusted, secret-redacted, size-bounded, and safe to cancel via
  the execution `AbortSignal`.

See `docs/architecture.md`, `docs/WEBMCP.md`, and `CLAUDE.md` for the full driver/dashboard contract.
