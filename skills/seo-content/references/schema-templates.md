# Structured data to copy

Goes into the page as `<script type="application/ld+json">`. Take out each line you have no real value for: a made-up author or date is worse than none.

## Article

```json
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "<title>",
  "description": "<description>",
  "image": "<address of the main picture>",
  "author": { "@type": "Person", "name": "<who wrote or checked it>", "url": "<their page>" },
  "publisher": { "@type": "Organization", "name": "<business>", "url": "<site>" },
  "datePublished": "<YYYY-MM-DD>",
  "dateModified": "<YYYY-MM-DD, only when the text really changed>",
  "mainEntityOfPage": "<address of the page>"
}
```

## Breadcrumbs

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Guides", "item": "<address>" },
    { "@type": "ListItem", "position": 2, "name": "<title>" }
  ]
}
```

## Questions and answers that stand on the page

```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "<the question, as on the page>",
      "acceptedAnswer": { "@type": "Answer", "text": "<the answer, as on the page>" }
    }
  ]
}
```
