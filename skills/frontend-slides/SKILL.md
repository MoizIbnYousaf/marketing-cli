---
name: frontend-slides
description: "Make a slide deck that runs in the browser as one HTML file, with keyboard, speaker notes and PDF: a pitch deck, an investor deck, a conference talk, a demo day, or an old PowerPoint file made new. Answers: what does each slide say, and does everything fit on it? For slides as a video, see video-content or remotion-video. For trying brand colors, see brand-kit-playground."
reads:
  - brand/creative-kit.md
  - brand/voice-profile.md
writes:
  - brand/assets.md
---

# Slides in the browser

One HTML file that opens anywhere and needs nothing installed. The way it runs is ready in `assets/deck.html`: keys, swipe, notes, changing text in the browser, printing to PDF, and a check that nothing is cut off. You decide what is said and how it looks.

## What comes first

Read `brand/creative-kit.md` for colors, fonts and logo, `brand/voice-profile.md` for the tone. Without them it works too.

Which job is it?

- **A new deck:** go on below.
- **A PowerPoint file:** start with [From PowerPoint](#from-powerpoint).
- **A change to an HTML deck:** change only what was asked, keep its look, then go to [Check](#check). A slide that was full before does not take one more line: make a second slide.

## Phase 1: What it says

**Trigger:** "make a deck for investors", "slides for my talk"

Find out what the request does not say, in one go through the host's blocking question tool, or in one message:

- Who sits there, and what should they do or believe afterwards?
- Is somebody speaking, or is it read alone? Spoken: few words, the rest in the notes. Read alone: whole sentences.
- How many minutes, and what material is there: text, numbers, pictures, logo?

Then write the deck as a list of headings. Each heading is the point itself: "Orders hang on one person", where "The problem" would say nothing. Read only the headings from top to bottom. That has to be the whole argument.

For a pitch to investors this order holds up: what it is in one sentence, who has the problem and how they live with it now, the product at work, proof, how many customers there could be and how you count them, how it earns, why nobody else does it like this, the people, what you ask for and what it pays for. Leave out what you have nothing for, and tell the person what is missing. **Never fill a gap with an invented number, customer or logo.** Each number carries its source and date in small print.

Show the headings and get a yes before you design anything. Pictures belong into the list too: look at each one, and say which you use, which not and why.

## Phase 2: How it looks

**The brand has colors and fonts:** use them. Make the title and one full slide, [show them](#show-it), go on when they are right.

**It has none:** show three looks, because people know what they like when they see it. Make the title slide of this deck in three clearly different ways. Take them from [STYLE_PRESETS.md](STYLE_PRESETS.md), or invent one that fits the subject better.

| It should feel | Presets to start from |
|---|---|
| Sure of itself | Bold Signal, Electric Studio, Dark Botanical |
| Full of energy | Creative Voltage, Neon Cyber, Split Pastel |
| Calm and clear | Notebook Tabs, Paper & Ink, Swiss Modern |
| Moving | Dark Botanical, Vintage Editorial, Pastel Geometry |

Put them in `marketing/decks/{name}/looks/`, [show each](#show-it), and let them pick or mix.

What makes a deck look made and not generated: one idea of form that comes from the subject and returns on every slide, one strong color, big differences in size, and slides that differ from each other. Six slides with three equal cards on each are six times the same slide.

## Phase 3: Make the deck

Copy `assets/deck.html` from this skill's folder to `marketing/decks/{name}/index.html`. Three parts are marked in it:

1. **LOOK:** the font link and the first `<style>` block with colors and fonts. Everything else follows from it.
2. **SLIDES:** replace the five example slides. Each is a `<section class="slide">`. `in` lets an element come in, `on-accent` colors the slide, `<aside class="notes">` holds what is said. The shapes for points, a number, text beside a picture and tables are there. Draw your own for the rest.
3. **FRAME, MOTION and HOW IT RUNS:** leave these as they are. Sizes follow the width and the height of the window. Use the variables (`--title`, `--heading`, `--body`, `--small`, `--gap`) and no fixed pixels, or a slide that fits on your screen is cut off on the projector.

About as much as a slide takes: a heading with four short points, or one number, or one picture with two sentences, or ten lines of code. More than that becomes two slides.

Pictures go into `pictures/` beside the file. If the deck is sent as a single file, put them inside as data addresses, made smaller first. For more movement, [animation-patterns.md](animation-patterns.md).

## Check

A slide hides what does not fit, so a lost line leaves no trace. Look for it:

1. Open `index.html?check` in the browser with a window of 1280x720, then of 390x844 when people will read it on a phone. A box at the bottom right says "Everything fits" or names the slide, the text and the pixels that are cut off, and pictures that do not load. Shorten the text or split the slide until it is clean. Do not make the type smaller.
2. Look at every slide. `index.html#3` opens the third. Is it readable from the back of a room? Is the contrast right on colored slides? Printing to PDF shows all of them at once, one page each. The `--screenshot` option of a headless Chrome shows only the first slide, the others come out empty.
3. Read each number and name against its source once more.

If there is no browser, say that nobody has looked at it.

## Show it

`mktg show marketing/decks/{name}/index.html --as <you> --json` puts the deck in front of the person in Studio, and again after every change. When faults come back, they have not seen it: put those right first. There they read it and point at what should change. To go through it with the keys they press **Try** first.

Filling the screen, saving their own changes and printing do not work inside Studio. For those, and for the talk itself, they open the file in a browser.

## From PowerPoint

```bash
uv run scripts/extract-pptx.py talk.pptx marketing/decks/{name}/old
```

It writes `slides.json` with texts, tables, the numbers behind charts and the speaker notes, and the pictures into `pictures/`. `scripts/extract-pptx.py` is in this skill's folder. Without `uv`, any Python with `python-pptx` runs it.

- It prints **NOT READ** beside what it could not take, such as SmartArt, video and drawings. Ask for a picture of those slides, or draw the content new.
- Hidden slides are marked. Ask whether they come along.
- Draw charts new from the numbers. Keep all words, the order and the notes. If you want to shorten or split something, say it before you do it.

Then go to Phase 2.

## Hand over

Tell the person where the file is, how many slides, and how to use it in a browser: arrow keys or space, **N** shows the notes, **F** fills the screen, **E** changes text in the browser and Ctrl+S or Cmd+S saves that as a new file, printing makes the PDF. Say what still stands there as an example or is missing, and what you did not check.

Remove `looks/`. Add a row to `brand/assets.md`: `| <date> | slide-deck | marketing/decks/{name}/index.html | frontend-slides | <what it is for> |`, run `mktg run frontend-slides --complete --writes <paths> --result success --json`, and hand back to `/cmo`. Putting the deck online is a separate step with its own yes.

## Anti-patterns

- **Designing before the headings are agreed.** Then the look is changed ten times because the argument is.
- **Reading text as slides.** If the slide says everything, nobody listens. Put it in the notes.
- **A deck as an answer to a one-page question.** For two or three facts, write them down.
