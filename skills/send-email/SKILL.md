---
name: send-email
description: "Send email through Resend, or build sending into an app: one email now, a message to all customers, receipts, password resets, bounces and webhooks, and mail that lands in spam. Answers: who gets this, what keeps it from going out twice, and will it arrive? For writing a welcome or win-back series, see email-sequences. For an editorial newsletter, see newsletter."
category: distribution
layer: distribution
tier: must-have
reads:
  - brand/voice-profile.md
writes: []
depends-on: []
allowed-tools:
  - Bash
  - Read
  - Write
---

# Send email with Resend

An email cannot be called back. Before each send, know three things: who gets it, what happens when the command runs twice, and whether it will arrive.

When you write the words yourself, read `brand/voice-profile.md` if it is there. Without it, write short and plain.

## Which job is it?

| They want | Go to |
|---|---|
| One email, or a handful, now | [Send it now](#send-it-now) |
| The same news to a list | [Batch Email](#batch-email) |
| Their app to send receipts, resets or alerts | [Build it into an app](#build-it-into-an-app) |
| Mail that is not arriving | [Deliverability](#deliverability) |

Sending needs `RESEND_API_KEY` and a domain that Resend has verified: `mktg tool resend domains list` shows both. Without them, finish and check the email, say what is missing, and leave the key and the DNS records to the person. A single email they can send from their own mailbox meanwhile: give them the words, ready to paste. Never ask for a key in the chat.

## Send it now

**Trigger:** "send this email", "send an email to a customer"

```bash
mktg tool resend send --from "Harbor Coffee <hello@harborcoffee.example>" --to ana@example.com \
  --subject "New hours from Monday" --html "$(cat marketing/email/hours.html)" --text "$(cat marketing/email/hours.txt)" \
  --reply-to hello@harborcoffee.example --idempotency-key "winter-hours/ana" --dry-run
```

1. Check the file first: `mktg email qa --file marketing/email/hours.html` and `mktg lint copy` on the words.
2. Read the dry run: sender, address, subject, words. Then run it without `--dry-run`. It answers `NEEDS_YES`: show the person everything in `error.yes.leaves`, and on their yes run `error.yes.command` with their name and their own words.
3. **One person per email.** Everybody in the same `--to` or `--cc` sees the other addresses.
4. **Always give a key**, `<what>/<who>`. The same key and the same email within 24 hours is sent once. After a timeout, run the same command again with the same key.
5. Resend answers with an `id`. That means accepted. `mktg tool resend emails get <id>` says in `last_event` whether it was `delivered` or `bounced`. Say "delivered" only then.

`mktg publish --adapter resend` sends too, one `items[]` entry per person with `metadata.from`, `to` and `subject` (`reply_to`, `cc`, `bcc` and `text` when you have them) and the HTML or the plain words in `content`. Use it for an email that goes out together with posts. It gives every email its key by itself and sends none twice: after a failure run the same command again within a day.

## Batch Email

**Trigger:** "email all our customers", "tell all our customers by email", "send an email to everyone on the list"

First settle what kind of message it is, because it decides who may get it:

| | News or an offer | A notice every customer must get |
|---|---|---|
| Examples | A new product, a sale, an event | A price change, new terms, an outage |
| Goes to | Those who agreed to hear from them | Every customer it concerns, also those who unsubscribed |
| Send it as | A broadcast to a segment | One email each, in batches |
| Must have | An unsubscribe link, their company name and postal address, and why the reader gets it | The fact, the date, what the reader can do. No promotion, or it is news |

A broadcast leaves out everybody who unsubscribed. That is right for news, and it is how a price notice misses the people most likely to complain. Whether the law wants a notice, and how long before, depends on the country and the contract: say so and let the person check.

**A broadcast.** The person adds their contacts to a segment in Resend (it takes a CSV). Then:

```bash
mktg tool resend segments list
mktg tool resend broadcasts create --segment-id <id> --name "March menu" --from "Harbor Coffee <news@mail.harborcoffee.example>" \
  --reply-to hello@harborcoffee.example --subject "The March menu" --html "$(cat marketing/email/march.html)"
mktg tool resend broadcasts send <broadcast-id>
```

- The HTML needs `{{{RESEND_UNSUBSCRIBE_URL}}}` as a link. Resend puts in each reader's own and keeps the list. `{{{contact.first_name|there}}}` works here too.
- Send the finished email to the person's own address before the broadcast, as in [Send it now](#send-it-now).
- Both commands ask for a yes. Say how many people are in the segment when you ask.

### Large Batches (100+ Emails)

`mktg tool resend batch --emails "$(cat batch-1.json)" --idempotency-key "prices-march/1"` sends up to 100 different emails in one request: a JSON list of `{from, to, subject, html, text, reply_to}`, one person in each `to`.

- Take the list from the person's own records. Remove doubles and addresses that bounced before, count, and say the number back to them before anything is written.
- Cut it into numbered files of at most 100. The number is in the key, so a run that stopped halfway can start again within 24 hours without a second copy to anybody.
- The file goes in as one argument: keep it under 900 KB on a Mac and 120 KB on Linux ("argument list too long" means it was more). A short notice in plain `text` fits. For a designed one, put fewer people in each file.
- One wrong address stops its whole batch and sends none of it. Fix it and run that batch again with a new key.
- Send the first batch, wait an hour and look at the bounces before the rest. A new domain cannot take a thousand on its first day: see the warm-up table in [templates-webhooks-deliverability.md](references/templates-webhooks-deliverability.md).
- Keep the list out of `brand/`, out of git and out of your answer.

## Build it into an app

Look at the project first: its language, how it sends today, where it keeps secrets. Use Resend's SDK for that language. [references/code.md](references/code.md) has it for Node.js, Python, Go and plain HTTP.

Four decisions matter more than the code:

1. **The key comes from the event, not from the attempt:** `receipt/<order-id>`, `reset/<request-id>`. A random key or a timestamp made at each try protects nothing.
2. **Retry only what can get better:** 429, a server error, a timeout. Wait 1, 2, then 4 seconds, or what `retry-after` says, three to five times, with the same key. 400, 401, 403 and 422 need a repair. A 409 `invalid_idempotent_request` means the same key came with other content.
3. **Send after the work is saved,** from a queue or a background job when there is one. A slow mail service must not hold up a checkout.
4. **Listen for bounces and complaints,** or the list gets worse without anybody seeing it: [references/webhooks.md](references/webhooks.md).

Keep receipts and resets on their own subdomain, apart from news, with open and click tracking off.

**Done means:** the test addresses below behave, a second run with the same key sends nothing new, a refused email shows up in the app's log, and no key is in the code.

## Deliverability

**Trigger:** "our emails end up in spam", "our mails go to the junk folder", "our emails do not arrive"

Find the cause before you change anything. Ask which mail, to which provider and since when, then go down this list and stop at the first fault:

1. **Is it signed?** Open one mail that went to spam and read its original source (in Gmail: "Show original"). SPF, DKIM and DMARC must each say pass. `dig +short TXT _dmarc.<domain>` and `mktg tool resend domains list` show the setup. A missing DNS record is the most common cause and the person adds it.
2. **Is it being sent at all?** `mktg tool resend emails list`. `suppressed` means the address bounced or complained before, and Resend skips it.
3. **Who is on the list?** Bounces belong under 4% and complaints under 0.08%. Bought lists, and people who opened nothing for six months, cause both. Gmail does not report complaints to Resend: they show only in Google Postmaster Tools.
4. **Did the volume jump?** A new domain, or ten times the usual number in a day, looks like spam.
5. **What does the mail look like?** Links to another domain than the sender's, one big picture with no text, a `no-reply@` sender, more than 102 KB (Gmail cuts it there). No command checks links or size, so look at both yourself.

Change one thing, send to the same few mailboxes again, and compare.

## Testing

Invented addresses at real providers (`test@gmail.com`) bounce, and each bounce counts against the domain. Use:

| Address | What it does |
|---|---|
| `delivered@resend.dev` | Arrives |
| `bounced@resend.dev` | Bounces |
| `complained@resend.dev` | Counts as marked as spam |
| `suppressed@resend.dev` | Is skipped |

A label keeps runs apart: `delivered+signup@resend.dev`. They count toward the quota. For how it looks, `mktg email snapshot --images-off`, then a real send to the person's own mailbox.

## Anti-Patterns

| Mistake | What happens |
|---|---|
| Sending for the person with a script or `curl` of your own | Nobody is asked, and nothing shows them what left |
| Trying again after a timeout with a new key, or with none | The reader gets it twice |
| All customers in one `to` | Everybody sees everybody's address |
| An offer inside a notice that goes to everyone | It is news now, sent to people who unsubscribed |
| A paid service that opens your mails to "warm up" the domain | Providers recognise it, and trust the domain less |

Checked against Resend's documentation in December 2026. When an answer differs from this page, the documentation wins: https://resend.com/docs/llms.txt lists every page.
