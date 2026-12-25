# Sending from code

Read this when you build sending into an app. Each language has one function that sends once and tries again when that helps, and one for many emails.

| Language | Seen in | Install |
|---|---|---|
| Node.js | `package.json` | `npm install resend` |
| Python | `pyproject.toml`, `requirements.txt` | `uv add resend` or `pip install resend` |
| Go | `go.mod` | `go get github.com/resend/resend-go/v4` |
| Ruby, PHP, Rust, Java, .NET | `Gemfile`, `composer.json`, `Cargo.toml`, `pom.xml`, `*.csproj` | Resend has an SDK for each: https://resend.com/docs/sdks.md |

The key is `RESEND_API_KEY` in the environment. A key with sending access only is enough for an app that sends.

## What fails, and what to do

| Status | Name | Do |
|---|---|---|
| 400, 422 | `validation_error`, `missing_required_field`, `invalid_parameter` | Repair the request |
| 401, 403 | `missing_api_key`, `restricted_api_key`, `validation_error` | Wrong key, or `from` is on a domain that is not verified |
| 409 | `invalid_idempotent_request` | The key was used for other content. A new event needs a new key |
| 409 | `concurrent_idempotent_requests` | The first try is still running: wait, then the same key again |
| 429 | `rate_limit_exceeded` | More than 10 requests a second for the whole team. Wait `retry-after` seconds |
| 429 | `daily_quota_exceeded`, `monthly_quota_exceeded` | Trying again does not help. Tell the person |
| 500, 503 | `application_error`, `service_unavailable` | Try again with the same key |

**The repeat key travels beside the email, never inside it.** Put into the email's own `headers`, it reaches the reader and stops no second copy. A key holds for 24 hours and at most 256 characters.

## Node.js

The SDK does not throw for a refused email. It returns `{ data, error }`, so check `error`.

```typescript
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);
const AGAIN = new Set(['rate_limit_exceeded', 'concurrent_idempotent_requests', 'application_error', 'internal_server_error']);

async function withRetry<T>(send: () => Promise<{ data: T | null; error: { name: string; message: string } | null }>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await send();
    if (!error) return data as T;
    if (attempt === 3 || !AGAIN.has(error.name)) throw new Error(`${error.name}: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

export const sendReceipt = (order: { id: string; email: string; html: string }) =>
  withRetry(() => resend.emails.send(
    {
      from: 'Harbor Coffee <orders@notify.harborcoffee.example>',
      to: [order.email],
      replyTo: 'hello@harborcoffee.example',
      subject: `Your order ${order.id}`,
      html: order.html,
    },
    { idempotencyKey: `receipt/${order.id}` },
  ));

/** Up to 100 in one request, one after the other. A part that throws can run again with the same name. */
export async function sendMany(emails: { from: string; to: string[]; subject: string; html: string }[], name: string) {
  const ids: string[] = [];
  for (let i = 0; i < emails.length; i += 100) {
    const sent = await withRetry(() => resend.batch.send(emails.slice(i, i + 100), { idempotencyKey: `${name}/${i / 100}` }));
    ids.push(...sent.data.map((one) => one.id)); // batch answers { data: [{ id }] }
  }
  return ids;
}
```

## Python

The SDK raises an exception for a refused email. The options are the second argument, a dictionary.

```python
import os
import time

import resend

resend.api_key = os.environ["RESEND_API_KEY"]
AGAIN = (resend.exceptions.RateLimitError, resend.exceptions.ApplicationError)


def with_retry(send, tries=4):
    for attempt in range(tries):
        try:
            return send()
        except AGAIN:
            if attempt == tries - 1:
                raise
            time.sleep(2**attempt)


def send_receipt(order):
    email = {
        "from": "Harbor Coffee <orders@notify.harborcoffee.example>",
        "to": [order["email"]],
        "reply_to": "hello@harborcoffee.example",
        "subject": f"Your order {order['id']}",
        "html": order["html"],
    }
    return with_retry(lambda: resend.Emails.send(email, {"idempotency_key": f"receipt/{order['id']}"}))


def send_many(emails, name):
    ids = []
    for part, start in enumerate(range(0, len(emails), 100)):
        chunk, options = emails[start : start + 100], {"idempotency_key": f"{name}/{part}"}
        ids += [one["id"] for one in with_retry(lambda: resend.Batch.send(chunk, options))["data"]]
    return ids
```

## Go

```go
client := resend.NewClient(os.Getenv("RESEND_API_KEY"))

email := &resend.SendEmailRequest{
	From:    "Harbor Coffee <orders@notify.harborcoffee.example>",
	To:      []string{order.Email},
	ReplyTo: "hello@harborcoffee.example",
	Subject: "Your order " + order.ID,
	Html:    order.HTML,
}
sent, err := client.Emails.SendWithOptions(ctx, email, &resend.SendEmailOptions{IdempotencyKey: "receipt/" + order.ID})
```

Many at once: `client.Batch.SendWithOptions(ctx, emails, &resend.BatchSendEmailOptions{IdempotencyKey: name})`, at most 100 in `emails`.

## Plain HTTP

```bash
curl -X POST https://api.resend.com/emails \
  -H "Authorization: Bearer $RESEND_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: receipt/1042" \
  -d '{"from":"Harbor Coffee <orders@notify.harborcoffee.example>","to":["delivered@resend.dev"],"subject":"Your order 1042","html":"<p>Thank you.</p>"}'
```

`POST /emails/batch` takes a list of the same objects.

## Limits worth knowing

- 50 addresses in one `to`, 100 emails in one batch, no attachments in a batch, 40 MB for one email with its attachments.
- A batch with one invalid email is refused as a whole.
- `scheduled_at` (`scheduledAt` in Node.js) takes an ISO 8601 time. `mktg tool resend emails cancel <id>` takes a scheduled one back.
- Leave `text` out and Resend makes it from the HTML.
