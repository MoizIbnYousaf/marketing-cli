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
- **Required:** the phrase must appear once in the whole piece: a file, an email, an ad concept, or all parts of a thread together. Empty `When` means every piece of copy. A filled `When` means the phrase is needed only when that trigger is in the text. Pictures and films are asked for it only with `--required`.

Matching ignores case, reads curly and straight quotes as the same, and treats a line break as a space. In a file, an empty line ends the phrase. A phrase stands on its own: `$5` does not match `$50`, and `free` does not match `freedom`. Write a plural as its own row.

Headings may go on, as in `## Banned phrases`. A file with text but no row that can be read is refused with exit 2, because nothing would be checked.

`mktg brand truth check` reads the same `## Retired` table against the live site and the copy.

## Copy

```bash
mktg lint copy marketing/social/launch/tiktok-posts.md --json
```

A hit is an error: exit 1 with `error.code` `LINT_FAILED`. Each of `error.suggestions` names the file, the line, the rule, the phrase and, when the table gives one, what to say instead.

The same file is read by `mktg lint campaign`, `mktg email qa`, `mktg ad check`, and finished `mktg grow` work, because those checks use the same forbidden list.

## Posts and campaigns

A post in Studio and an item of `mktg publish` get the same look at four things: words ruled out with `mktg grow avoid`, the Claims Blacklist, this file, and customer counts or results without a source. A hit refuses nothing, because it may be what the person wants to say. It always asks them, also where a rule or a standing yes would have let it go, and it stands beside the question: `careful` in `versions[]` of a post and in `error.yes.leaves`, and a line in the `warnings` of `mktg publish --dry-run`.

## Pictures and films

```bash
mktg lint media marketing/covers/launch.png --json
mktg lint media marketing/video/launch.mp4 --count 12 --json
mktg lint media marketing/video/launch.mp4 --dry-run --json
```

`lint media` samples frames from a film (default 12, `--count` 1 to 24), reads each picture with local Tesseract when it is installed, and reports `file`, `location` (`image` or a timestamp), `timestamp` in seconds, `phrase`, and `replacement`. A hit gives the full report with `ok: false` and exit 4. Add `--required` when the picture itself has to carry the required wording.

Tesseract is optional. Without it, `ocr` is `unavailable` and a warning says on-screen text was not read. `--strict` then exits 3. Films also need FFmpeg, the same as `mktg media`.

`--dry-run` names the files and whether OCR would run. It writes nothing.

Sampled frames can miss a line that appears between samples. Watch the film as well.
