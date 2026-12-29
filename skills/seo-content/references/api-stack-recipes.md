# Compound Research Recipes

One source answers one question. These four recipes join a few to answer what a keyword database cannot. Run the steps in order.

**Tools:** `firecrawl_search` and `firecrawl_scrape` (no key needed, daily limit), or the host's own web search and page reading. `gh` for open source. OpenSEO for measured numbers. DeepWiki if it is connected.

| You want | Recipe |
|---|---|
| Real complaints, for use-case page openings | 1 |
| A full profile of an open source competitor | 2 |
| A person to write to about a link | 3 |
| To hear about new competitors | 4 |

---

## Recipe 1: What people complain about now

1. Search the last month (`tbs: "qdr:m"`) on Reddit, Hacker News, YouTube and niche forums: `<category> (frustrating OR problem OR "struggling with" OR alternative)`. Keep threads with several replies or a concrete problem. Skip promotion.
2. Pull the verb phrase out of each complaint and group the ones that match. Five to ten groups is normal.
   - "I keep losing track of..." becomes "keep losing track of X"
   - "Why is X so hard?" becomes "X being hard"
3. Search each group's phrase once more without a date. A group with one noisy post is not a group.
4. Open 2 or 3 threads for the top groups with `firecrawl_scrape` and copy the exact words, with their links, for the page's problem section.
5. Turn each group into a `/for/<audience or job>` page or the opening of a guide. Save `{ cluster, sources[], page_type, draft_h1, draft_lede }`.

**Why:** keyword reports lag. People complain about a new problem before they search for it by name.

## Recipe 2: An open source competitor, whole

1. The repository, together:
   ```
   gh repo view <owner/repo> --json description,homepageUrl,stargazerCount,forkCount,createdAt,updatedAt
   gh api repos/<owner/repo>/readme --jq '.content' | base64 -d
   gh api "repos/<owner/repo>/releases?per_page=100" --jq 'length'
   ```
2. If DeepWiki is connected: `read_wiki_structure`, then the 3 to 5 most useful sections.
3. If a company stands behind it, read its home, pricing and customers pages.
4. Search `"<brand>" review` and `"<brand>" alternative`, and read what users hold against it.
5. Save one block per competitor in `.seo/keyword-research.json`:
   ```json
   {
     "slug": "<slug>",
     "github": { "stars": 0, "last_release": "", "releases": 0 },
     "positioning": "<from the README>",
     "pricing": "<free, freemium or paid, with prices>",
     "weaknesses_cited": ["<what reviewers say, with a link>"],
     "differentiators": ["<what they stress>"],
     "our_win_angles": ["<where we are better>"]
   }
   ```

The profile also belongs in `brand/competitors.md`, which the `competitive-intel` skill writes.

## Recipe 3: Someone to write to

1. Start from `listicles` and `guest_posts` in `.seo/backlink-targets.json`.
2. Open each page and read the byline. No byline: search `site:<domain> author <topic>`, or read the about page.
3. Search `"<name>" "<publication>"` for their role and public profile.
4. Search `"<name>" "<topic>"` for the last year and read their newest piece. That is your reason to write.
5. Add to the entry:
   ```json
   "prospect": {
     "name": "...", "role": "...", "public_profile": "...",
     "recent_focus": "...", "pitch_angle": "..."
   }
   ```

Never guess an email address. A public contact page is enough. The `direct-response-copy` skill (cold-email mode) writes the message.

## Recipe 4: New competitors

1. Before each new batch, read `last_surveillance_check` in `.seo/config.json`.
2. Search `new <category> tool`, `<category> launch` and `site:producthunt.com <category>` with `tbs: "qdr:m"`, or `qdr:w` for a weekly run. Drop names already in `brand/competitors.md`.
3. Search each new name for the last month. Fewer than 5 separate mentions: ignore it for now.
4. Sort: the same promise as ours, propose an alternatives page. Close by, propose a comparison. Otherwise one line under "Watching".
5. Save the date as `last_surveillance_check`, and hand direct overlaps back to `/cmo`, which can have `brand/competitors.md` updated.

To run it every week, use the `marketing-loops` skill.

---

## Do not repeat work

Save to `.seo/<recipe>-cache.json`. Run Recipes 1 and 4 at most weekly, Recipe 2 every 30 days per competitor, Recipe 3 once per round of letters. Opening a page costs more than searching, so open only the ones you will use.
