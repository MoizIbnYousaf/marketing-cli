# Warm-up, suppressed addresses, templates and tags

## Domain Warm-up

A mailbox provider trusts a domain by its history. A new one that sends thousands on its first day looks like spam, so grow over a week or more, and start with the people who are most likely to open.

| Day | New domain, at most | A domain with history, new at Resend, at most |
|---|---|---|
| 1 | 150 | 1,000 (100 an hour) |
| 2 | 250 | 2,500 (300 an hour) |
| 3 | 400 | 5,000 (600 an hour) |
| 4 | 700 (50 an hour) | 5,000 (800 an hour) |
| 5 | 1,000 (75 an hour) | 7,500 (1,000 an hour) |
| 6 | 1,500 (100 an hour) | 7,500 (1,500 an hour) |
| 7 | 2,000 (150 an hour) | 10,000 (2,000 an hour) |

Go slower when bounces pass 4% or complaints 0.08%. The numbers are Resend's own: https://resend.com/guides/email/deliverability/warm-up

News and receipts belong on two subdomains, such as `mail.` and `notify.`. When news gets marked as spam, the receipts still arrive.

## Suppressed addresses

Resend stops writing to an address after a hard bounce or a complaint, for all domains of the team, and answers with `email.suppressed`. The person sees the list at resend.com/emails/suppressions. Take an address off only when they know that the cause is gone, such as a mailbox that was closed by mistake. Never for somebody who complained.

## Templates

A template keeps the design at Resend, and the app sends only the values. Use one when somebody who does not write code changes the emails.

```typescript
await resend.emails.send({
  from: 'Harbor Coffee <orders@notify.harborcoffee.example>',
  to: ['delivered@resend.dev'],
  subject: 'Your order 1042',
  template: { id: 'order-receipt', variables: { CUSTOMER: 'Ana', TOTAL: '$24.00' } },
});
```

- `id` is the id or the alias of a **published** template. A draft is refused.
- Names are case-sensitive, at most 50 in one template. `FIRST_NAME`, `LAST_NAME`, `EMAIL` and `UNSUBSCRIBE_URL` are taken.
- A variable without a value and without a fallback refuses the email.
- In the HTML a variable is `{{{CUSTOMER}}}`. `mktg email qa --file receipt.html --service-fields CUSTOMER,TOTAL` checks it: a name you do not list there counts as forgotten.
- Not together with `html`, `text` or `react`. `{{{contact.first_name}}}` works in broadcasts only.
- `mktg tool resend templates list` shows them.

## Tags

`tags: [{ name: 'kind', value: 'receipt' }]` comes back in every webhook event, so the app knows what an email was. Letters, numbers, `_` and `-` only. No names or addresses of people in them.
