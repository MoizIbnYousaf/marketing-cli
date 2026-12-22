# Detection snippets

Each file in this folder detects a conversion moment for one specific tool and pushes a dataLayer event. These are the same tested listeners that ship inside the GTM recipes in `../gtm-recipes/detect/`, provided as plain JavaScript for sites that do not use Google Tag Manager.

**Passing a snippet to someone (agents included).** Read the file and hand over its contents verbatim, header and all. The `/*! ... */` block at the top names the event the snippet pushes, which is what everything downstream keys off. Never retype a snippet from memory.

## How to install one

Pick ONE of these, never both:

1. **No GTM** - paste the snippet inside a `<script>` tag in your site's `<head>`, using your website platform's custom code setting.
2. **GTM** - skip this folder entirely and import the matching recipe from `../gtm-recipes/detect/` instead. Same code, 2-click install.

The snippet only detects and announces the conversion. To actually record it somewhere, something must listen for the dataLayer event it pushes. That is either a GTM tag (see `../gtm-recipes/send/`), a hardcoded `gtag()` call wired to the event, or a server-side tracker.

## Canonical event names

These names are load-bearing. The audit routes in SKILL.md check for exactly these strings, and the GTM recipes trigger on exactly these strings. If you rename an event, nothing downstream will fire.

| Tool | Snippet | Moment | dataLayer event |
|---|---|---|---|
| Cal.com | `cal-com.js` | Meeting booked | `calcom_booking_successful` |
| Calendly | `calendly.js` | Meeting booked | `calendly_event_scheduled` |
| Framer Forms | `framer-forms.js` | Form submission | `framer_form_submitted` |
| HubSpot Forms | `hubspot-forms.js` | Form submission | `hubspot_form_submitted` |
| Tally | `tally.js` | Form submission | `tally_form_submitted` |
| Typeform | `typeform.js` | Form submission | `typeform_form_submitted` |
| Webflow Forms | `webflow-forms.js` | Form submission | `webflow_form_submitted` |

Four universal patterns cover the moments no form tool owns:

| Pattern | Snippet | Moment | dataLayer event |
|---|---|---|---|
| Phone call click | `phone-click.js` | Phone call intent | `phone_click` |
| File download | `file-download.js` | File download | `file_download` |
| Thank-you page | `thank-you-page.js` | Confirmation page | `thank_you_page_view` |
| Generic AJAX form | `generic-ajax-form.js` | Form submission | `form_submitted` |

The machine-readable version of this table is `../gtm-recipes/event-map.json`.

## How sure each snippet is

Not every snippet fires on a confirmed success. Some tools expose no success signal, so the snippet arms on a submit or click and either infers success from what the page does next or counts the attempt. Three tiers:

- **Native success event** - the tool itself announces a successful submission (a JS event, callback or postMessage). Validation failures and server-side rejections never fire it.
- **DOM-inferred after submit** - the snippet arms on submit or click, then fires only when the tool's success UI appears (or a confirmation page loads) with no visible error. Strong, but breaks if the tool changes its markup.
- **Submit/click-based best effort** - the snippet fires on the submit or click itself. Server-side rejections, spam blocks and CAPTCHA failures still count. Pair with a thank-you page redirect plus `thank-you-page.js` when accuracy matters.

| Snippet | Signal type | Exact signal |
|---|---|---|
| `cal-com.js` | Native success event | `bookingSuccessfulV2` postMessage with `originator` `CAL`, accepted only from a Cal.com iframe on the page and only from the origin its address starts with (`https://app.cal.com` for Cal.com's inline, popup and floating button embeds, `https://cal.com` for a booking page in a plain iframe); once per booking UID. Reschedules and the deprecated `bookingSuccessful`, which carries the attendee's name and email, never count. A booking that needs the host to confirm fires straight away with `booking_status` `PENDING`. Self-hosted Cal.com is not covered |
| `calendly.js` | Native success event | `calendly.event_scheduled` postMessage with origin `https://calendly.com`, accepted only from a connected `iframe[src^="https://calendly.com/"]` and only when its event and invitee `scheduled_events` URIs name the same event; once per event and invitee pair |
| `framer-forms.js` | DOM-inferred after submit | Framer's own form request: each OK response to a `fetch` POST to `api.framer.com/forms/v1/forms/<id>/submit` fires once (the snippet wraps `window.fetch`, so it must load before the submit); a capture-phase `submit`, or Enter in a valid Framer form, in the previous 60s only supplies `form_name`, left empty when several forms are pending |
| `hubspot-forms.js` | Native success event | for current-editor forms, HubSpot's `hs-form-event:on-submission:success` DOM event, counted only when `HubSpotFormsV4.getFormFromEvent` returns the form and instance the event names, once per HubSpot conversion ID; for legacy-editor forms (v2.js `hbspt.forms.create`), an `hsFormCallback` message with `onFormSubmitted` posted from the page's own window, never `onFormSubmit`, which also fires for submissions that then fail. Pushes `form_id` only. Legacy forms in a cross-origin iframe aren't counted. Submissions HubSpot's bot filter files under Spam still fire HubSpot's success event, so they count |
| `tally.js` | Native success event | `Tally.FormSubmitted` postMessage from `https://tally.so`, accepted only from a loaded `tally.so/embed`, `/r` or `/popup` iframe for the same form ID, with a submission `id` and a `fields` array; once per form and submission ID |
| `typeform.js` | Native success event | `form-submit` postMessage from an https `typeform.com` origin carrying `formId` and `responseId`, accepted only from a Typeform iframe on the page whose `/to/<formId>` address matches; once per form and response ID |
| `webflow-forms.js` | DOM-inferred after submit | submit on a form in `.w-form`, then within 30s `.w-form-done` becomes visible, or Webflow's own form state shows a redirect with `success === true` (checked on jQuery `ajaxComplete`); a newly shown `.w-form-fail` or the timeout cancels, and a resubmit replaces the pending watch |
| `phone-click.js` | Submit/click-based best effort | click on an `a[href^="tel:"]` (call intent, not a completed call) |
| `file-download.js` | Submit/click-based best effort | click on a link to a downloadable file extension |
| `thank-you-page.js` | DOM-inferred after submit | page path starts with a configured confirmation path; a refresh or a back/forward return to it isn't counted again unless `COUNT_EVERY_VIEW` is true |
| `generic-ajax-form.js` | DOM-inferred after submit | a success message appears within 7s of submit with no visible validation error |

**PII note for `phone-click.js`.** It pushes the clicked number (`phone_number`) and the link text (`link_text`) to the dataLayer, and any tag can forward those. That is fine for a business's own published numbers. If a page shows visitor-specific numbers (an account page, a "your rep" number pulled from a CRM), remove those two fields from the push before installing.

## Verifying a snippet works

Open the browser console on the page carrying the form, submit a test entry, and run `window.dataLayer.filter(e => e.event === 'THE_EVENT_NAME')`, substituting the event this snippet pushes (listed above). Do not filter on `includes('submit')`: it silently misses every non-form moment, including bookings, phone clicks, downloads and thank-you pages. The tool's event should appear exactly once per submission. Two installs of the same snippet (pasted in the head AND imported into GTM, for example) share one guard, so they don't double fire. A double entry has a few possible causes, such as two detectors under different names, the tool sending the same success message twice, or a separate listener for the same form. If two detectors are listening, remove one.

The same detectors also ship, under different names, in the ConversionKit toolkit this skill adapts. Install them from one source only, or a site running both can count conversions twice.

---

*The detection snippets and GTM recipes in this skill are adapted from the open-source [ConversionKit conversion-tracking toolkit](https://github.com/ConversionKit/conversion-tracking) (MIT), contributed to coreyhaines31/marketingskills under the same MIT license with neutral naming.*
