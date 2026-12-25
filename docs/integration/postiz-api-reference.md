# Postiz API reference

What the Postiz adapter relies on: the routes it calls, the body it sends, and
what it does with each answer. The code is `blood/core/roads/postiz*.blood`,
called from `blood/mktg/publish.blood` via `blood/core/roads/publishing.blood`,
and its comments point to the section numbers here. Checked against postiz-app
`v2.26.4`, the release in `catalogs-manifest.json`.

---

## 0. Scope

An item without `metadata.publish_at` becomes a **draft** (`status: "draft-external"`).
An item with `metadata.publish_at` is created as `type: "schedule"` or `type: "now"` (`status: "sent"`), and
`mktg publish --adapter postiz --cancel <post-id>` takes a scheduled one back. §4.2 is the request both
share; §10 is what scheduling and cancelling add. Media works for drafts and for scheduled posts.

The adapter never links `@postiz/node`: it is AGPL-3.0 and may not appear in
`package.json` (§8).

---

## 1. Endpoints We Use

The adapter calls **two required endpoints** (`GET /integrations`, `POST /posts`), **two optional media upload endpoints** (`/upload`, `/upload-from-url`, implemented in `blood/core/roads/postiz.blood`), and, only for scheduled posts, `GET /find-slot/:id`, `GET /posts` and `DELETE /posts/:id` (§10). Every claim below cites postiz-app
`main` via `raw.githubusercontent.com` with file:line, aligned with the pinned `v2.26.4` catalog release.

### 1.1 `GET /public/v1/integrations`, always

Resolves agent-friendly platform names (`"linkedin"`, `"bluesky"`, …) to
postiz's DB primary-key `id`s.

| Property | Value |
|---|---|
| Full URL | `${POSTIZ_API_BASE}/public/v1/integrations` |
| Method | `GET` |
| Request headers | `Authorization: ${POSTIZ_API_KEY}` (bare, no Bearer) |
| Request body | *(none)* |
| Response (200) | `Integration[]` (see type below) |
| Status codes we handle | `200`, `401`, `5xx`, network error |
| Source | `apps/backend/src/public-api/routes/v1/public.integrations.controller.ts:176-195`, https://raw.githubusercontent.com/gitroomhq/postiz-app/main/apps/backend/src/public-api/routes/v1/public.integrations.controller.ts |

```ts
type Integration = {
  id: string;                           // postiz DB PK, required for POST /posts
  name: string;                         // display name
  identifier: string;                   // provider key: "linkedin", "bluesky", "reddit", "mastodon", "threads", "x", …
  picture: string;                      // URL
  disabled: boolean;                    // true ⇒ reauth needed; adapter must refuse to post to disabled integrations
  profile: string;                      // handle / username
  customer?: { id: string; name: string };
};

type ListIntegrationsResponse = Integration[];
```

### 1.2 `POST /public/v1/posts`, always

Creates a draft, a scheduled post or one that goes out now. For a draft
Postiz does not check the per-provider `settings`
(`ValidateIf((o) => o.type !== 'draft')` at `create.post.dto.ts:60`); for the
other two it requires them (§10.2).

| Property | Value |
|---|---|
| Full URL | `${POSTIZ_API_BASE}/public/v1/posts` |
| Method | `POST` |
| Request headers | `Authorization: ${POSTIZ_API_KEY}`, `Content-Type: application/json` |
| Request body | `CreatePostDto` (see §4) |
| Response (200/201) | `[{ postId, integration }]`, one per channel, with no state. A draft ignores it. A scheduled post needs every `postId`: without one the item is unconfirmed (§10.3). |
| Status codes we handle | `200`/`201`, `400`, `401`, `403`, `429`, `5xx`, network error |
| Rate-limited | **Yes, per hour, and only this route.** Postiz's public pages give two numbers: 90 (100 on the cloud) in the introduction, 30 in the endpoint list. Self-hosts set `API_LIMIT`. |
| Source (controller) | `public.integrations.controller.ts:137-151`, same URL as §1.1 |
| Source (DTO) | `libraries/nestjs-libraries/src/dtos/posts/create.post.dto.ts`, https://raw.githubusercontent.com/gitroomhq/postiz-app/main/libraries/nestjs-libraries/src/dtos/posts/create.post.dto.ts |
| Source (rate limit) | `apps/backend/src/app.module.ts:35-50` + `libraries/nestjs-libraries/src/throttler/throttler.provider.ts:7-14` |

For a draft the adapter validates only `res.ok` and treats the body as opaque.

### 1.3 `POST /public/v1/upload`, for media

Uploads a local image/video attachment. The returned media record is attached
to `CreatePostDto.posts[i].value[j].image`.

| Property | Value |
|---|---|
| Full URL | `${POSTIZ_API_BASE}/public/v1/upload` |
| Method | `POST` |
| Request headers | `Authorization: ${POSTIZ_API_KEY}` (no `Content-Type`: the runtime sets `multipart/form-data` boundary) |
| Request body | `FormData` with single field `file`; MIME must be in `{image/jpeg, image/png, image/gif, image/webp, image/avif, image/bmp, image/tiff, video/mp4}` |
| Response (200) | `{ id, path, name, ... }`, a `MediaService.saveFile` record. `id` is used as `MediaDto.id` in `CreatePostDto.posts[i].value[j].image`. |
| Status codes we handle | `200`, `400` (unsupported MIME), `401`, `5xx`, network error |
| Source | `public.integrations.controller.ts:71-82` |

### 1.3b `POST /public/v1/upload-from-url`, for media

Uploads a public URL through Postiz's own SSRF-safe fetch path. The request
body is `{ "url": "https://..." }`; the response is the same media record
shape as `/upload`.

### 1.4 `GET /public/v1/find-slot/:id`, for `publish_at: "next-free-slot"`

Returns the next free datetime of one channel. Called on a confirmed run, after
the uploads and before the create.

| Property | Value |
|---|---|
| Full URL | `${POSTIZ_API_BASE}/public/v1/find-slot/${integrationId}` |
| Method | `GET` |
| Request headers | `Authorization: ${POSTIZ_API_KEY}` |
| Request body | *(none)* |
| Response (200) | `{ date: string }`, ISO 8601 |
| Status codes we handle | `200`, `401`, `5xx`, network error |
| Source | `public.integrations.controller.ts:119-125` |

### 1.5 Endpoints we do NOT call

Every other `/public/v1/*` route
(`/is-connected`, `/social/:integration`, `/notifications`, `/generate-video`,
`/video/function`, `/integrations/:id` DELETE, `/integration-settings/:id`,
`/posts/:id/missing`, `/posts/:id/status` PUT, `/posts/:id/release-id` PUT,
`/analytics/:integration`, `/analytics/post/:postId`,
`/integration-trigger/:id`) is out of scope for this document.

---

## 2. HTTP client (`blood/core/roads/postiz_client.blood`)

One helper over `core.calls.Ask` (`blood/core/roads/postiz_client.blood`) makes every request.

- `POSTIZ_API_BASE` defaults to `https://api.postiz.com`. For a self-hosted
  address without `/api`, a `GET` also tries `<base>/api`; a create goes only
  to the base that answered that `GET`.
- Without `POSTIZ_API_KEY` it returns `auth-missing` and sends nothing.
- The `Authorization` header is the bare key, with no `Bearer`: Postiz reads it
  as it is (`public.auth.middleware.ts:16-20`).
- It returns typed errors and never throws, and it never retries.
- An upload sends `FormData` and leaves `Content-Type` to the runtime.

---

## 3. The run

1. A confirmed run takes the campaign lock (§5.5) and reads the marker (§5).
2. `GET /integrations` gives the connected channels. If it fails, every item fails and nothing is sent.
3. For each item, `blood/core/roads/postiz_plan.blood` finds its channels, refusing unknown and
   disabled ones, and works out the settings.
4. A dry run stops there and says what it would do.
5. Otherwise the media is uploaded, the item is recorded as pending, and
   `POST /posts` is sent. The answer decides what the marker keeps (§5.3, §10.3).
6. A rate limit, a refused key or a missing subscription stops the run: the items left are `skipped`.

---

## 4. `CreatePostDto` Mapping

`item.metadata` (parsed by `blood/core/roads/publishing.blood`) asks for less
than Postiz's body holds. The adapter fills in the rest.

### 4.1 Input (mktg side)

```ts
type PublishItemMetadataForPostiz = {
  // One of these two, never both.
  providers?: readonly string[];  // postiz identifiers ("linkedin-page") or a channel's own id
  platforms?: readonly string[];  // networks ("linkedin"): the one connected channel that fits
  publish_at?: string;            // "now" | "next-free-slot" | ISO 8601 with a zone. Missing: a draft
  settings?: Record<string, Record<string, unknown>>; // per platform, passed through (§10.2)
  title?: string;                 // where the platform shows one, such as YouTube
  mediaPaths?: readonly string[]; // files inside the project
  mediaUrls?: readonly string[];  // public URLs
};
```

### 4.2 Output (postiz DTO)

`blood/core/roads/postiz_plan.blood` builds the body. This is Postiz's own type
(`libraries/nestjs-libraries/src/dtos/posts/create.post.dto.ts`):

```ts
type CreatePostDto = {
  type: "draft" | "schedule" | "now" | "update";
  order?: string;
  shortLink: boolean;                       // required; we send false
  inter?: number;
  date: string;                             // ISO 8601, required for a draft too
  tags: Array<{ value: string; label: string }>;  // required; we send []
  posts: Array<{
    type?: string;
    integration: { id: string };
    value: Array<{
      content: string;
      id?: string;
      delay?: number;
      image: Array<{ id: string; path?: string; [k: string]: unknown }>;   // MediaDto
    }>;
    group?: string;
    settings?: Record<string, unknown>;     // required UNLESS type === 'draft'
  }>;
};
```

### 4.3 `ValidContent` validator

`PostContent.content` passes through Postiz's `ValidContent`
(`create.post.dto.ts:26`). The adapter sends the text as it is, and Postiz
answers 400 when it refuses it.

### 4.4 What we deliberately do NOT emit

| Field | Why |
|---|---|
| `posts[i].settings` on a draft | Not required for drafts. Sent only when the caller passed `metadata.settings` for that channel. |
| `posts[i].value[j].image` (unattached) | Emitted as `[]` when no media is attached; populated via `blood/core/roads/postiz.blood` (`POST /public/v1/upload` or `/upload-from-url`) when media is supplied. |
| `posts[i].value[j].id`, `delay` | Both optional; not relevant for draft creation. |
| `posts[i].group`, `posts[i].type` | Optional; draft doesn't need grouping. |
| Top-level `order`, `inter` | Both optional and scheduling-related. |
| `tags` (populated) | No mktg field for them. An empty array is valid. |

---

## 5. Idempotency Design

Postiz has **no idempotency key** and **no webhooks**, so a retry posts twice
unless the adapter remembers what it sent.

The state file is `<cwd>/.mktg/publish/<campaign>-postiz.json`. One file
per campaign per catalog.

### 5.1 Schema

`core.book.Entry` in `blood/core/roads/book.blood`, which Typefully shares:

```ts
type SentMarker = {
  version: 1;
  campaign: string;
  catalog: "postiz";
  sent: Record<string /* hashKey */, SentEntry>;
};

type SentEntry = {
  postedAt: string;                         // ISO 8601
  providers: readonly string[];             // the mktg-side identifiers used (redundant, helps humans audit the file)
  state?: "pending";                        // written before the create; removed when Postiz accepts it
  // Scheduled posts only:
  publishAt?: string;                       // "now" or the UTC time that was sent
  remoteIds?: readonly string[];            // the posts Postiz created
  channels?: readonly string[];             // the channel ids they went to
  cancelledAt?: string;                     // taken back with --cancel; the item may be sent again
};
```

Canonical example:

```json
{
  "version": 1,
  "campaign": "q2-launch",
  "catalog": "postiz",
  "sent": {
    "a3f1...c4": { "postedAt": "2026-04-15T14:22:03.001Z", "providers": ["linkedin", "bluesky"] },
    "b87e...09": { "postedAt": "2026-04-15T14:22:05.442Z", "providers": ["reddit"] }
  }
}
```

### 5.2 Hash key

`core.book.key` (`blood/core/roads/book.blood`) hashes the campaign, the exact
text and the sorted channel ids, so the order of the platforms does not matter.

A scheduled item adds one more field to the key, so a draft and a scheduled
post of the same words are two entries. Each is looked for before the other is
made: words that Postiz has as a draft are not scheduled as a second post, and
the other way round. The time is not in the key: the same item for another time
is refused, because sending it would post it twice.

To send the same words again on purpose, use another campaign name.

The key holds the channel's id, not its platform name: a channel that was
disconnected and connected again is a new channel.

### 5.3 Write-before-send semantics

- A dry run (`confirm === false`) takes no lock and never writes, rewrites
  or archives the marker. It reads it, so an already-sent item previews as a
  skip and a pending or corrupt marker fails the item as it would on
  `--confirm`.
- A confirmed run takes the campaign lock (§5.5), then reads the marker once,
  before the `/integrations` call.
- Before each `POST /posts`, the item is written to the marker as
  `state: "pending"`, atomically (a temp file unique to the process, then
  `rename`). If that write fails, the request is not sent: the item fails and
  the rest of the run hard-stops, because an unrecorded create could not be
  skipped on the next run.
- When Postiz accepts the item, the entry is rewritten without `state`
  (accepted and recorded) before the next request. If that write fails, the
  item is still `draft-external` and its detail says so; the pending entry
  stays, so a re-run reports it unconfirmed rather than sending it again.
- When Postiz rejects the item (4xx/5xx), the pending entry is removed again.
  A marker this run created that would be left empty is deleted, so a run in
  which no item was accepted leaves no marker.
- When Postiz answers 2xx with a body that is not JSON, the post was most
  likely created: the item fails as not confirmed, asks to check Postiz before
  sending again, and its entry stays pending.
- A resumed run skips accepted entries and reports a pending entry as a
  failed item, "Unconfirmed: … check Postiz before re-sending", with the
  marker path and the entry key to delete to send it again. A run killed
  while a request is in flight therefore never creates that item twice; the
  cost is one item the user has to check by hand.
- For a draft, network errors are treated as a rejection (the pending entry
  is removed). A timeout after the request reached Postiz can still duplicate
  that one draft on a re-run. A scheduled post is stricter: see §10.3.

### 5.4 Corruption handling

If the marker file cannot be read or parsed, or has the wrong shape,
`readSentMarker` reports `state: "corrupt"` and changes nothing. The adapter
then fails every item, in a dry run and a confirmed run, with a detail that
names the file: a corrupt marker may record posts Postiz already created, and
starting from an empty marker would create them all again. The file is left
in place for the user to inspect and move aside (which then re-sends every
item). 
### 5.5 One run per campaign

A confirmed run holds `<marker>.lock`, created with `O_EXCL` and holding the
process id, for its whole length. A second confirmed run on the same
campaign fails every item ("Another mktg publish run … is sending this
campaign") and sends nothing. A lock whose process no longer exists (a run
that was killed) is taken over. Directories created only for the lock are
removed again when the run sends nothing.

---

## 6. Errors

`blood/core/roads/postiz_client.blood` turns each HTTP error into the one line that
goes into `results[i].detail` and `errors[]`. `mktg publish` then exits 4 with
the whole result. `--list-integrations` has no items to report on, so it
returns an error itself: `POSTIZ_AUTH` (exit 3) for a missing or refused key
or subscription, `POSTIZ_NETWORK` (exit 5) for a rate limit, a 5xx or no
answer, and `POSTIZ_BAD_REQUEST` (exit 2) for the rest.

---

## 7. Rate-Limit Handling

Postiz throttles only `POST /public/v1/posts`, per hour (§1.2 has the two
numbers its pages give), storage in Redis (`ThrottlerModule` at `app.module.ts:35-50`,
gated by `ThrottlerBehindProxyGuard` at
`libraries/nestjs-libraries/src/throttler/throttler.provider.ts:7-14`).
Self-host raises the limit with `API_LIMIT`.

### 7.1 Detection

`postizFetch` already surfaces 429 as `{ kind: "rate-limited",
retryAfterSeconds: number | null, msg: string }`. The `Retry-After`
header may be seconds (integer) or an HTTP-date (per RFC 7231 §7.1.3);
the helper only parses the integer form. Non-integer values
(`"Wed, 21 Oct 2015 07:28:00 GMT"`) become `null`: the caller
knows it is rate-limited, but not how long to wait.

### 7.2 What the adapter does

It never retries a 429, because waiting would block the terminal. The item is
`failed`, every item after it is `skipped`, and the detail says how long to
wait when Postiz said so. Larger campaigns go out over several runs.

---

## 8. License firewall

`@postiz/node` never appears in `package.json` or in any Blood or JS source. The adapter communicates solely over HTTP via `core.calls.Ask` (`blood/core/roads/postiz_client.blood`, tested in `blood/core/roads/postiz_tests.blood`).

---

## 9. Not done

### 9.1 Settings from the channel's own schema

Scheduling uses the platform defaults in `blood/core/roads/postiz_plan.blood` and what the caller passes.
`GET /public/v1/integration-settings/:id` returns the schema of one connected
channel, which would also cover platforms the table does not know.

### 9.2 Choices for Reddit, Pinterest, Discord and Slack in Studio

The adapter takes a subreddit, a board or a channel in `metadata.settings`.
Studio has no place to choose one yet, so those posts fail there with a
sentence that says what is missing.

### 9.3 Did it land?

Postiz has no outbound webhooks on the public API. mktg looks once, right
after the create (§10.3), and again on `--cancel`. Nothing checks at the
scheduled time whether the post went out.

### 9.4 Analytics

`GET /public/v1/analytics/post/:postId?date=…` (`public.integrations.controller.ts:340-347`)
returns numbers per post. Nothing calls it.

---

## 10. Scheduling and Cancelling

Facts in this section come from Postiz's public documentation
(https://docs.postiz.com/llms.txt lists the pages: `posts/create`,
`posts/list`, `posts/delete`, `integrations/list`, `find-slot`, and one page
per provider), read in December 2026. Unit tests run against an injected
Blood `core.calls.Calls` stand-in (`blood/core/roads/postiz_tests.blood` and
`blood/core/roads/roads_tests.blood`), never the live service.

### 10.1 The request

`metadata.publish_at` follows the same rules as Typefully's
(`blood/core/roads/postiz_plan.blood`): `"now"`, `"next-free-slot"` or an ISO 8601
time with a zone. Missing, `null` or `""` is a draft. The body is the one in
§4.2 with three differences:

| Field | Value |
|---|---|
| `type` | `"schedule"`, or `"now"` |
| `date` | the time in UTC; for `next-free-slot`, what `/find-slot/:id` answers (one channel per item) |
| `posts[i].settings` | `{ __type: <identifier>, ... }` (§10.2) |

A time that has passed is refused: the pages do not say what Postiz does with one.

**Which channel.** `metadata.platforms` names networks and takes the one
enabled channel that fits: `linkedin` fits `linkedin` and `linkedin-page`,
`instagram` fits `instagram` and `instagram-standalone`, `tiktok` fits
`tiktok` and `tiktok-business`. When several fit, the item is refused and
they are named. `metadata.providers` names an exact identifier or a channel
id; several accounts with one identifier are refused too when scheduling. (A
draft keeps taking the account listed last.)

### 10.2 Settings

The caller's `metadata.settings.<platform>` always wins. A name that is not
one of the item's platforms is refused. What is left is filled in only where
an ordinary public post has one obvious answer:

| Platform | Filled in |
|---|---|
| X | `who_can_reply_post: "everyone"` |
| Instagram | `post_type: "post"`; needs a picture or a video |
| YouTube | `type: "public"`, `title` from `metadata.title` (2 to 100 characters); needs exactly one MP4 |
| TikTok | `privacy_level: "PUBLIC_TO_EVERYONE"`, `content_posting_method: "DIRECT_POST"`, `comment: true`, `duet`, `stitch` and both promotional-content switches `false`, `autoAddMusic: "no"`; needs a picture or a video |
| LinkedIn, Facebook, Threads, Bluesky, Mastodon, Telegram and others with no required setting | `__type` only |
| Dribbble, Dev.to | `title` from `metadata.title` |

Promotional content on TikTok must be declared: set `brand_organic_toggle` or
`brand_content_toggle` in `metadata.settings.tiktok`. What only a person can
choose is asked for and nothing is sent: the subreddit (Reddit, Lemmy), the
board (Pinterest), the channel (Discord, Slack), the subtitle (Medium), the
tags (Hashnode), the post type (WordPress), the subject, preview and list
(Listmonk), and everything on a platform the table does not know. The dry run
does all of these checks and lists what it filled in.

### 10.3 What the answer means

A post that goes out twice cannot be repaired, so only a clear 4xx (not 408)
counts as "not sent". A lost connection, a timeout, a 408, a 5xx, a body that
is not JSON or an answer without every `postId` leaves the entry pending: the
item is `failed` with "not confirmed. Check Postiz before re-sending", and a
re-run does not send it.

After an accepted create the adapter reads `GET /posts` for the days around
the date:

| State in Postiz | Item status |
|---|---|
| `QUEUE` | `sent`, `postType: "schedule"`, `remoteId` = the first post id |
| `PUBLISHED` | `sent`, "Published on Postiz to ..." |
| `DRAFT` | `draft-external`: it is not scheduled |
| `ERROR` | `failed` with Postiz's reason |
| not listed, or the list failed | `sent`, and the detail says the calendar did not show it |

### 10.4 `--cancel <post-id>`

`mktg publish --adapter postiz --cancel <post-id> [--confirm]` returns
`{ adapter, postId, status, detail, dryRun }`. `status` is `cancelled`,
`skipped` (a dry run that found nothing in the way) or `failed` (exit 4 with
the same data).

`DELETE /posts/:id` removes a post from Postiz, not from the platform, and it
answers 404, or 500 for a known issue, when the post is gone. So the adapter:

1. finds the post in `.mktg/publish/*-postiz.json` and refuses an id it did
   not schedule from this project;
2. reads its state, near its date and then from last month to next year, and
   refuses when it is out, in error, or due within 30 seconds;
3. deletes it. A clear 4xx is a refusal. After an unclear answer it looks
   again: the post is cancelled only if Postiz does not list it;
4. records `cancelledAt`.

A post that Postiz does not list counts as gone only while its time is ahead
and the connected account still has the channel it was scheduled on.
