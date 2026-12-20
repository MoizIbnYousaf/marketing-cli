# Google Ads

Setup and diagnostic reference for Google Ads website conversions, call conversions, Enhanced Conversions, and the `gclid` click-ID chain.

## Part A: Website Setup from Zero

Prerequisites: Google Ads access (user drives account UI), the tool key from `../assets/gtm-recipes/event-map.json`, and whether a `GTM-` container exists (never run GTM and raw `gtag.js` for the same conversion). Pre-check page source for existing `AW-` IDs or `gtag('event', 'conversion'` to avoid duplicates.

### Path A: With Google Tag Manager (Recommended)
1. **Create action:** Goals > Conversions > Summary > `+ Create conversion action` > Website (skip "Automatically without code"; add manually). Category: `Submit lead form` (or `Book appointment`). Count: **One** for leads. Save (starts `Unverified`).
2. **Read IDs:** Open the action > Tag setup > Use Google Tag Manager. Collect **Conversion ID** (digits after `AW-`) and **Conversion Label**.
3. **Build import file:**
   ```bash
   python3 ../scripts/build_recipe.py --tool {tool} --send google-ads --conversion-id {id} --conversion-label {label} -o import-me.json
   ```
4. **Import safely:** GTM > Admin > Import Container > Existing workspace > **Merge** > Rename conflicts. Confirm ~3 tags + 1 trigger added and **zero deletions**. Keep only one Conversion Linker tag if one already existed.
5. **Preview, test, publish:** Tag Assistant should show the detection event once per submit and the Google Ads Conversion tag firing. Publish only after approval.

### Path B: Without GTM (`gtag.js`)
1. Create the conversion action and read ID + Label (same as Path A).
2. Paste `../assets/snippets/{tool}.js` inside `<script>` in `<head>`. Verify `window.dataLayer.filter(e => e.event)` shows the canonical event once on submit.
3. Add the base Google tag (`AW-XXXXXXXXX`) plus a `dataLayer.push` listener firing `gtag('event', 'conversion', {'send_to': 'AW-XXXXXXXXX/YYYYYYYYYYY'})` when `obj.event === 'TOOL_EVENT_NAME'`.
4. Confirm a network request to `googleadservices.com/pagead/conversion/` or `google.com/pagead/1p-conversion/` with the right ID and label.

### Auto-Tagging and Enhanced Conversions
- **Auto-tagging (mandatory):** Admin > Account settings > Auto-tagging = **On**. Without it, `?gclid=` is missing and click attribution/offline imports fail.
- **Enhanced Conversions (free browser-side next step):** Enable on the conversion action and pass normalized user-provided data (`em`/`pn`) via GTM or `gtag`. Browser-side EC still loses 10 to 30% to blockers/ITP; see `server-side.md` for backend sends.

### Verification Order
1. **Tag Assistant** confirms tag execution on the real event.
2. **Status column** transitions `Unverified` (normal up to 48h) -> `Recording conversions` or `No recent conversions` (healthy, quiet).
3. **Real ad click test:** Direct test submits verify tag firing only; website conversions count only after an ad click.
4. **3-day lag rule:** Never judge reporting windows ending less than 3 days ago.
5. **Duplicate scan:** Confirm exactly one **Primary** action per real-world event (demote duplicate GA4 imports to **Secondary**).

## Part B: Phone Call Conversions

| Option | Measures | Cost & scope | When to use |
|---|---|---|---|
| `tel:` click (`phone-click.js`) | Tap/click intent (NOT answered calls) | Free, all countries | Baseline or **Secondary** signal only |
| **Calls from ads** | Calls from call/location assets >= min length | Free, eligible countries, Google only | Always enable with call/location assets |
| **Website call conversions** | Calls to swapped Google forwarding number >= min length | Free, eligible countries, plain-text numbers | Default free answered-call path for Google-only traffic |
| **Third-party DNI** (CallRail, CTM, Invoca, WhatConverts) | Answered calls, recordings, multi-channel attribution | Paid monthly + usage | Cross-channel attribution, recordings, unsupported countries |
| **Offline import** | Qualified/booked calls from CRM or call log | $0 via Google Data Manager API (or paid sync) | Optimize bidding on booked/qualified calls |

Rules:
- Never run two DNI/number-swap scripts on the same displayed phone number.
- Demote or remove `tel:` click actions once real answered-call tracking goes live.
- **Calls from ads setup:** Admin > Account settings > Call reporting = **On**; Goals > Conversions > Summary > Calls from ads, Count: **One**, Call length: **60s** default (tune 30s to 120s to match real bookings).
- **Website call setup:** Create `Calls from website visits` action, attach a call asset, capture Conversion ID, Label, and exact displayed phone string. In GTM use **Google Ads Calls from Website Conversion** tag (All Pages + Conversion Linker). Without GTM, add `gtag('config', 'AW-ID/LABEL', {'phone_conversion_number': '1-650-555-5555'})`. On mobile `tel:` links, update the `href` via `phone_conversion_callback` too.
- **Force test:** Open `https://example.com/contact#google-wcc-debug` in incognito (ad blockers off) and click **Force**; confirm every displayed instance and `tel:` href swaps.

## Part C: Diagnostic Reference

### Conversion Action Statuses (Goals > Conversions > Summary)

| Status | Meaning |
|---|---|
| **Unverified** | Never seen firing. Normal up to 48h; persistent = missing tag, wrong ID/label, or unreachable page |
| **Recording conversions** | Healthy, recorded in last 7 days |
| **No recent conversions** | Tag detected, 0 conversions in 7 days (low volume/no sales, not necessarily broken) |
| **Tag inactive / Inactive** | No tag seen and 0 conversions in 7 days; correlate **last detected date** with deploys |
| **Needs attention** | Active with errors (often Enhanced Conversions data quality) |
| **Misconfigured** | Stopped recording entirely due to setup error (urgent, distinct from Unverified) |
| **Awaiting conversions** | New (<48h), paused campaigns, or very low traffic |
| **Removed** | Disabled or manually deleted/archived; ask before recreating |

Other surfaces: Tag Diagnostics (`excellent/good/needs attention/urgent`), separate EC reports (web tag, web API, leads), `Maintain your Google tag` redirect warning, `Segment > Conversions > Conversion action` (catches double counting), and `by conv. time` columns.

### Tag Anatomy & `gclid` Lifecycle
- IDs: `AW-` (Google Ads), `G-` (GA4), `GTM-` (container), `DC-` (Floodlight).
- Network proof: `googleadservices.com/pagead/conversion/{ID}/?...label={LABEL}` or `google.com/pagead/1p-conversion/...` / `.../ccm/collect`. Check `gcs` (`G111` granted, `G100` denied/modeled only) and `gcd` (Consent Mode v2).
- `gclid` chain: (1) auto-tagging appends `?gclid=` (`gbraid`/`wbraid` on iOS/privacy); (2) must survive all redirects; (3) Conversion Linker/Google tag stores `_gcl_aw` (`_gcl_gb`, `_gcl_dc`) on **All Pages** before conversion tags; (4) event ping reads cookie; (5) Google retains `gclid` 90 days (conversion window default 30d).
- Test: `curl -IL "https://landingpage?gclid=TEST123"` -> check `_gcl_aw` cookie -> submit -> verify ping + `gcs`.

### Failure Catalog (A to H)

- **A. Missing / never firing:** `A1` not installed on landing/thank-you; `A2` removed during redesign/deploy; `A3` GTM changes unpublished; `A4` wrong ID/label; `A5` wrong account/MCC; `A6` Rocket Loader / JS delay / CSP blocking.
- **B. Moment missed:** `B1` GTM Form Submission fails on AJAX forms; `B2` cross-origin iframe (Typeform, Calendly, HubSpot) hides submission and `_gcl_aw` (use postMessage, redirect, or hidden gclid + server import); `B3` redirect kills ping in flight; `B4` thank-you URL changed; `B5` inline success without thank-you page; `B6` overcounting (duplicate gtag+GTM, thank-you reload with Count=Every, Ads tag + GA4 import both Primary).
- **C. Click ID chain broken:** `C1` auto-tagging off; `C2` redirects strip `?gclid=`; `C3` Conversion Linker missing; `C4` cross-domain cookie loss; `C5` script mutates/lowercases `gclid`; `C6` direct test without an ad click (false alarm).
- **D. Consent & privacy:** `D1` Consent Mode v2 stuck `gcs=G100` in EEA/UK; `D2` modeling gaps (use `url_passthrough: true`); `D3` 10 to 30% baseline blocker/ITP loss.
- **E. Account settings:** `E1` Primary vs Secondary mistake; `E2` lag/window misread (wait 3 days); `E3` Count Every instead of One for leads; `E4` campaign custom goal excludes the action.
- **F. GA4 imports:** `F1` not marked key event / unlinked / forward-only; `F2` 10 to 30% GA4 vs Ads divergence is normal (pick one Primary source of truth).
- **G. Offline / EC:** `G1` upload errors (90d expiry, <6h too recent, timezone, malformed gclid, unhashed/non-E.164/non-lowercase user data); `G2` gclid not captured from `_gcl_aw` into CRM hidden field; `G3` EC web missing `user_data`; `G4` EC for leads terms/source/normalization errors; `G5` Lead form assets stay in Ads 30 days without CRM webhook.
- **H. Phone calls:** `H1` format mismatch, split HTML tags, or SVG/image number prevents swap (`#google-wcc-debug` Force test); `H2` competing third-party DNI script; `H3` call-length threshold mismatched; `H4` missing `gclid` / Linker; `H5` `tel:` click mistaken for answered call or both Primary; `H6` Call reporting off / ineligible country / goal excluded; `H7` Consent Mode denial or SPA lazy route missing History Change re-fire.

### Ranked Prevalence & Audit Order
Top causes: (1) trigger misses real form flow (B1/B2/B4); (2) removed/unpublished tag (A2/A3); (3) Primary/Secondary misread (E1); (4) Consent Mode (D1); (5) broken `gclid` chain (C1-C3); (6) wrong ID/label/account (A4/A5); (7) GA4 mismatch panic (F1/F2); (8) lag misread (E2); (9) duplicates (B6); (10) offline/EC errors (G1-G4).

Audit order: account surfaces first -> date correlation with deploys/CMP -> page source & duplicate check -> live `?gclid=TEST` + Tag Assistant walkthrough -> GA4/CRM/EC back-end -> only then conclude "campaign isn't converting."
