---
name: higgsfield-generate
description: "Generate AI video, product shots, animated photos, or AI-presenter ads with Higgsfield (Seedance, Kling, Veo, Soul, Marketing Studio). Answers: which model fits and what will it cost? For still images, see image-gen."
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Skill
reads:
  - brand/voice-profile.md
  - brand/creative-kit.md
writes:
  - marketing/video/*/
  - brand/assets.md
license: MIT
metadata:
  version: "0.4.0"
  argument-hint: "[prompt] [--model <name>] [--image <path-or-id>]"
  author: "Higgsfield AI (ported by moiz)"
  user-invocable: true
  openclaw:
    emoji: 🎬
---

# Pictures and video with Higgsfield

One command, `higgsfield`, reaches some thirty image and video models and Marketing Studio, which makes ads with a presenter and a product. You choose the model, say the price, submit, look at the result and hand over the file.

## Before the first job

```bash
higgsfield account status
```

- **The command is missing:** `npm i -g @higgsfield/cli` installs it. Say what it is and wait for a yes.
- **Not signed in:** it says `Not authenticated.` or, in newer versions, `No workspace selected.` The person runs `higgsfield auth login` themselves. It opens the browser. Wait until they say it is done.
- **Still `No workspace selected.` after that:** `higgsfield workspace list`, ask the person which one (its credits pay), then `higgsfield workspace set <id>`.
- **No account:** a still picture can be made with `image-gen`. For video, avatars and trained faces there is no other way here, so write the brief and the instruction and stop there.

Read `brand/voice-profile.md` and `brand/creative-kit.md` when they exist, for the style and the tone. Without them it works too.

## The job

1. **Know what it is for:** where it will be seen (that sets the shape), how long, and which real pictures there are. Ask only for what is missing, one thing at a time.
2. **Start from the real thing.** A product, a logo or an app screen goes in as a picture (`--image` or `--start-image`), because a model that works from words draws another product. For a product, build the brief with the `creative` skill first.
3. **Choose the model:**

   | What it is | Model | Name in the command |
   |---|---|---|
   | Ad with a presenter or a product | Marketing Studio | `marketing_studio_video`, `marketing_studio_image` |
   | Video in general, several shots, much movement | Seedance 2.0 | `seedance_2_0` |
   | One calm shot from a photo, cheaper | Kling 3.0 | `kling3_0` |
   | Picture with text, a banner, a product | GPT Image 2 | `gpt_image_2` |
   | Character or cartoon | Nano Banana 2 | `nano_banana_2` |
   | People and fashion, or a trained face | Soul 2.0 | `text2image_soul_v2` |

   For anything else, [references/model-catalog.md](references/model-catalog.md) has the whole list and what each is good at. New models come often: `higgsfield model list --json` is what counts, and `higgsfield model get <name>` shows its settings.
4. **Write the instruction:** what is seen, how the camera and the subject move, the light, the style. From a photo, describe only what changes or moves. [references/prompt-engineering.md](references/prompt-engineering.md) has examples.
5. **Say the price and wait for a yes.** `cost` takes the same settings as `create` and makes nothing. It does send local files to Higgsfield, so ask first when a picture shows a person or something not public yet.

   ```bash
   higgsfield generate cost seedance_2_0 --prompt "slow push in, steam rises" --start-image ./cup.png --duration 8 --aspect_ratio 9:16
   ```

   Tell the person the credits, how many are left (`account status`), and what they get for it. One yes covers that number of jobs. A second try is a new yes, unless you agreed on a limit.
6. **Submit once and wait.** The same line with `create` and `--wait` stays until the job is finished and prints the address of the result:

   ```bash
   higgsfield generate create seedance_2_0 --prompt "slow push in, steam rises" --start-image ./cup.png --duration 8 --aspect_ratio 9:16 --wait --wait-timeout 20m
   ```

   When the waiting breaks off, the job goes on and is paid for. Find it with `higgsfield generate list` and wait again with `higgsfield generate wait <id> --timeout 30m`. Do not submit it a second time.
7. **Save and inspect before handover.** Save generated videos under `marketing/video/<slug>/` (for example `marketing/video/<slug>/final.mp4`, matching `video-content` and `remotion-video`) so Marketing Studio discovers them in Made for you; keep rough or intermediate renders under `marketing/video/<slug>/.scratch/` and never save generated videos in the project root, `assets/`, or `public/`. Save still images under `marketing/images/<slug>/` (or `marketing/video/<slug>/` when they belong to a video) and inspect at full size. For a video, run `mktg media sample marketing/video/<slug>/final.mp4 --out marketing/video/<slug>/.scratch/look --json` to inspect frames. Is the product still the real one: shape, label, color? Are hands, faces and letters right? Does it show something the product cannot do? If it is wrong, say so and say what you would change.
8. **Show in Studio, stage if social, and report.**
   - Surface every finished video in Made for you immediately:
     ```bash
     mktg show marketing/video/<slug>/final.mp4 --as <agent> --json
     ```
   - When the video is prepared as a social or campaign post, stage it into Review and Calendar via `mktg studio do post.create --as <agent> --input - --json` (attaching `"media": [{"path": "marketing/video/<slug>/final.mp4", "kind": "video", "alt": "<short description>"}]`, `dueAt`, and per-platform `versions`) followed by `mktg studio do post.ready --as <agent> --json '{"id":<id>}'`. Publishing and approval remain the person's separate yes.
   - Report the file path, the model, the length and the credits it took. Ids and raw JSON stay out of the chat.
   - Add a row to `brand/assets.md`: `| <date> | video | <path> | higgsfield-generate | <what it shows, model> |`, and run `mktg run higgsfield-generate --complete --writes <paths> --result success --json`.

A made person is not a customer. Never give an avatar a customer's name, a review or a result, and say "made with AI" where the place asks for it.

## Reference pictures, video and sound

A local path is uploaded for you. The id of an earlier upload or job works too.

| Flag | For |
|---|---|
| `--image` | a picture to go by, may be given several times on most image models |
| `--start-image`, `--end-image` | the first and the last frame of a video |
| `--video`, `--audio` | only `seedance_2_0`: a video to go by, a voice or music to move to |

Which model takes which: [references/media-inputs.md](references/media-inputs.md).

## Marketing Studio

An ad needs a product, a presenter and a kind of ad. Settle them one after the other.

1. **Product.** From its page: `higgsfield marketing-studio products fetch --url https://harborcoffee.example/beans --wait`. From photos: see [references/marketing-products.md](references/marketing-products.md). An app in the App Store is a `webproducts` entry, on the same page.
2. **Presenter.** `higgsfield marketing-studio avatars list` shows the ready ones. Propose one or two that fit the customer. A real person's face, the founder's too, needs that person's yes: [references/marketing-avatars.md](references/marketing-avatars.md).
3. **Kind.** `ugc` looks as if filmed on a phone and is the usual start. `tutorial`, `product_review`, `ugc_unboxing`, `tv_spot` and others are in [references/marketing-modes.md](references/marketing-modes.md).
4. **Price, yes, then the job:**

   ```bash
   higgsfield generate create marketing_studio_video \
     --prompt "She opens the bag, smells it, smiles, pours the first cup" \
     --avatars '[{"id":"<avatar_id>","type":"preset"}]' \
     --product_ids '["<product_id>"]' \
     --mode ugc --duration 15 --resolution 720p --aspect_ratio 9:16 \
     --generate-audio true \
     --wait --wait-timeout 30m
   ```

With only a product page and no wishes, `--url <the page>` can stand in place of the avatar and the product. A picture ad is `marketing_studio_image` with `--prompt`, `--aspect_ratio` and `--resolution 2k`.

What the presenter says is a claim of the brand. Check it against `mktg brand claims` before you spend the credits.

## The same face in many pictures

A trained character (Soul) keeps a face the same across pictures. It needs 5 to 20 photos, a paid plan, the yes of the person in them, and time to train.

```bash
higgsfield soul-id create --name "Mara" --soul-2 --image <upload_id> --image <upload_id>   # five or more, from `higgsfield upload create`
higgsfield soul-id wait <soul_id> --timeout 60m
higgsfield generate create text2image_soul_v2 --prompt "..." --soul-id <soul_id> --wait
```

[references/soul-photo-guide.md](references/soul-photo-guide.md) says which photos work, [references/soul-troubleshooting.md](references/soul-troubleshooting.md) what to do when training fails.

## Anti-patterns

- **Submitting to see what it costs.** `cost` tells you for nothing.
- **Changing the words again and again on the wrong model.** After two misses, look at the model first.
- **`--generate-audio` on `seedance_2_0`.** That model does not have it. Sound goes in with `--audio`.
- **Drawing the product from a description.** It comes out as a product nobody sells.

When a command answers with an error, [references/troubleshooting.md](references/troubleshooting.md) has the common ones. Finished files go on to `video-content` for cutting and joining, and to `mktg media encode` for the size a platform wants. Hand back to `/cmo`.

## Attribution

Ported from [higgsfield-ai/skills](https://github.com/higgsfield-ai/skills), MIT License, Copyright (c) 2026 Higgsfield AI, version 0.3.0, commit 1dcfe2687c3a9092232bac55c2b6b9ae3fc717d7. Adapted for mktg on 2026-05-05 and rewritten on 2026-12-23.
