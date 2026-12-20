# SEO Audit: Architecture & Schema Modes

## Mode: Architecture

Plan website structure including page hierarchy, navigation, URL patterns, and internal linking.

### Context Gathering

1. **Business**: What does the company do? Who are the audiences? Top 3 site goals?
2. **Current State**: New site or restructuring? What's broken? URLs to preserve?
3. **Site Type**: SaaS, content/blog, e-commerce, docs, hybrid, small business?
4. **Scale**: How many pages exist or planned? Most important pages?

### Site Type Starting Points

| Site Type | Typical Depth | Key Sections | URL Pattern |
|-----------|--------------|--------------|-------------|
| SaaS marketing | 2-3 levels | Home, Features, Pricing, Blog, Docs | `/features/name`, `/blog/slug` |
| Content/blog | 2-3 levels | Home, Blog, Categories, About | `/blog/slug`, `/category/slug` |
| E-commerce | 3-4 levels | Home, Categories, Products, Cart | `/category/subcategory/product` |
| Documentation | 3-4 levels | Home, Guides, API Reference | `/docs/section/page` |
| Hybrid SaaS+content | 3-4 levels | Home, Product, Blog, Resources, Docs | `/product/feature`, `/blog/slug` |
| Small business | 1-2 levels | Home, Services, About, Contact | `/services/name` |

**For full page hierarchy templates**: See [references/architecture-patterns.md](architecture-patterns.md)

### The 3-Click Rule

Users should reach any important page within 3 clicks from the homepage. Go as flat as possible while keeping navigation clean. If a nav dropdown has 20+ items, add a level of hierarchy.

### URL Design Principles

1. **Readable by humans** — `/features/analytics` not `/f/a123`
2. **Hyphens, not underscores** — `/blog/seo-guide` not `/blog/seo_guide`
3. **Reflect hierarchy** — URL path matches site structure
4. **Consistent trailing slash** — pick one and enforce
5. **Lowercase always**
6. **Short but descriptive**

### Navigation Design

| Nav Type | Purpose | Rules |
|----------|---------|-------|
| Header | Primary navigation | 4-7 items max, CTA rightmost, logo links to home |
| Footer | Secondary links, legal | Organize into 3-5 themed columns |
| Sidebar | Section navigation (docs, blog) | Collapsible, search at top, sticky on scroll |
| Breadcrumbs | Current location in hierarchy | Mirror URL path, all segments linked except current |

### Internal Linking Strategy

| Type | Purpose |
|------|---------|
| Navigational | Move between sections (header, footer, sidebar) |
| Contextual | Related content within text |
| Hub-and-spoke | Connect cluster content to pillar page |
| Cross-section | Connect related pages across sections |

**Rules**: No orphan pages. Descriptive anchor text. 5-10 internal links per 1000 words. Link to important pages more often. Use breadcrumbs.

### Architecture Output

Deliver these artifacts:
1. **Page Hierarchy** (ASCII tree with URLs)
2. **Visual Sitemap** (Mermaid diagram with nav zones)
3. **URL Map Table** (page, URL, parent, nav location, priority)
4. **Navigation Spec** (header items, footer sections, sidebar, breadcrumbs)
5. **Internal Linking Plan** (hub pages, cross-section links, orphan audit)

---

## Mode: Schema

Implement schema.org structured data using JSON-LD to enable rich results in search.

### Context Needed

1. **Page Type** — What kind of page? What's the primary content?
2. **Current State** — Any existing schema? Errors?
3. **Goals** — Which rich results are you targeting?

### Core Principles

1. **Accuracy first** — Schema must accurately represent page content
2. **Use JSON-LD** — Google-recommended, place in `<head>` or end of `<body>`
3. **Follow Google's guidelines** — Only markup Google supports
4. **Validate everything** — Test before deploying

### Common Schema Types

| Type | Use For | Required Properties |
|------|---------|-------------------|
| Organization | Company homepage/about | name, url |
| WebSite | Homepage (search box) | name, url |
| Article | Blog posts, news | headline, image, datePublished, author |
| Product | Product pages | name, image, offers |
| SoftwareApplication | SaaS/app pages | name, offers |
| FAQPage | FAQ content (no Google rich result since May 2026; keep for visible Q&A only) | mainEntity (Q&A array) |
| HowTo | Tutorials (deprecated for Google rich results since September 2023; use only if needed semantically) | name, step |
| BreadcrumbList | Any page with breadcrumbs | itemListElement |
| LocalBusiness | Local business pages | name, address |
| Event | Events, webinars | name, startDate, location |

### Multiple Schema Types

Combine using `@graph`:

```json
{
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "..." },
    { "@type": "WebSite", "..." },
    { "@type": "BreadcrumbList", "..." }
  ]
}
```

### Validation Tools

- **Google Rich Results Test**: https://search.google.com/test/rich-results (renders JavaScript)
- **Schema.org Validator**: https://validator.schema.org/
- **Search Console**: Enhancements reports

**For complete JSON-LD code examples**: See [references/schema-templates.md](schema-templates.md)

### Schema Output

```json
// Full JSON-LD code block ready to paste
{
  "@context": "https://schema.org",
  "@type": "...",
  // Complete markup
}
```

**Testing checklist:**
- [ ] Validates in Rich Results Test
- [ ] No errors or warnings
- [ ] Matches page content
- [ ] All required properties included

---
