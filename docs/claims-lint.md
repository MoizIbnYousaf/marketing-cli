# Brand claims lint

`mktg lint copy` already checks generic copy rules and the market Claims Blacklist in `brand/landscape.md`. Brand wording that is specific to this product lives in `brand/claims.md`. `mktg lint copy` reads that file for every copy type. `mktg lint media` reads the same file against text burned into pictures and films.

Nothing here posts, schedules, or calls a paid service.

## `brand/claims.md`

Optional companion file. Missing file means no extra rules.

```markdown
# Brand claims

## Banned
| Phrase | Why | Say instead |
|---|---|---|
| Make your Mac yours | Too close to BetterTouchTool | Make RiceApple yours |

## Retired
| Claim | Why | Say instead |
|---|---|---|
| free beta | Pricing changed | free for a month, then $5/month |
| waitlist | Pricing changed | free for a month, then $5/month |

## Required
| Phrase | Why | Say instead | When |
|---|---|---|---|
| Results not typical | Needed beside a result | Results not typical | saved |
| Music: | Credit the track | Music: | |
```

- **Banned:** the phrase may not appear.
- **Retired:** old pricing, offers, or taglines that must come out.
- **Required:** the phrase must appear. Empty `When` means every piece of copy. A filled `When` means the phrase is needed only when that trigger is in the text.

Matching ignores case and treats a line break as a space, so OCR output still matches.

## Copy

```bash
mktg lint copy marketing/social/launch/tiktok-posts.md --json
```

A hit is an error. JSON issues include `phrase` and, when the table gives one, `replacement`.

The same file is read by `mktg lint campaign`, `mktg email qa`, `mktg ad check`, and finished `mktg grow` work, because those checks use the same forbidden list.

## Pictures and films

```bash
mktg lint media marketing/covers/launch.png --json
mktg lint media marketing/video/launch.mp4 --count 12 --json
mktg lint media marketing/video/launch.mp4 --dry-run --json
```

`lint media` samples frames from a film (default 12, `--count` 1 to 24), reads each picture with local Tesseract when it is installed, and reports `file`, `location` (`image` or a timestamp), `phrase`, and `replacement`.

Tesseract is optional. Without it, `ocr` is `unavailable` and a warning says on-screen text was not read. `--strict` then exits 3. Films also need FFmpeg, the same as `mktg media`.

`--dry-run` names the files and whether OCR would run. It writes nothing.

Sampled frames can miss a line that appears between samples. Watch the film as well.
