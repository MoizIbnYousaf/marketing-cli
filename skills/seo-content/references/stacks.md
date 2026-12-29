# Writing the pages in the project's own way

The page must arrive as full HTML. `mktg seo health <address> --local` names pages that are empty without JavaScript.

**First look for how it is done already.** One existing page of a similar kind, its route, its data, its layout: copy that, whatever the framework. Only when there is none, choose from here. Write the choice in `.seo/config.json`:

```json
{
  "stack": "nextjs-app-router",
  "pages_root": "src/app/(marketing)",
  "data_dir": "src/data/seo",
  "sitemap": "src/app/sitemap.ts",
  "research_backend": "mktg seo | openseo | firecrawl | web | manual",
  "domain_rating_estimate": "unknown",
  "roadmap_path": "docs/seo-machine.md"
}
```

The shape that works everywhere: one data file per type, one layout per type, one entry per page. The type or schema makes a missing field break the build. Guides are the exception, each is its own document.

The product and the website in two repositories? Work in the one that holds the website.

## Next.js

App Router (`app/`):

- `app/<type>/[slug]/page.tsx` with `generateStaticParams`, and `generateMetadata` for title, description and `alternates.canonical` (Next adds no canonical by itself).
- `params` is a Promise since version 15: `const { slug } = await params`. An unknown slug ends in `notFound()`.
- `app/sitemap.ts` builds its list from the same data files, with the day each page really changed.
- Structured data in a plain `<script type="application/ld+json">`, not `next/script`, with `<` escaped: `JSON.stringify(data).replace(/</g, "\\u003c")` ([docs](https://nextjs.org/docs/app/guides/json-ld)).
- No `"use client"` on the page itself, only on the parts that react.

Pages Router (`pages/`): the same with `getStaticPaths`, `getStaticProps` and `next/head`. With both folders present, ask which one serves the site.

## Astro

- One collection per type in `src/content.config.ts`, with `defineCollection({ loader: glob({ base: "./src/content/<type>", pattern: "**/*.json" }), schema })`, `glob` from `astro/loaders` and `z` from `astro/zod`. From version 6 the old place `src/content/config.ts` and `type: "data"` stop the build ([docs](https://docs.astro.build/en/guides/upgrade-to/v6/)). An older project keeps its own way.
- `src/pages/<type>/[slug].astro` with `getStaticPaths` from `getCollection`. `entry.id` is the slug.
- Sitemap with `@astrojs/sitemap`, which needs `site` in the configuration.

## Rails

- One action and one view per type: `get "alternatives/:slug"`. The pages live in a frozen hash or a YAML file, not in a new table, unless the site has a CMS.
- With Inertia, turn server rendering on for these routes, or crawlers get an empty shell.
- The sitemap loops over the same data.

## Everything else

Hugo, Jekyll, Eleventy, Docusaurus, SvelteKit, Nuxt: a folder of Markdown or data files per type and one template, the way that framework does it.

**WordPress, Shopify, Wix, Squarespace, Webflow:** no code here to change. Write each page as a file in `content/seo/<type>/<slug>.md`, with title, description and address at the top and the text in the order of the page. The owner pastes it, or imports it as drafts. Say which template or collection to use.
