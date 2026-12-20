# Exa Semantic Research Reference

Use Exa MCP (`web_search_exa`, `web_search_advanced_exa`, `web_fetch_exa`) or HTTP API (`EXA_API_KEY`) for open-ended discovery, competitor pages, and known-URL extraction.

## Endpoints
- **Search (`POST https://api.exa.ai/search`)**: Semantic web search with `query`, `type: "auto" | "neural" | "fast"`, `numResults`, `includeDomains`, `excludeDomains`, `startPublishedDate`, and `contents: { text: true, highlights: true }`.
- **Contents (`POST https://api.exa.ai/contents`)**: Extract clean text, summaries, and highlights from known URLs (`urls: [...]`). Prefer for known target pages instead of re-searching.

## Company & Competitor Workflow
1. Search category and competitor domains with `includeDomains` or `category: "company"`.
2. Pull pricing, docs, changelog, and positioning pages via Contents.
3. Record every URL, retrieval date, and claim tier (`Documented` / `Observed` / `Inferred`) in `brand/research/<slug>/sources.csv` and `brand/competitors.md`.
4. Never commit API keys or save expiring signed URLs as canonical references.
