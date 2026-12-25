# Choose the canvas by eye

`mktg teardown build <domain> --json` lists `pieces`: ads, posts, videos, pages and emails, each with an id and, when there is one, a picture. The page it draws first is only the raw pile. You make it a canvas.

## Look first

Open the pictures at a size where you can read the words on them: with your app's own way to view an image, or several on one sheet. Read what is on the picture, not only its caption. An ad whose text says "save $10" may show a tired parent in a car park, and that is the idea.

Note one trait for each: the first line, who is in it, where it was filmed, what it asks for. Then look for the same trait in the others.

## Columns

Three to five. A column is a trait that pieces from different places share.

- Good: "The moment, said out loud", "Filmed at home", "Useful before the price".
- Weak: "Facebook ads", "Nice colours", the name of a brand. A place is not a trait.
- Two to six pieces each, the strongest first. One that nothing else resembles goes out, however pretty.
- Not five versions of one ad. Take the one that ran longest and say how many there are.
- Mix kinds. An ad, a page and a video that say the same thing prove more than three ads.

## The line under a piece

Why it is here, for this person. "Says to save your energy for bedtime. 12 of 30 ads do", not "Facebook ad by Breadbox": the canvas shows that already. Look at the picture again after you write the line. Two captions in the wrong order look fine in the data.

Do not claim what one picture cannot show. "Every ad has a parent in it" needs every ad.

## What you add yourself

- A piece the calls did not bring: the page behind the ads, an email you were sent. Give it a link, and a picture only if it stands at a public address.
- A page whose picture is only its logo. The commands leave out a picture that stands for two pages. When one is left, add the page as your own piece without a picture: its headline stands there large, and that is what you came for.
- Pictures from social posts stop loading after some days. The words take their place, so give each piece a title that says something without its picture.

Your own `findings` get the ids `eye-1`, `eye-2` in the order you write them, and your own `pieces` get `eye-p1`, `eye-p2`. Use those in `columns` and `proof`.

## All brands on one canvas

`mktg teardown build` without a website. Its pieces have the brand in front: `breadbox.example:meta-ads-p3a1f0c`. Take the best two or three from each, in new columns that hold for all of them. The plays here come first in the plan, so each needs proof from at least two brands, or from one that did it for years.

## Before you show it

Open the page yourself first:

- Can somebody who has never heard of these brands say what each column is about?
- Does every picture belong to the line under it?
- Does a click on three pieces open the page it came from?
- Is there one thing on it the person did not know?

Then `mktg show teardowns/index.html --as <you> --json`, and again after every change. It looks at the page at the width of a phone and of a desk, and puts it in front of the person in Studio. When faults come back, they have not seen it: put those right first.
