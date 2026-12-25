# Webhooks: hearing what happened to an email

Resend calls an address in the app for each event. Read this when the app has to react to bounces, complaints or deliveries.

## Which events to act on

| Event | Do |
|---|---|
| `email.bounced` | Refused for good. Stop writing to this address, and tell the user in the app if their account depends on it |
| `email.complained` | Marked as spam. Unsubscribe them now. Gmail does not send this one |
| `email.suppressed` | Resend skipped an address that bounced or complained before. Take it off your own list too |
| `email.failed` | Never left: quota, key or domain. Tell somebody |
| `email.delivery_delayed` | Nothing yet. Resend tries again by itself |
| `email.delivered` | Save it when "did they get it?" matters, as with receipts |
| `email.opened`, `email.clicked` | News only, and only with tracking on. Some mail apps open every email by themselves |

`email.sent` means that Resend took the email, not that it arrived. `data.bounce` of a bounce says why.

## Set it up

1. Write the route below and put it online.
2. The person adds its address at resend.com/webhooks, ticks the events from the table, and puts the signing secret (`whsec_...`) into the app's environment as `RESEND_WEBHOOK_SECRET`. `mktg tool resend webhooks create` can add it too, but its answer holds the secret, which then stands in your conversation.
3. Send to `bounced@resend.dev` and see that the app marked the address.

## The route

Anybody can call a public address, so check the signature before you believe an event. It is made over the exact bytes: read the raw body, not parsed JSON (in Express, `express.raw()` for this route).

```typescript
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: Request) {
  const payload = await req.text();
  let event;
  try {
    event = resend.webhooks.verify({
      payload,
      headers: {
        id: req.headers.get('svix-id') ?? '',
        timestamp: req.headers.get('svix-timestamp') ?? '',
        signature: req.headers.get('svix-signature') ?? '',
      },
      webhookSecret: process.env.RESEND_WEBHOOK_SECRET ?? '',
    });
  } catch {
    return new Response('Invalid signature', { status: 400 });
  }

  if (event.type === 'email.bounced' || event.type === 'email.complained') {
    await stopWritingTo(event.data.to, event.type); // your own list
  }
  return new Response('OK');
}
```

Without the SDK, the `svix` library checks the same three headers.

- **Answer 200 quickly** and do slow work afterwards. Otherwise Resend sends the event again: after 5 seconds, 5 minutes, 30 minutes, 2 hours, 5 hours, and twice after 10. An address that keeps failing is switched off.
- **The same event can come twice.** Keep the `svix-id` and skip one you have seen.
- **On your own computer** use a tunnel such as `ngrok http 3000`, and give Resend its address.
