# Schema Templates

Complete JSON-LD examples for common schema types. Copy and customize for your site.

## Schema Requirements by Page Type

Use this table to know which schemas a page MUST emit before passing audit. Required = audit fails without it; Recommended = audit warns but doesn't fail.

| Page type | Required | Recommended |
|---|---|---|
| Homepage | `SoftwareApplication` (SaaS) or `Product` (ecommerce), `Organization` | `WebSite` with `SearchAction` |
| `/about` | `Organization`, `BreadcrumbList` | — |
| `/pricing` | `Product` or `SoftwareApplication` with `offers` (Offer[]), `BreadcrumbList` | `FAQPage` (pricing questions) |
| `/alternatives/[competitor]` | `SoftwareApplication`, `BreadcrumbList`, `FAQPage` | `Review` (with `reviewBody` for the honesty section) |
| `/compare/[a]-vs-[b]` | `BreadcrumbList`, `FAQPage` | `Article` (with `author` + `dateModified`) |
| `/for/[use-case]` or `/for/[audience]` | `SoftwareApplication`, `BreadcrumbList`, `FAQPage` | `Service` (if the use-case maps to a distinct offering) |
| `/playbooks/[topic]` (long-form 2,500+ words) | `Article`, `BreadcrumbList` | `HowTo` (if step-based), `mentions` (entities) |
| `/blog/[slug]` | `Article`, `BreadcrumbList` | `author` block with `Person`, `mentions` |
| `/tools/[slug]` (free utility) | `SoftwareApplication` or `WebApplication`, `BreadcrumbList` | `FAQPage` |
| `/case-studies/[slug]` | `Article` (or `Review`), `BreadcrumbList` | `Organization` (client) |
| `/features/[slug]` | `SoftwareApplication`, `BreadcrumbList` | `FAQPage` |

**Common mistakes the audit catches:**
- Multiple `@type` values when one is required (e.g. `["Article", "BlogPosting"]` — pick one)
- `FAQPage` without `mainEntity.acceptedAnswer.text` populated
- `BreadcrumbList` missing `position` on items (Google ignores without it)
- `SoftwareApplication` without `applicationCategory` (required field, often forgotten)
- `Product` without `offers.priceCurrency` (price defaults to USD silently if omitted)
- Future-dated `datePublished` (Google flags as untrustworthy)
- `Article` `dateModified` < `datePublished` (logically inconsistent)

**Per-page-type implementation** is in the individual sections below.

---

## Organization

For company/brand homepage or about page.

```json
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Example Company",
  "url": "https://example.com",
  "logo": "https://example.com/logo.png",
  "sameAs": [
    "https://twitter.com/example",
    "https://linkedin.com/company/example"
  ],
  "contactPoint": {
    "@type": "ContactPoint",
    "telephone": "+1-555-555-5555",
    "contactType": "customer service"
  }
}
```

---

## WebSite (with SearchAction)

For homepage. Google retired the sitelinks search box in November 2024, so `SearchAction` no longer produces a search feature. `WebSite` itself is still worth keeping for the site name; treat `potentialAction` as optional.

```json
{
  "@context": "https://schema.org",
  "@type": "WebSite",
  "name": "Example",
  "url": "https://example.com",
  "potentialAction": {
    "@type": "SearchAction",
    "target": {
      "@type": "EntryPoint",
      "urlTemplate": "https://example.com/search?q={search_term_string}"
    },
    "query-input": "required name=search_term_string"
  }
}
```

---

## Article / BlogPosting

For blog posts and news articles.

```json
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "How to Implement Schema Markup",
  "image": "https://example.com/image.jpg",
  "datePublished": "2024-01-15T08:00:00+00:00",
  "dateModified": "2024-01-20T10:00:00+00:00",
  "author": {
    "@type": "Person",
    "name": "Jane Doe",
    "url": "https://example.com/authors/jane"
  },
  "publisher": {
    "@type": "Organization",
    "name": "Example Company",
    "logo": {
      "@type": "ImageObject",
      "url": "https://example.com/logo.png"
    }
  },
  "description": "A complete guide to implementing schema markup...",
  "mainEntityOfPage": {
    "@type": "WebPage",
    "@id": "https://example.com/schema-guide"
  }
}
```

---

## Product

For product pages (e-commerce or SaaS).

```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Premium Widget",
  "image": "https://example.com/widget.jpg",
  "description": "Our best-selling widget for professionals",
  "sku": "WIDGET-001",
  "brand": {
    "@type": "Brand",
    "name": "Example Co"
  },
  "offers": {
    "@type": "Offer",
    "url": "https://example.com/products/widget",
    "priceCurrency": "USD",
    "price": "99.99",
    "availability": "https://schema.org/InStock",
    "priceValidUntil": "2024-12-31"
  },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.8",
    "reviewCount": "127"
  }
}
```

---

## SoftwareApplication

For SaaS product pages and app landing pages.

```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "Example App",
  "applicationCategory": "BusinessApplication",
  "operatingSystem": "Web, iOS, Android",
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD"
  },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.6",
    "ratingCount": "1250"
  }
}
```

---

## FAQPage

> **Rich-result status:** Google stopped displaying FAQ rich results in May 2026. Keep `FAQPage` markup only for semantic clarity on visible Q&A sections; do not pitch it as a SERP feature.

For pages with frequently asked questions. Google stopped showing FAQ rich results on 7 May 2026 and removed the feature's documentation in June 2026. The markup is still valid schema.org and still describes visible Q&A to other consumers of structured data, so keep it where the page has a real FAQ, but do not promise an expandable result in Google or count it as a ranking lever.

```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "What is schema markup?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Schema markup is a structured data vocabulary that helps search engines understand your content..."
      }
    },
    {
      "@type": "Question",
      "name": "How do I implement schema?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "The recommended approach is to use JSON-LD format, placing the script in your page's head..."
      }
    }
  ]
}
```

---

## HowTo

> **Rich-result status:** Google retired HowTo rich results in September 2023. Optional for semantic structure only; do not promise HowTo rich snippets.

For instructional content and tutorials.

```json
{
  "@context": "https://schema.org",
  "@type": "HowTo",
  "name": "How to Add Schema Markup to Your Website",
  "description": "A step-by-step guide to implementing JSON-LD schema",
  "totalTime": "PT15M",
  "step": [
    {
      "@type": "HowToStep",
      "name": "Choose your schema type",
      "text": "Identify the appropriate schema type for your page content..."
    },
    {
      "@type": "HowToStep",
      "name": "Write the JSON-LD",
      "text": "Create the JSON-LD markup following schema.org specifications..."
    },
    {
      "@type": "HowToStep",
      "name": "Add to your page",
      "text": "Insert the script tag in your page's head section..."
    }
  ]
}
```

---

## BreadcrumbList

For any page with breadcrumb navigation.

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": "https://example.com"
    },
    {
      "@type": "ListItem",
      "position": 2,
      "name": "Blog",
      "item": "https://example.com/blog"
    },
    {
      "@type": "ListItem",
      "position": 3,
      "name": "SEO Guide",
      "item": "https://example.com/blog/seo-guide"
    }
  ]
}
```

---

## LocalBusiness

For local business location pages.

```json
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "name": "Example Coffee Shop",
  "image": "https://example.com/shop.jpg",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "123 Main Street",
    "addressLocality": "San Francisco",
    "addressRegion": "CA",
    "postalCode": "94102",
    "addressCountry": "US"
  },
  "geo": {
    "@type": "GeoCoordinates",
    "latitude": "37.7749",
    "longitude": "-122.4194"
  },
  "telephone": "+1-555-555-5555",
  "openingHoursSpecification": [
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      "opens": "08:00",
      "closes": "18:00"
    }
  ],
  "priceRange": "$$"
}
```

---

## Event

For event pages, webinars, conferences.

```json
{
  "@context": "https://schema.org",
  "@type": "Event",
  "name": "Annual Marketing Conference",
  "startDate": "2024-06-15T09:00:00-07:00",
  "endDate": "2024-06-15T17:00:00-07:00",
  "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
  "eventStatus": "https://schema.org/EventScheduled",
  "location": {
    "@type": "VirtualLocation",
    "url": "https://example.com/conference"
  },
  "description": "Join us for our annual marketing conference...",
  "offers": {
    "@type": "Offer",
    "url": "https://example.com/conference/tickets",
    "price": "199",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  },
  "organizer": {
    "@type": "Organization",
    "name": "Example Company",
    "url": "https://example.com"
  }
}
```

---

## Multiple Schema Types with @graph

Combine multiple schema types on one page.

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://example.com/#organization",
      "name": "Example Company",
      "url": "https://example.com"
    },
    {
      "@type": "WebSite",
      "@id": "https://example.com/#website",
      "url": "https://example.com",
      "name": "Example",
      "publisher": {
        "@id": "https://example.com/#organization"
      }
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://example.com/" },
        { "@type": "ListItem", "position": 2, "name": "Features", "item": "https://example.com/features" },
        { "@type": "ListItem", "position": 3, "name": "Analytics" }
      ]
    }
  ]
}
```

---

## Implementation (Next.js)

```jsx
export default function ProductPage({ product }) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.image,
    offers: {
      "@type": "Offer",
      price: product.price,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock"
    }
  };

  return (
    <>
      <Head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      </Head>
      {/* Page content */}
    </>
  );
}
```

---

## Validation Checklist

- [ ] Validates in Google Rich Results Test (renders JavaScript)
- [ ] No errors in Schema.org Validator
- [ ] Schema matches visible page content
- [ ] All required properties present
- [ ] URLs are fully qualified (not relative)
- [ ] Dates in ISO 8601 format
- [ ] Monitor Search Console Enhancements reports after deployment
