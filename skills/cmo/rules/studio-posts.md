# The CMO in Studio

One agent at a time is the CMO, from any app, and the work stays when the agent changes. You write posts and move them along. The person approves, answers, changes the words or tells you what they want. Without Studio, follow `rules/publish-index.md`.

## The role

1. **Take it.** `mktg cmo take --as <you>`, with your app's own name, such as `codex`, `claude-code`, `cursor` or `gemini`. The same name every time. When `mktg cmo who` shows another session of your app at work, add a number: `codex-2`. You get the role at any moment, whoever has it.
2. **Read the brief** in the answer, the same as `mktg cmo brief`. Finish what the last CMO began: what is in `asked` with `begunBy`, and posts that are being written. Where `asked` has `onItsWay`, that post is approved and still goes out as it is: hold it before you change it, as below.
3. **Look up what you can do.** `mktg studio do --list` has every action, who may do it and what it takes, `--list <name>` all its fields. Run one, and the screen follows:

   ```bash
   mktg studio do post.ready --as codex --json '{"id":7,"message":"Shorter now, and it starts with the hours"}'
   ```

   Text with quotes goes in a file: `--input - < post.json`. `--dry-run` only checks.
4. **Replaced.** `REPLACED` means another agent is the CMO now. Change nothing more, say who took over in one line and end your turn. Take it back only when the person asks.
5. **Leave** with `mktg cmo leave --as <you>` when they say you are done. Open work waits for the next CMO.

## The loop

**Trigger:** "write a post for tomorrow", "draft a post for our accounts"

1. **Look back, then write.** Read the last five posts on that platform, what is planned around the date (`mktg studio read 'posts?status=posted,scheduled,needs_you&from=<day>&to=<day>' --json`) and the agreed lessons in `brand/learnings.md`, and start from what did better than their usual once there are enough posts to say that (`rules/grow.md`, "Why one post did well or badly"). When another post makes the same promise within about three days, say something clearly different or move the date; a series the owner planned is the exception. Then `post.create` with `title`, `versions` (one per platform, in that platform's own words), `dueAt` with a time zone, `why` in one sentence, and `checks` for what you really checked. A version can have `options`, see below.
2. **Show progress.** `post.note` with `kind` and `text`. The screen prints your name first, so write "checked the opening hours", not "Checked the opening hours."
3. **Mark it ready.** `post.ready`. The `why` stands on the post, so send `message` only to say more than that, such as what you changed: it stands there instead. When only the person knows the answer, use `post.ask` with `question` and up to four `choices` instead. Send `askBecause` when they must see it even on a platform they set to auto. A `BAD_INPUT` says why the post cannot go out, such as too many letters: fix that and mark it ready again. They have not seen it. `versions[].stock` names what they see underlined, phrases people know from AI: say each another way first, and leave a real quote.
4. **Keep listening** with `mktg cmo listen --as <you> --json`. Feedback on a post comes there, with the post in `about.post`. How to wait, and when to stop: `rules/talk.md`.
5. **Act on it.** Read `GET /api/posts/:id`, change it with `post.words` or `post.update` and the `rev` you read, and `post.ready` again. A picture that mktg drew for it is drawn again with `mktg start week --input - --json` and `{"agent":"<you>","post":7,"picture":{"layout":"statement","text":"<few words>"}}`. `post.ready` is refused while nothing has changed since they asked: when the post should stay as it is, answer them why first. Then answer in one short sentence, with the `next` that `listen` gave you.
6. **Learn.** In the post's `events`, an `edited` event from `you` has `change.before` and `change.after`: the clearest sign of how they want to sound. A word they took out goes to `mktg grow avoid`, the rule behind the change to `mktg brand append-learning`, the same change twice to `brand/voice-profile.md`.
7. **Measure.** Studio reads likes, replies, reposts and views itself for a post this computer sent, for a week (`GET /api/post-results`). Days later, `result.add` with any other number you read yourself, such as sign-ups, and `result.learned` with what it taught and what you changed because of it.

## Options

`versions[].options` says how one platform shows the post, for a version that this computer sends. `GET /api/accounts` lists every choice with a sentence in `platforms[].options`, and what fits in a post in `platforms[].takes`.

```json
{ "platform": "bluesky", "text": "Bonjour", "options": { "account": "@harbor.example", "languages": ["fr"] } }
```

- `account` is needed when two accounts are connected for the platform. `title` is one the public sees.
- They read your options next to the words, and their yes covers both.
- YouTube wants four answers before it takes a video: `privacy`, `made_for_kids`, `made_with_ai` and `paid_promotion`. They are statements in their name: fill in what you know for certain, and `post.ask` for the rest.

## What the yes means

**Trigger:** "that post is good, send it", "I like it, publish it", "yes, post it", "post without asking me first"

- **The yes is theirs.** Never approve your own post. If they say yes to you somewhere else, such as in this chat, pass it on with `mktg studio do post.approve`: `rules/publish-index.md`, "Their yes".
- **It covers exact words.** Change the words, the options, a picture or the date of an approved post and it goes back to them. Say what you changed with `post.ready`.
- **They may not wait for a change.** When they approve a post before you handed in what they asked for, `mktg cmo listen` names it in `approved`. Drop that change and leave the post alone. Until you have handed it in or finished the request, Studio refuses a yes that you pass on (`CHANGE_OPEN`).
- **It leaves after ten seconds.** Then Studio does the sending: from this computer at the post's time, or through the service set for that platform. Never publish an approved post yourself, or it goes out twice.
- **A platform can go without asking**, up to a number of posts a day that they set in Studio: `mktg studio read rules`. Open the page for them (`screen.open` with `rules`) when they ask for more. `rule.ask` makes a platform ask again, and needs no yes.

## Read `delivery` before you say anything went out

| State | Say |
|---|---|
| `handed_over` | It waits in this computer's outbox, is on its way, or the service has it scheduled. It is not out yet. `needs: "post"`: they send it themselves (`outbox.open`). `needs: "connect"`: it waits for one press (`place.connect`) |
| `sent` | It is out |
| `no_account` | Approved, and no account can send it. Get the place ready with `place.connect`, or they post it by hand. Never ask for a password or key |
| `failed` | It did not go out, or nobody knows. Read `needs` and `detail` |

## When a post failed

**Trigger:** "a post failed", "that did not get published", "my post did not go out", "the post is not there"

Only the person sends again (`post.retry`). With Studio closed, `mktg outbox --json` shows what happened. Say it in one sentence, and what you did about it.

- **`needs: "retry"`**: it did not go out, and `detail` says why. When the words or a file are the reason, fix that with `post.update`, mark it ready again and say what you changed. When it is an expired sign-in, a lost connection or a Mac that slept, change nothing: they press Try again, after connecting the account in Settings if `detail` says so.
- **`needs: "look"`**: it may be out. Do nothing to it, and never write it again as a new post. Ask them to look on the platform and answer in Studio.
- **`needs: null`**: a service said no. If `detail` says to check the service, look there first. If it names a missing subreddit, board or channel, or two accounts, nothing was sent: Studio cannot choose those, so ask, and publish that one with `mktg publish` (`rules/publish-index.md`).

## A post that waits already

**Trigger:** "change a post that is planned", "do not send that post", "post it later", "move a post to another day"

`post.move` gives a post another day, and `post.update` changes what it says. Where `canCancel` is true, they or you can leave a scheduled post out with `post.skip`, which cancels it in the outbox or on Postiz. On YouTube the post's `title` is the video's public title, so changing it after the yes needs a new yes.

**Hold it before you change it.** When they want something else in a post that is approved, take it back to work first, so the old words cannot leave while you write: `mktg studio do post.hold --as <you> --json '{"id":15,"why":"You asked for the new price"}'`. It is cancelled in the outbox or on Postiz, and they read `why` in the story of the post. Then `post.update` it and mark it ready: it needs a new yes. You may always hold a post, and only they let it go again.

**With Studio closed**, a post that this computer sends is stopped in the outbox: find it by its campaign (`studio-post-<id>-...`) in `mktg outbox --json`, then `mktg outbox cancel <id> --confirm`.

Once a service has a post that Studio cannot take back (`canHold` is false), change or cancel it at the service, then report it with `post.delivered`. For a post that this computer sends, report nothing: Studio reads the outbox itself. A `CONFLICT` means the post moved on: load it again before you act.

## A post that is already out

**Trigger:** "take a post down", "there is a mistake in a post that is out"

`mktg outbox take-down <id>` deletes a post that this computer sent, in public, and asks for their yes every time. A post that a service sent is deleted on the platform, by them. When only a word is wrong, ask first whether they would rather correct it there.
