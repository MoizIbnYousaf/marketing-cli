# Mode: Schema

Structured data tells search engines in fixed fields what is already on the page. It can bring an extra line in the results: price, stars, a date. It does not lift the position, and Google never promises to show it.

## Steps

1. **See what is there.** [Rich Results Test](https://search.google.com/test/rich-results) on the address, or the source for `application/ld+json`. A shop system or plugin often adds it already. Two versions that disagree are worse than none: repair the one there is.
2. **Take only what the page shows** and what Google still uses, below.
3. **Fill it from the page's own data,** so that a new price changes both. Leave a field out rather than guess it.
4. **Test it,** first here in the [validator](https://validator.schema.org/) by pasting the code, then on the live address.

## What to use where

Read from Google's documentation in December 2026. The [gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery) is the list that counts, and it changes.

| Page | Type | Google needs | Good to know |
|---|---|---|---|
| Home, about | `Organization` | nothing fixed: name, url, logo, sameAs help | Once on the site is enough |
| Home | `WebSite` | name, url | For the site name. The search box is gone since 2024 |
| Shop or office with an address | `LocalBusiness`, or a closer type such as `CafeOrCoffeeShop` | name, address | Same name, phone and hours as on the map entry |
| Product | `Product` | name, and one of offers, review, aggregateRating | A shop adds image, price, currency, stock |
| App or software | `SoftwareApplication` | name, price, and a rating or review | Without real ratings it brings nothing extra |
| Article, guide | `Article` | nothing fixed: headline, image, author, dates help | Change `dateModified` only with the text |
| Every page below the first | `BreadcrumbList` | each step with position, name, address | |
| Event at a place | `Event` | name, startDate, a place with an address | Online only is not supported |
| Job, recipe, video, course | the type of that name | see the gallery | |

**No longer shown by Google:** `FAQPage` (since May 2026) and `HowTo` (since September 2023). Leave what stands there, and do not sell it as a gain.

**Stars:** only ratings that real people gave, and that stand on the page. A business that marks up reviews of itself on its own site [gets no stars](https://developers.google.com/search/docs/appearance/structured-data/review-snippet) for `Organization` or `LocalBusiness`. Invented ones can bring a penalty.

## Examples

A local business. Several things on one page go into one `@graph`:

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CafeOrCoffeeShop",
      "@id": "https://harborcoffee.example/#shop",
      "name": "Harbor Coffee",
      "url": "https://harborcoffee.example/",
      "image": "https://harborcoffee.example/shop.jpg",
      "telephone": "+1-902-555-0142",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "12 Water Street",
        "addressLocality": "Halifax",
        "addressRegion": "NS",
        "postalCode": "B3J 1A1",
        "addressCountry": "CA"
      },
      "openingHoursSpecification": [
        { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "07:00", "closes": "17:00" }
      ],
      "sameAs": ["https://www.instagram.com/harborcoffee.example"]
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://harborcoffee.example/" },
        { "@type": "ListItem", "position": 2, "name": "Office coffee" }
      ]
    }
  ]
}
```

A product:

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Pier 9 Espresso, 1 kg",
  "image": "https://harborcoffee.example/pier-9.jpg",
  "description": "Dark roast, roasted on Sundays.",
  "sku": "PIER9-1KG",
  "brand": { "@type": "Brand", "name": "Harbor Coffee" },
  "offers": {
    "@type": "Offer",
    "url": "https://harborcoffee.example/pier-9",
    "priceCurrency": "CAD",
    "price": "34.00",
    "availability": "https://schema.org/InStock"
  }
}
```

An article:

```json
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "How much coffee an office of twenty needs",
  "image": "https://harborcoffee.example/office.jpg",
  "datePublished": "2026-03-04T08:00:00-04:00",
  "dateModified": "2026-06-10T08:00:00-03:00",
  "author": { "@type": "Person", "name": "Ana Reyes", "url": "https://harborcoffee.example/about" },
  "publisher": { "@type": "Organization", "name": "Harbor Coffee" }
}
```

In code, put it in a plain `<script type="application/ld+json">` that the server sends, full addresses only, and escape `<` in values (`JSON.stringify(data).replace(/</g, "\\u003c")`), or text from a customer can break out of it.

## What you give back

The finished code per page, where it goes, the result of the test, and what Google may show for it, if anything.
