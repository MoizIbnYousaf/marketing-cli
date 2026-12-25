# What to measure, and what to call it

Read this to plan tracking: which numbers, which events, which names, which links. Installing tags and finding lost conversions is the skill `conversion-tracking`. Which channel deserves the credit is `attribution`.

## Start from the decision

Write down the question, then the number that answers it, then what you will do when it moves. A number that changes nothing they do is not worth an event. For a small project five events are enough: arrived, started, finished the first step, paid, left.

For each number keep: what it counts exactly, where it is read, today's value with its date, which way it should go, and how often you look.

| It is meant to | Early sign | The result | Look |
|---|---|---|---|
| Make them known | People who search for the name, mentions, people who can say what it does | More who come by name | Each month |
| Bring people in | Visits by the right people, first steps, questions asked | Customers, and what each one cost | Each week |
| Keep them | First use that worked, use in week four, complaints | Who stays, who buys again | Each week for warnings, each month for the count |

Name one of the three for each move. Judging a move meant to make them known by this week's sales ends it too early.

## How sure a number makes you

| What you have | What you may say |
|---|---|
| A count before and after | "It went up." Something else may have done it |
| Two groups that were not chosen by chance | "These go together" |
| Two groups chosen by chance, one without the change | "The change did this", in this place and time |

A channel that shows up on the way to a sale did not necessarily cause it.

## Names for events

`object_action`, small letters, past tense: `signup_completed`, `checkout_started`, `demo_requested`. The place goes into a property: `cta_clicked` with `location: hero`, not `hero_button_clicked`. Fire it when the thing happened, not on the click that tried.

| Site | Events, with their properties |
|---|---|
| Any | `cta_clicked` (text, location), `form_submitted` (form), `signup_completed` (method, source) |
| App | `onboarding_step_completed` (step), `feature_used` (feature), `subscription_started` and `subscription_cancelled` (plan, value, reason) |
| Shop | `product_viewed`, `product_added_to_cart`, `checkout_started`, `purchase_completed` (order id, value, currency) |

No names, email addresses or other personal details in a property. In the EU, the UK and other places with such rules, wait for consent before you count a visitor.

## Links for a campaign

`?utm_source=newsletter&utm_medium=email&utm_campaign=march-menu&utm_content=top-button`

- `source` is where the link stands, `medium` is the kind of place (`email`, `social`, `cpc`), `campaign` is the same word everywhere, `content` tells two links in one place apart.
- Small letters and hyphens, always. `Email` and `email` count as two.
- Keep a list of the ones in use beside the campaign files. Never put them on links inside the own site: they wipe out where the visitor came from.
