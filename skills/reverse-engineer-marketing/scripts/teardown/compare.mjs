// The user's domain beside others, signal by signal.

import { writeFileSync } from 'node:fs';
import { cmdDns } from './dns.mjs';
import { cmdJobs } from './jobs.mjs';
import { LOCALE, extractHero, localeOf, pathFamily, sitemapUrls } from './pages.mjs';
import { toCsv } from './rows.mjs';
import { detectIndustry, detectLinkedTools, detectTools } from './tools.mjs';
import { getPageOrArchive } from './web.mjs';

// profiles: [{ domain, signals: [...] }]. you is the user's domain, compared against the rest.
function compareMatrix(profiles, you) {
  const rivals = profiles.filter(p => p.domain !== you);
  const me = profiles.find(p => p.domain === you);
  const mine = new Set(me?.signals || []);
  const unknown = new Set(me?.unknown || []);
  const kind = s => s.split(':')[0];
  const have = {};
  for (const p of rivals) for (const s of new Set(p.signals)) (have[s] ??= []).push(p.domain);
  const rows = Object.entries(have).map(([signal, domains]) => ({ signal, domains })).sort((a, b) => b.domains.length - a.domains.length || a.signal.localeCompare(b.signal));
  const n = rivals.length;
  const out = {
    competitors: n,
    everyone: rows.filter(r => r.domains.length === n && n > 1).map(r => r.signal),
    most: rows.filter(r => r.domains.length < n && r.domains.length >= 2 && r.domains.length * 2 >= n),
    only_one: {},
  };
  for (const r of rows.filter(r => r.domains.length === 1 && n > 1)) (out.only_one[r.domains[0]] ??= []).push(r.signal);
  if (you) {
    const gaps = rows.filter(r => r.domains.length * 2 >= n && !mine.has(r.signal));
    out.you_missing = gaps.filter(r => !unknown.has(kind(r.signal))).map(r => ({ signal: r.signal, competitors: r.domains.length }));
    const unchecked = gaps.filter(r => unknown.has(kind(r.signal))).map(r => r.signal);
    if (unchecked.length) out.you_unchecked = unchecked;
    out.you_only = [...mine].filter(s => !have[s]).sort();
  }
  return out;
}

// Office mailboxes, account verifications for internal tools, and legal or archive pages say little about marketing.
const OFFICE_MAIL = new Set(['Google Workspace', 'Microsoft 365']);
const MARKETING_VERIFICATIONS = /Meta|TikTok|Pinterest|LinkedIn|HubSpot|Marketo|Pardot/;
const BOILERPLATE_FAMILY = /^\/(?:careers|jobs|legal|legals|privacy|terms|cookies?|tags?|authors?|category|categories|page)?$/;

async function profileDomain(domain) {
  const p = { domain, signals: [], errors: [], unknown: [] };
  let html = '';
  try {
    const page = await getPageOrArchive(`https://${domain}/`);
    html = page.html;
    p.source = page.source;
    const hero = extractHero(html);
    p.headline = hero.title || hero.h1;
  } catch (err) { p.errors.push(`homepage: ${err.message}`); p.unknown.push('tool'); }
  let dnsInfo = { mail: [], verifications: [], subdomains: [] };
  try { dnsInfo = await cmdDns(domain); } catch (err) { p.errors.push(`dns: ${err.message}`); p.unknown.push('email', 'verified', 'platform'); }
  const tools = html ? detectTools(html) : [];
  p.industry = html ? detectIndustry({ html, tools, linked: detectLinkedTools(html), cnames: dnsInfo.subdomains.map(s => s.cname) })[0]?.pack || null : null;
  p.signals.push(...tools.map(t => `tool: ${t}`), ...dnsInfo.mail.filter(t => !OFFICE_MAIL.has(t)).map(t => `email: ${t}`),
    ...dnsInfo.verifications.filter(t => MARKETING_VERIFICATIONS.test(t)).map(t => `verified: ${t}`),
    ...dnsInfo.subdomains.filter(s => s.tool).map(s => `platform: ${s.tool}`));
  try {
    const urls = await sitemapUrls(domain, 5000);
    p.sitemap_urls = urls.length;
    if (urls.length >= 5000) p.sitemap_capped = 'Read the first 5,000 URLs only; run site for the full count.';
    const families = {};
    for (const u of urls) families[pathFamily(u)] = (families[pathFamily(u)] || 0) + 1;
    p.page_families = Object.fromEntries(Object.entries(families).sort((a, b) => b[1] - a[1]).slice(0, 10));
    p.signals.push(...Object.entries(families).filter(([f, c]) => c >= 10 && !BOILERPLATE_FAMILY.test(f) && !LOCALE.test(f.slice(1)) && f !== '/lang').map(([f]) => `pages: ${f}`));
    p.locales = [...new Set(urls.map(localeOf).filter(Boolean))].length;
    if (p.locales) p.signals.push('pages: localized');
  } catch (err) { p.errors.push(`sitemap: ${err.message}`); p.unknown.push('pages'); }
  try {
    const jobs = await cmdJobs(domain, {});
    if (jobs.board) {
      p.open_roles = jobs.total;
      p.roles_by_function = jobs.by_function;
      p.signals.push(...Object.keys(jobs.marketing_channels).map(c => `hiring: ${c}`));
    } else p.unknown.push('hiring');
  } catch (err) { p.errors.push(`jobs: ${err.message}`); p.unknown.push('hiring'); }
  if (!p.errors.length) delete p.errors;
  if (!p.unknown.length) delete p.unknown;
  return p;
}

export async function cmdCompare(domains, opts) {
  const you = opts.you ? opts.you.replace(/^https?:\/\//, '').replace(/\/.*$/, '') : null;
  const all = [...new Set([...domains, ...(you ? [you] : [])])];
  if (all.filter(d => d !== you).length < 2) throw new Error('compare needs at least two competitor domains');
  const profiles = [];
  for (const d of all) {
    process.stderr.write(`profiling ${d}...\n`);
    profiles.push(await profileDomain(d));
  }
  const matrix = compareMatrix(profiles, you);
  if (opts.out) {
    const signals = [...new Set(profiles.flatMap(p => p.signals))].sort();
    writeFileSync(opts.out, toCsv(signals.map(s => ({ signal: s, ...Object.fromEntries(profiles.map(p => [p.domain, p.signals.includes(s) ? 'yes' : ''])) }))));
  }
  return {
    pulled: new Date().toISOString().slice(0, 10),
    you,
    ...matrix,
    profiles: profiles.map(({ signals, ...rest }) => ({ ...rest, signal_count: signals.length })),
    note: 'Signals are what each site shows from outside: scripts on the homepage, DNS records, sitemap page families with 10+ pages, and marketing roles open on a public job board. Everyone = table stakes. Only one = a bet worth checking in a full teardown. you_missing = what at least half of them do that you do not. you_unchecked = gaps in a source that could not be read for your site (homepage, DNS records, sitemap, or job board), so they are unknown, not missing. A signal nobody has may be an open lane or a dead end: check it before calling it an opportunity.',
  };
}
