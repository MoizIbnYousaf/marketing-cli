# The parts of a page that search engines read

## Title and description

- **Title:** the search in the words people use, then what this page has that the others do not. Under 60 characters, or the end is cut off. The brand goes last, if at all.
- **Description:** one or two sentences on what they get, under 155 characters. It does not move the page up. It decides whether somebody clicks, so it says the reason the page exists.
- Every page of the site has its own.

| Weak | Better |
|---|---|
| The Ultimate Guide to Cold Brew in 2026 | Cold brew ratio: grams per litre for light and dark roast |
| Learn everything about cold brew coffee. | 80 grams for one litre, ready to drink. What to change for a light roast, and what a litre costs at home. |

A year in the title is a promise to keep the page up to date. Leave it out when nobody will.

## Headings and address

- One H1. It says the same as the title, in full.
- H2 for each thing the reader needs, H3 below it. No level is skipped.
- The search stands in the title, the H1 and the first two sentences, because that is where a reader looks for it. After that, write as you speak. Repeating it in every heading hurts.
- The address is short, small letters, words with hyphens: `/guides/cold-brew-ratio`. No year. **Never change the address of a page that is out**: its links and its place go with it. When it has to change, the old one redirects.

## Links

- **Out of the page:** to the pages here that the reader needs next, where they need them. The words of the link say what is there, so never "click here".
- **Into the page:** from two or three pages of this site that people already read. Without that, the new page is an island. Name those pages and the sentence to add. `mktg seo health` finds pages nobody links to.
- **To others:** every fact from outside links to where it is from, and the first source beats a page about it.

## Pictures

- Own photos and screenshots over stock. They are proof.
- The text for people who cannot see it says what is in the picture. Decoration gets an empty one.
- Give width and height, and keep files small (WebP or AVIF).

## Structured data

Describe only what is on the page. Copy from [schema-templates.md](schema-templates.md).

| Type | When |
|---|---|
| `Article` | Every article |
| `BreadcrumbList` | The page sits below others |
| `Product`, `VideoObject` | There is a product with a price, or a video, on the page |
| `FAQPage` | Questions and answers stand on the page. Google shows nothing for it since May 2026, so it is never a reason to add questions |

Check it in the [Rich Results Test](https://search.google.com/test/rich-results) once the page can be opened.

Speed and the rest of the site are the work of `seo-audit`.
