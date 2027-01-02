#!/usr/bin/env node
// Free-source collection and analysis for a growth teardown. Node 18+, no dependencies.
// Run with no arguments for usage.

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cmdAdoption } from './teardown/adoption.mjs';
import { adLibraryLinks, cmdScAds } from './teardown/ads.mjs';
import { cmdCompare } from './teardown/compare.mjs';
import { cmdDns, cmdSubdomains } from './teardown/dns.mjs';
import { cmdJobs } from './teardown/jobs.mjs';
import { cmdDiff, cmdMoves } from './teardown/moves.mjs';
import { cmdExperiments, cmdPhones, cmdShopify } from './teardown/offers.mjs';
import { cmdHero, cmdHistory, cmdSite, cmdSitemapGrowth } from './teardown/pages.mjs';
import { cmdCfpb, cmdFdic, cmdFilings } from './teardown/records.mjs';
import { cmdReviews } from './teardown/reviews.mjs';
import { cmdDetect, cmdStack } from './teardown/tools.mjs';

function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) opts[key] = true;
      else { opts[key] = next; i++; }
    } else pos.push(argv[i]);
  }
  return { pos, opts };
}

const USAGE = `teardown.mjs: free-source collection and analysis for reverse-engineer-marketing

Commands:
  site <domain> [--limit 20000] [--out urls.csv]   Sitemap URLs grouped by path family
  stack <domain> [--months 24]                    Ad, analytics, testing, referral, and lifecycle
                                                  scripts by first month seen in Wayback captures
  history <url> [--months 24]                     Months a page's prices changed (pricing history)
  hero <url> [--months 24]                        Months the headline, title, or meta description changed
  sitemap-growth <domain> [--months 24] [--sitemap url]
                                                  Sitemap size and page families by month from Wayback
  dns <domain>                                    Mail tools, domain verifications, and platforms behind
                                                  common marketing subdomains, from DNS records
  subdomains <domain> [--all]                     Subdomains in certificate logs with first-seen dates,
                                                  preview and staging names filtered out unless --all
  detect <domain>                                 Likely industry packs, with the reasons
  shopify <domain> [--pages 20] [--out products.csv]
                                                  Public Shopify catalog with dates, bestseller order, apps
  experiments <domain>                            Client-side A/B testing tools and readable test configs
  phones <url>                                    Phone numbers, call-tracking tools, and UTM URLs to check
  filings <company> [--ua "Name email"] [--cik n] SEC filings for public companies and Form D raises
  cfpb <company> [--months 24] [--exact "Name"]   CFPB consumer complaints by month, top products and issues
  fdic <bank> [--cert n] [--quarters 12]          FDIC quarterly assets, deposits, and employees
  jobs <domain|name> [--ats greenhouse|lever|ashby --board slug [--region eu]] [--out jobs.csv]
                                                  Open roles from public job boards: functions, marketing
                                                  channels being hired for, tools named, languages, locations
  compare <domain> <domain> [...] [--you yours.com] [--out matrix.csv]
                                                  Side by side: tools, email platforms, page families, and
                                                  marketing hiring; what everyone does, what only one does,
                                                  and what you are missing
  adoption [--npm pkg] [--pypi pkg] [--github owner/repo] [--months 24] [--out adoption.csv]
                                                  Monthly npm and PyPI downloads and GitHub stars over time
                                                  (star history needs GITHUB_TOKEN)
  reviews <app name> | --app-id id [--domain example.com] [--country us] [--out reviews.csv]
  reviews --from reviews.csv                      App Store reviews (or any date,rating,title,text CSV):
                                                  volume and rating by month, complaint terms, recent low ones
  ads <name> [--domain example.com]               Public ad library links for each network
  sc-ads <name> [--domain example.com] [--page-id id] [--country US] [--dry-run]
                                                  Active Meta, Google, and TikTok ads via ScrapeCreators
                                                  (needs SCRAPECREATORS_API_KEY)
  moves --moves moves.csv --traffic traffic.csv [--out moves-vs-growth.csv]
                                                  Lift per cluster of moves and leading channels
  diff --old previous.csv --new moves.csv [--out new-moves.csv]
                                                  Moves in the new log that were not in the old one

CSV columns:
  moves.csv    date,channel,kind,move,reach,link,evidence
  traffic.csv  month,visits,brand_searches   (one source for the whole series)

Output is JSON on stdout.`;

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, opts } = parseArgs(rest);
  const domain = (pos[0] || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (['site', 'stack', 'history', 'hero', 'sitemap-growth', 'dns', 'subdomains', 'ads', 'sc-ads', 'detect', 'shopify', 'experiments', 'phones', 'filings', 'cfpb', 'fdic', 'jobs'].includes(cmd) && !pos[0]) {
    console.log(USAGE);
    process.exitCode = 1;
    return;
  }
  let result;
  switch (cmd) {
    case 'site': result = await cmdSite(domain, opts); break;
    case 'stack': result = await cmdStack(domain, opts); break;
    case 'history': result = await cmdHistory(pos[0], opts); break;
    case 'hero': result = await cmdHero(pos[0], opts); break;
    case 'sitemap-growth': result = await cmdSitemapGrowth(domain, opts); break;
    case 'dns': result = await cmdDns(domain); break;
    case 'subdomains': result = await cmdSubdomains(domain, opts); break;
    case 'ads': result = adLibraryLinks(pos[0], opts.domain); break;
    case 'sc-ads': result = await cmdScAds(pos[0], opts); break;
    case 'detect': result = await cmdDetect(domain); break;
    case 'shopify': result = await cmdShopify(domain, opts); break;
    case 'experiments': result = await cmdExperiments(domain); break;
    case 'phones': result = await cmdPhones(pos[0].startsWith('http') ? pos[0] : `https://${pos[0]}`); break;
    case 'filings': result = await cmdFilings(pos[0], opts); break;
    case 'cfpb': result = await cmdCfpb(pos[0], opts); break;
    case 'fdic': result = await cmdFdic(pos[0], opts); break;
    case 'compare': result = await cmdCompare(pos.map(d => d.replace(/^https?:\/\//, '').replace(/\/.*$/, '')), opts); break;
    case 'adoption': result = await cmdAdoption(opts); break;
    case 'reviews': result = await cmdReviews(pos[0], opts); break;
    case 'jobs': result = await cmdJobs(pos[0].includes('.') ? domain : pos[0], opts); break;
    case 'moves': result = cmdMoves(opts); break;
    case 'diff': result = cmdDiff(opts); break;
    default:
      console.log(USAGE);
      if (cmd) process.exitCode = 1;
      return;
  }
  console.log(JSON.stringify(result, null, 2));
}

// Node names this file by its real path. Some installers link the folder, so the path that was typed is another one.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch(err => {
    console.log(JSON.stringify({ error: err.message }));
    process.exitCode = 1;
  });
}
