// What a page says, how that changed, and what kinds of pages a site has.

import { gunzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { posInt, toCsv } from './rows.mjs';
import { MAX_BYTES, WAYBACK_DELAY_MS, get, isMissing, readCaptures, sleep, waybackMonthly } from './web.mjs';

// Script and style blocks, including end tags with whitespace or junk such as `</script >`.
export const SCRIPT_STYLE = /<script\b[^>]*>[\s\S]*?<\/script[^>]*>|<style\b[^>]*>[\s\S]*?<\/style[^>]*>/gi;

// &amp; is decoded last, so `&amp;lt;` stays the literal text `&lt;` instead of becoming `<`.
export const decodeEntities = s => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
export const stripTags = s => decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function extractHero(html) {
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const description = decodeEntities(
    html.match(/<meta[^>]+name=["']description["'][^>]*content=(["'])([\s\S]*?)\1/i)?.[2] ||
    html.match(/<meta[^>]+content=(["'])([\s\S]*?)\1[^>]*name=["']description["']/i)?.[2] || ''
  ).trim();
  const h1 = stripTags(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  return { title, description, h1 };
}

function countLocs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
}

export const LOCALE = /^[a-z]{2}(-[a-z]{2,4})?$/i;

export function localeOf(url) {
  try {
    const seg = new URL(url).pathname.split('/').filter(Boolean)[0];
    return seg && LOCALE.test(seg) ? seg.toLowerCase() : null;
  } catch {
    return null;
  }
}

// Locale prefixes (/de/, /pt-br/) are skipped so translated copies group with their family.
export function pathFamily(url) {
  try {
    const segs = new URL(url).pathname.split('/').filter(Boolean);
    if (segs.length && LOCALE.test(segs[0])) segs.shift();
    return segs.length ? `/${segs[0].toLowerCase()}` : '/';
  } catch {
    return '(invalid)';
  }
}

// A .gz sitemap is decompressed with the same cap, so a small gzip bomb is skipped, not expanded.
function decodeSitemap(buf, url, maxBytes = MAX_BYTES) {
  return (url.endsWith('.gz') ? gunzipSync(buf, { maxOutputLength: maxBytes }) : buf).toString('utf8');
}

export async function sitemapUrls(domain, limit) {
  const base = `https://${domain}`;
  let roots = [];
  let unread = null;
  const failed = err => { if (!isMissing(err)) unread = err; };
  try {
    const robots = await get(`${base}/robots.txt`);
    roots = [...robots.matchAll(/^sitemap:\s*(\S+)/gim)].map(m => m[1]);
  } catch (err) { failed(err); }
  if (!roots.length) roots = [`${base}/sitemap.xml`];
  const queue = [...roots];
  const urls = new Set();
  const visited = new Set();
  while (queue.length && visited.size < 50 && urls.size < limit) {
    const sm = queue.shift();
    if (visited.has(sm)) continue;
    visited.add(sm);
    let xml;
    try {
      const buf = await get(sm, { binary: true });
      xml = decodeSitemap(buf, sm);
    } catch (err) {
      failed(err);
      continue;
    }
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
    if (/<sitemapindex/i.test(xml)) queue.push(...locs);
    else for (const l of locs) urls.add(l);
  }
  // "No pages" is only true when every map was there to read, or is not there at all.
  if (!urls.size && unread) throw unread;
  return [...urls].slice(0, limit);
}

export async function cmdSite(domain, opts) {
  const urls = await sitemapUrls(domain, posInt(opts.limit, 20000, 'limit'));
  const families = {};
  for (const u of urls) families[pathFamily(u)] = (families[pathFamily(u)] || 0) + 1;
  const locales = [...new Set(urls.map(localeOf).filter(Boolean))].sort();
  const rows = Object.entries(families).sort((a, b) => b[1] - a[1]).map(([family, pages]) => ({ family, pages }));
  if (opts.out) writeFileSync(opts.out, toCsv(urls.map(url => ({ url, family: pathFamily(url), locale: localeOf(url) || '' }))));
  return { domain, pulled: new Date().toISOString().slice(0, 10), urls: urls.length, locales, families: rows };
}

const PRICE = /[$€£]\s?\d+(?:[.,]\d+)*(?:\s?\/\s?(?:mo(?:nth)?|yr|year|users?|seats?)\b)?|\d+(?:[.,]\d+)*\s?€(?!\d)/gi;

export async function cmdHistory(url, opts) {
  const changes = [];
  const noPrices = [];
  let prev = null;
  const read = await readCaptures(url, posInt(opts.months, 24, 'months'), (html, { month, capture }) => {
    const text = html.replace(SCRIPT_STYLE, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const prices = [...new Set(text.match(PRICE) || [])];
    const sig = prices.join(' ');
    if (!prices.length) noPrices.push(month);
    else if (sig !== prev) {
      changes.push({ month, capture, prices: prices.slice(0, 20) });
      prev = sig;
    }
  });
  return { url, pulled: new Date().toISOString().slice(0, 10), ...read, note: 'Rows are months where the set of prices on the page changed. Open each capture to read what changed. Months in no_prices had no readable prices, often because the page renders prices with JavaScript.', changes, no_prices: noPrices };
}

export async function cmdHero(url, opts) {
  const changes = [];
  let prev = null;
  const read = await readCaptures(url, posInt(opts.months, 24, 'months'), (html, { month, capture }) => {
    const hero = extractHero(html);
    const sig = `${hero.h1}|${hero.title}|${hero.description}`;
    if ((hero.h1 || hero.title) && sig !== prev) {
      changes.push({ month, capture, ...hero });
      prev = sig;
    }
  });
  return { url, pulled: new Date().toISOString().slice(0, 10), ...read, note: 'Rows are months where the headline, title, or meta description changed. Open the capture to read the full hero and the logo wall.', changes };
}

export async function cmdSitemapGrowth(domain, opts) {
  const months = posInt(opts.months, 24, 'months');
  const sitemapUrl = opts.sitemap || `${domain}/sitemap.xml`;
  const snaps = await waybackMonthly(sitemapUrl.replace(/^https?:\/\//, ''), months);
  const rows = [];
  for (const s of snaps) {
    const month = `${s.timestamp.slice(0, 4)}-${s.timestamp.slice(4, 6)}`;
    try {
      const xml = await get(`https://web.archive.org/web/${s.timestamp}id_/${s.original}`);
      let urls = countLocs(xml);
      let children = 0;
      let failed = 0;
      if (/<sitemapindex/i.test(xml)) {
        const childUrls = urls.slice(0, 25);
        children = childUrls.length;
        urls = [];
        for (const child of childUrls) {
          try { urls.push(...countLocs(await get(`https://web.archive.org/web/${s.timestamp}id_/${child}`))); } catch { failed++; }
          await sleep(WAYBACK_DELAY_MS);
        }
      }
      if (children && failed === children) {
        rows.push({ month, urls: null, child_sitemaps: children, error: 'no child sitemap readable' });
      } else {
        const families = {};
        for (const u of urls) families[pathFamily(u)] = (families[pathFamily(u)] || 0) + 1;
        // A partial count is a floor, not a drop in pages.
        rows.push({ month, urls: urls.length, child_sitemaps: children, ...(failed ? { failed_children: failed, incomplete: true } : {}), families });
      }
    } catch {
      rows.push({ month, urls: null, error: 'capture unreadable' });
    }
    await sleep(WAYBACK_DELAY_MS);
  }
  const firstSeen = {};
  for (const r of rows) for (const f of Object.keys(r.families || {})) firstSeen[f] ??= r.month;
  return {
    domain,
    pulled: new Date().toISOString().slice(0, 10),
    note: 'URL counts per monthly capture of the sitemap. family_first_seen dates when each page family first appeared in an archived sitemap; families seen in the first month were already there. Large sitemap indexes are capped at 25 child sitemaps per month.',
    family_first_seen: firstSeen,
    months: rows.map(({ families, ...r }) => r),
  };
}
