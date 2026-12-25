---
name: brand-kit-playground
description: "Show the brand's colors, fonts, logo and voice as a page in the browser, on a website header, posts and link previews, where the person can try changes and see at once whether everything stays readable. Answers: does our look hold together before we make things with it? For writing the look down the first time, see creative. For how the brand sounds, see brand-voice."
reads:
  - brand/creative-kit.md
  - brand/voice-profile.md
  - brand/positioning.md
  - brand/audience.md
writes:
  - brand/creative-kit.md
  - brand/assets.md
depends-on:
  - creative
allowed-tools:
  - Bash(mktg *)
---

# See the brand before you use it

Nobody can judge a color from a code in a text file. This opens the look as a page: the person moves things, copies the changes into the chat, and you write them down.

The page is ready in `assets/playground.html`. You fill in one block of data. Do not write a new page: this one works in light and dark, on a narrow window and without a network, and it does the sums for readable text.

## Step 1: Extract Tokens

**Trigger:** "our colors or logo changed", "show me our brand colors and fonts"

```bash
mktg brand kit --json
```

This gives the colors, fonts and style in `brand/creative-kit.md`. Then read the file itself for what the command does not give: the logo's path, the text color, round corners, font files. Take the headline from `brand/positioning.md` and three short lines on tone, with the words the brand avoids, from `brand/voice-profile.md`. `brand/audience.md` tells you whom the sample text speaks to.

**When there is nothing yet** (`tokens` is `null`, or no file): take the colors, the fonts and the logo from the website or the logo file and say which are from there. With neither, ask for one color and one brand they like the look of. Whatever you chose yourself goes into `assumed`, and the page says so.

## Step 2: Fill in the page

Copy `assets/playground.html` from this skill's folder to `brand-playground.html` in the project's root and change only the block `<script type="application/json" id="brand">`:

| Field | What goes in |
|---|---|
| `name` | The brand's name |
| `logo` | Path to the logo from the project's root, such as `brand/logo.svg`. Empty shows the name |
| `colors` | `primary`, `secondary`, `accent`, `background`, `text`, each as `#RRGGBB` |
| `fonts` | `headings`, `body`, by name |
| `fontFiles` | For fonts that are not on Google Fonts: `{"Harbor Sans": "brand/fonts/HarborSans.woff2"}` |
| `radius` | Round corners in pixels |
| `headline`, `line`, `button` | Real words of this brand. Sample text hides a font that does not fit |
| `voice` | The three lines |
| `assumed` | What you guessed, in plain words |

It has to stay valid JSON, and a `<` in it is written `\u003c`.

## Step 3: Look, then show it

Look at the page yourself first, with the host's browser tool when there is one: is the logo there, are the right fonts loaded, and what does "Can everybody read it?" say? A color that is too weak is the most useful thing to tell the person, with a shade that would work.

Then put it in front of them in Studio: `mktg show brand-playground.html --as <you> --json`, and again after every change. When faults come back, they have not seen it: put those right first. Where Studio cannot open, give them the path for their own browser.

Say: "Press Try, then change colors and fonts on the left. When you like it, press Copy changes and paste it to me. Nothing is saved from the page." Try stands above the page in Studio. In a browser of their own there is no such button, so leave that part out.

## Step 4: Write it down

What they paste holds only what changed:

```json
{ "colors": { "secondary": "#0B5D4E" }, "radius": 4 }
```

1. Say it back in words, old and new: "Second color from #1F8A70 to #0B5D4E, corners from 10 to 4 pixels. Shall I write that down?" Wait for a yes.
2. Change those lines in `brand/creative-kit.md` and leave the rest. Keep the form `- **Secondary:** #0B5D4E (deep green)`, because `mktg brand kit` reads it. Corners and what posts stand on go under "Visual Style".
3. Check that `mktg brand kit --json` shows the new values.
4. Say where the old look still stands: website, profiles, ads, templates, slides (`frontend-slides`). Changing those is another job with its own yes.
5. Add a row to `brand/assets.md`: `| <date> | playground | brand-playground.html | brand-kit-playground | <what was decided> |`, and run `mktg run brand-kit-playground --complete --writes brand/creative-kit.md --result success --json`. Hand back to `/cmo`.

No paste is a good answer too: the look was seen and stays. The page can be made again at any time, so it does not have to be committed.

## Anti-patterns

- **Showing five invented looks.** The question here is whether this brand holds together. For a new look, `creative` comes first.
- **Guessing in silence.** A guessed color that gets a nod becomes the brand. Put it into `assumed`.
- **Asking the person to edit the text file.** They came here so that they do not have to.
