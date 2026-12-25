# Failed Payments

Read this to set up what happens when a card is declined: which ones to try again, the mails, and the settings.

## Before It Fails

- **Cards that renew themselves.** Visa, Mastercard and American Express tell payment services about new cards. Look in yours whether that is on, and for which banks.
- **Two mails, 30 and 7 days before the card runs out.** The second only when nothing changed.

```
Subject: Your card for Harbor Notes runs out on 31 March

Hi Mara,

The card ending in 4242 runs out before your next payment on 6 April.
Put in the new one here: [link]

That is all. Nothing else changes.
```

- **Yearly plans:** a mail before the renewal with the day and the amount. In several places the law asks for it, and it saves you the refunds.

## Which Ones to Try Again

| The bank says | Meaning | Do |
|---|---|---|
| `insufficient_funds` | No money there today | Again in a few days, best after payday |
| `processing_error` | Something went wrong on the way | Again within a day |
| `card_declined`, `do_not_honor` | The bank gives no reason | A few times more, and ask for another card |
| `authentication_required` | They have to confirm it | Send them the link to confirm. Trying again does nothing |
| `expired_card` | It ran out | Ask for the new one |
| `stolen_card`, `lost_card` | Blocked | Never again. Ask for another one, and do not name the reason in the mail |

These are Stripe's names. Others have similar ones. Card networks charge for too many tries, so let the service choose the times when it can. By hand: days 3, 5, 7 and 10.

## The Four Mails

From a person, to be answered, with one button that opens the right page without a search. Every mail stops the moment the payment goes through. The first one is in the skill. The others:

**Day 3**
```
Subject: Still no luck with your card

Hi Mara,

We tried the card ending in 4242 again, and it was declined again.
Another card works too: [link]

Everything keeps running until 13 March.
```

**Day 7**
```
Subject: Harbor Notes becomes read-only on 14 March

Hi Mara,

The payment of $29 is still open. From 14 March you can read and
export everything, and no reminders go out.

One minute repairs it: [link]
Something wrong with the bill? Reply, and Jo looks at it.
```

**Day 10**
```
Subject: Last mail about your card

Hi Mara,

From tomorrow your account is read-only. Nothing is deleted: your
data stays until 11 June.

To keep going: [link]
To stop: you don't have to do anything. No more charges.
```

"No more charges" must be true. Then the service has to end the plan as well, and must not try again in two weeks.

## In the Product

One line at the top, for whoever may change the card: "Your payment didn't go through. [Update card]". It can be closed, and is there again tomorrow. The others in the team see nothing before day 7, because it is not their business.

## What They Can Still Do

| Until | Access | Why |
|---|---|---|
| Day 10 | Everything | They are customers with a broken card |
| After that | Reading and export | They notice, and lose nothing |
| Your time for keeping data, for example 90 days | The same | Then one mail, a week before it is deleted |

Does their own business stop when you switch them off, such as a shop or a phone line? Then call before day 11.

## Settings

Menus move. Look for these words in the service's own help pages:

| Service | Look for | Know |
|---|---|---|
| Stripe | "Smart Retries", "failed payment emails", what happens after the last try | Decide the last one on purpose: cancel, or leave unpaid. Events: `invoice.payment_failed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted` |
| Paddle | What it sends by itself | It tries again and writes to your customers. Do not write on the same days. `mktg tool paddle events types` lists the events |
| Chargebee, Recurly | "Dunning" | Times, mails and the end can be set for each plan |
| Shop or app store | Their own rules | You cannot change much. Read what they send |

Changing these settings is the owner's work, or yours after their yes. A test with the service's test card shows whether the mail comes and stops: do that before the first real one.

## Did It Help?

```
Saved = failed payments that were paid after all ÷ all failed payments
February: 9 failed, 4 saved = 44%.  $145 a month is still open.
```

Look at it for each reason. Many `expired_card`: the mail before it runs out does not arrive. Many `authentication_required`: nobody finds the link. Then one change, and a look after a month.
