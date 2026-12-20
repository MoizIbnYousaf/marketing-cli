# Setup, Delivery Path, and Audit Flow

Detailed procedures split from `SKILL.md` so the entry file stays compact.

## Setup Flow

### Step 1. Pin the three facts
Do recon first (`brand/stack.md`, fetched page source, existing tags, GTM container, form/cart handlers) and ask one batched question covering whatever remains. Always ask whether anything already sends conversions server-side or via a native integration (Meta CAPI, Shopify native channel, server-side GTM, offline uploads, Zapier). If tags already exist, run audit thinking before adding anything.

### Step 2. Work out how the moment signals success
- **Lead gen:** Look up the tool in `conversion-moments.md` and hook its real confirmed-success signal (DOM event, postMessage, callback, redirect). For custom forms, read the submit handler. For backend-only events (account created, API lead), send from the server (`server-side.md`).
- **Ecommerce:** Use the store platform's confirmed-order record (Shopify web pixels/native channel, WooCommerce server-side hooks). See `ecommerce-platforms.md`.
- **Push back on anti-patterns:** Never set button clicks or pricing-page views as Primary conversions. Keep soft signals Secondary. Set lead forms to count **One**, not **Every**.
- **Structural ceilings:** Cross-origin iframes (lead details locked inside), third-party checkout domains, and backend-only moments need webhooks, native integrations, or server-side sends.

### Step 3. Choose the delivery path
1. **Native integration first:** Free and vendor-maintained (e.g. Shopify Google/Meta channels). Name gaps it misses and avoid adding a second sender when the platform warns against duplicates.
2. **Browser-side (free, baseline):** Pixel or GTM tags. Expect 10 to 30% loss depending on audience (ad blockers, Safari ITP, cross-device). Enable free hashed-identity matching first: Google Enhanced Conversions for web, Meta advanced matching, TikTok `ttq.identify`. Visitors who decline consent are excluded everywhere; never frame consent as recoverable loss.
3. **Server-side:** Recovers blocker/cookie losses and carries click IDs and hashed identity reliably. Options span direct API sends, self-hosted sGTM, and managed tools. Compare options, prices, observability, and setup effort in `server-side.md`.

### Step 4. Build it
Use `google-ads.md`, `meta.md`, `other-platforms.md`, and `browser-side.md`. For GTM builds on the 11 bundled lead-gen/universal tools, generate one importable file:

```bash
python3 scripts/build_recipe.py --tool {tool} --send {platform} --{ids}
```

Import with **MERGE** (never Overwrite) and inspect the diff in Preview. Keep `ad_storage` / `analytics_storage` consent guards intact for EEA/UK/regulated regions (`assets/gtm-recipes/README.md`).

### Step 5. Verify and Hand Over
- Verify browser side as **observed** (dataLayer event fires once, Tag Assistant fires, network ping leaves page).
- Hand the user a named destination check for inaccessible ad accounts (GA4 DebugView, Meta Test Events, Google Ads Status column after 48h). Record their reply as **reported**.
- Use a searchable test email marker; never send real personal data. Note that synthetic click IDs test transport only, not attribution.
- Close with built artifacts, IDs, event names, 5-minute re-verification steps, expected loss band, likely future breakages, and explicit status (`built`, `installed`, `firing confirmed`, `arrival confirmed`, or `arrival pending`).

## Audit Flow & Verdict Rules

Order of evidence: static recon of page and published container, classify the conversion moment, walk the click ID chain, then guided account checks. Full scoring and report template live in `audit-playbook.md`. Every check resolves to `pass`, `fail`, `unknown`, or `not applicable` (`unknown` reduces coverage, never health).

- **Normal, not broken:** 10 to 30% divergence between GA4 and Google Ads (click date vs event date, attribution windows, modeling). See `discrepancies.md`.
- **Worth investigating:** Gaps above ~40%, direction flips, sudden breaks in a stable gap, or any platform reading exactly zero.
- **Recent data lies:** Conversions post against click dates and lag up to 72 hours; never judge the last 3 days.
- **Absence of a browser tag is not absence of tracking:** Server-side, CAPI, native integrations, and offline imports leave no HTML trace.
- **Scope static conclusions:** From HTML and a published container, say "no fault visible", never "provably working".
- **Platform calendar:** Shopify removed Additional Scripts on Thank you / Order status pages for remaining stores on 26 August 2026 (Plus moved 28 August 2025; storefront script tags follow 1 March 2027). WooCommerce Blocks checkout skips classic PHP hooks (`ecommerce-platforms.md`).

## Choosing Tools Neutrality Test

Every tool named in references appears beside real alternatives with honest cost and effort, free/native path first. No vendor is a paid placement.
