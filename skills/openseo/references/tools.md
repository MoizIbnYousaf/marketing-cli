# OpenSEO's tools

Checked against v0.1.37. If your agent app shows other names, go by what it shows. Credits are the amounts the tools name themselves.

## Free

| For | Tools |
|---|---|
| The account and the project | `whoami` (also the credits left), `list_projects`, `get_project_context` |
| Search Console, when connected there | `get_search_console_performance`, `inspect_urls`, `get_search_opportunities` (pages at place 4 to 20 that are worth improving), `get_suggested_keywords`, `list_search_console_sites` |
| Analytics, when connected there | `get_analytics_organic_overview`, `get_analytics_organic_landing_pages`, `get_analytics_conversions`, `get_analytics_traffic_acquisition` |
| Only with Google Analytics 4 | `get_google_analytics_page_performance`, `get_google_analytics_audience_breakdown`, `get_google_analytics_ecommerce_performance`, `get_google_analytics_site_search`, `get_google_analytics_measurement_health`, `list_google_analytics_properties` |
| What an audit found | `list_site_audits`, `get_audit_status`, `get_audit_issues`, `get_audit_pages`, `get_audit_lighthouse` |
| What a tracker found | `get_rank_tracker`, `get_rank_history`, `get_local_rank_tracker`, `estimate_rank_tracker_cost` |
| Saved searches | `list_saved_keywords` |
| Names of places and kinds of business | `search_serp_locations`, `list_business_categories` |
| Reports | `list_reports`, `get_report`, `get_report_format`, `list_report_templates` |

## Free, but they change the account

Projects: `create_project`, `archive_project`, `update_project_context`, `save_project_website_setup`. Searches: `save_keywords`, `remove_saved_keywords`. Trackers: `create_rank_tracker`, `archive_rank_tracker`, `pin_rank_tracking_keywords`, `remove_rank_tracking_keywords`. Google: `set_search_console_site`, `set_google_analytics_property`. Audits: `delete_site_audit`. Reports: `save_report`, `delete_report`, `save_report_template`, `delete_report_template`, `set_report_sharing`.

`submit_indexnow_urls` tells Bing, Yandex and others that pages changed. Google does not listen to it.

## Credits

| Tool | About |
|---|---|
| `get_serp_results` | 2 to 4 for each search with 10 results, 14 with 100 |
| `research_keywords` | 54 to 110 for each word you start from |
| `get_domain_overview`, `get_domain_keyword_suggestions` | 100 to 300 |
| `get_backlinks_overview` | 50 for a domain, 25 for a page |
| `get_backlinks_profile` | 30 for each page of rows |
| `get_keyword_metrics`, `get_ranked_keywords`, `find_serp_competitors` | They use credits and name no amount |
| `add_rank_tracking_keywords`, `run_rank_tracker`, `set_rank_tracker_schedule` | `estimate_rank_tracker_cost` says it first |
| Local: `search_local_businesses`, `get_local_serp_results`, `get_local_rank_grid`, `get_business_profile`, `get_business_reviews`, `get_business_updates`, `get_google_business_questions` | A grid asks once for each point |
| `research_project_website` | What the model and the searches cost |

`run_site_audit` does not say what it costs, so ask the person before you start one. It works in the background: keep its id and ask `get_audit_status`. Starting it again makes a second one.

For reading pages, web search and news, companies and people, OpenSEO has tools too. Here Firecrawl reads the web, and `lead-generation` finds companies and people.

## Answers of AI apps

OpenSEO also asks AI apps, which v0.1.6 could not: `explore_prompt`, `run_ai_visibility_check`, `get_ai_visibility_results`, `save_ai_visibility_tracker`, `set_ai_visibility_schedule`, `estimate_ai_visibility_cost` and others with `ai_visibility` in the name. They belong to the `ai-seo` skill: save each answer with `mktg aeo save`, so it counts with the others.

## Before you compare two numbers

- A domain, its subdomains, a folder and one page are four different targets. Keep the one you asked for.
- For some countries difficulty and intent do not exist. They come as null, which is not 0.
- The last two or three days of Search Console are not complete.
- Local results depend on the point they were asked from. Keep it with the answer.
