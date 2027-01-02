---
name: off-page-seo
description: "Earn off-site visibility and backlinks: maps, reviews, directories, app stores, listicle placements, guest posts, and outreach with verified targets. For technical site faults, see seo-audit. For launch day, see startup-launcher."
category: seo
tier: nice-to-have
reads:
  - brand/positioning.md
  - brand/competitors.md
  - brand/audience.md
  - brand/voice-profile.md
writes: []
---

# Off-Page SEO

The map entry, the review page, the list of "best" ones, the article that links here: buyers find the business there. Whether AI answers rest on one of them, `ai-seo` counts.

You find the few places that matter, write what goes on them, and keep the list. **The person makes the accounts and presses send.** Most ask for a proof only they can give.

## On Activation

1. Read `brand/positioning.md`, `brand/audience.md`, `brand/competitors.md` and `brand/voice-profile.md` when they exist. No competitors file? Take those that show up beside them in search, or ask for two names.
2. Settle the kind of business, because it decides the list: a place people visit, someone who comes to the customer, an online shop, software, an app, a service sold by one person.
3. See what is there. `mktg notebook look --json` shows what anybody can find about them. `mktg seo overview --json` says who links here (`links.rows`, each with the page it is on, `from`, and the one it leads to, `to`), how many links are dead (`links.broken`, a count and no list), and what asking again costs (`prices.links`). Then search their name with the town or category.
4. Is there a `.seo/backlink-targets.json`? Go on from it.

## In this order

1. **Wrong entries first.** An old phone number, a closed address or a second entry for the same shop loses customers today. Name, address, phone and hours must be the same everywhere, as on the site. For software: the category, the one-line description, plans and price are the same on directories, GitHub and package registries as in `brand/positioning.md`.
2. **Links that lead nowhere.** Somebody already linked, and the page is gone. Find the address: open each `to` in `links.rows`, and in Search Console look at Links, [Top linked pages](https://support.google.com/webmasters/answer/9049606), and at Pages, "Not found (404)". Both show a part, so `links.broken` can be higher than what you find. Then send each old address to the nearest page that exists.
3. **The places of the starter stack** that fit the business and are missing.
4. **Pages that AI answers rest on** (`mktg aeo fixes --json`, kind `page`), then pages that already rank for what buyers ask, and name others but not them: Recipe F.
5. **Something worth linking to**, last: own numbers, a free tool (**free-tool-strategy**), a useful answer for a trade site or a local paper.

## The Starter Stack (universal SaaS submission flow)

**Trigger:** "get other sites to link to us", "get listed on good sites", "people do not find us on google maps"

Take the row that fits, and open each site for its rules and fees of today.

| Business | First | Then |
|---|---|---|
| A place people visit | Google Business Profile, [Apple Business](https://business.apple.com), Bing Places (can copy the Google entry, so correct Google first) | The review site people use there (Yelp, Tripadvisor, a booking site), the town's or trade's own list |
| Comes to the customer | Google Business Profile with the area served and the home address hidden | The trade's register, the local review site |
| Online shop | Google Merchant Center (free listings), the review site buyers in that country trust | Gift guides and "best" lists of the category |
| Software | G2, Capterra, AlternativeTo (as an alternative to the ones they are compared with) | Marketplaces of tools it works with, SaaSHub, Product Hunt with **startup-launcher** |
| App | App Store and Google Play pages, finished well | Lists of apps for the exact use |
| One person's service | The directory of the profession, LinkedIn | Partners' pages, podcasts of the niche |

A business that only sells online may not have a Google Business Profile: it is for those who [meet customers in person](https://support.google.com/business/answer/13763036). In a Google name goes the real name only, with no keywords or slogan ([rules](https://support.google.com/business/answer/3038177)). Breaking either can cost the entry.

Three to five finished entries beat thirty thin ones.

### Write each entry

Give the person one block per place, to paste field by field:

```markdown
## <place>: <link to the page where it is made or corrected>
Now: <missing | wrong: old phone | fine>
Name: / Category: / Short text (<limit> characters): / Long text: / Address, phone, hours: / Link:
Photos: <which ones, that they have>
You will need: <account, code by post or phone, proof>  Time: <minutes>  Cost: <0>
```

Take the facts from the site and the brand files. What is missing becomes a question. Check with `mktg lint copy <file> --json`.

### Reviews

Ask every customer the same way, soon after they were served, with the direct link. No gift for a review, no asking only the happy ones, none written by friends or staff: [Google removes them](https://support.google.com/contributionpolicy/answer/7400114), and in the US fake or bought praise can be fined. Answer the bad ones first, short and without a quarrel. You draft, the owner posts.

## Recipe F: Researched Target List

**Trigger:** "who could link to us"

Start from the links and mentions the competitors already have. The [backlink prospector brief](references/personas/backlink-prospector.md) holds the method: which source to use first, how to sort each site, and the format of `.seo/backlink-targets.json`.

- **With subagents:** start one with the full text of the brief, followed by the project folder and the competitors.
- **Without:** follow the brief yourself, one competitor at a time.

Open every page before it goes on the list. Keep it when a buyer would read it, somebody still tends it, and it names others like them.

Then pick five. For each: the page, the person who wrote it, what is wrong or missing in it for its readers, and what they get from you (a correction, a number, a free account to try, a photo). **direct-response-copy** writes the mail. The person reads each before it goes out. One reminder is enough.

## Keep track

`.seo/off-page-status.md`: place, state (to do, sent, live, refused), date, the address of the entry. Open a live entry once to see that name, phone and link are right. `mktg seo links` counts the links again later.

A place that takes the owner's time is a move: `mktg grow propose --input`, with `"source":"seo"` and `"stage":"reach"`. Begun as a gap in the Notebook? End with `mktg notebook done listed --input '{"what":"<what is there now>"}'`.

## What this skill explicitly does NOT do

- **Submit, sign up, pay or send.** The person does, after reading it.
- **Buy links, or swap them in bulk.**
- **Repair the site.** That is **seo-audit**. New pages in number: **seo-content** (Multi-Page SEO Roadmap Mode).

## Honest caveats

- A map entry can bring calls soon after it is checked. Links work slowly. Do not promise a place or a date.
- Most people you write to will not answer. So five good targets, no hundred.
- "Domain authority" and DR are numbers made by tool sellers. Google does not use them.
- If the page does not answer the search, repair it before you look for links.

## Anti-patterns

**Trigger:** "should we buy links"

| Don't | Why |
|---|---|
| Buy links that pass as advice, or join a link network | [Google calls it link spam](https://developers.google.com/search/docs/essentials/spam-policies), and the site can sink or vanish from search. A paid placement marked `rel="sponsored"` is allowed |
| "Link to me and I'll link to you" in bulk, or pages made for partners | Same rule. Two businesses that really recommend each other are no problem |
| Send the entry to hundreds of directories | Low-quality directory links are on Google's spam list, and every entry has to be corrected when something changes |
| One text for fifty writers | They see it at once |
| Post the link in a forum on the first day | It is removed. Help there first |

## Related Skills

- **competitive-intel** writes `brand/competitors.md`. **openseo**: long lists of links, with an account there.
