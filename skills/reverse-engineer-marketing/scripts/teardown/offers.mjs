// What a shop sells, which experiments run, and which tracked phone numbers it shows.

import { writeFileSync } from 'node:fs';
import { SCRIPT_STYLE, stripTags } from './pages.mjs';
import { posInt, toCsv } from './rows.mjs';
import { SIGNATURES, detectTools } from './tools.mjs';
import { get, getJson, getPageOrArchive, sleep } from './web.mjs';

function extractPhones(html) {
  const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };
  const tel = [...html.matchAll(/href=["']tel:([^"']+)["']/gi)].map(m => decode(m[1]).replace(/[^\d+]/g, ''));
  const text = stripTags(html.replace(SCRIPT_STYLE, ' '));
  const shown = [...text.matchAll(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g)].map(m => m[0].replace(/[^\d+]/g, ''));
  return [...new Set([...tel, ...shown])];
}

function utmTestUrls(url) {
  const variants = [
    ['(none)', {}],
    ['google-ads', { utm_source: 'google', utm_medium: 'cpc', gclid: 'test' }],
    ['google-organic', { utm_source: 'google', utm_medium: 'organic' }],
    ['meta-ads', { utm_source: 'facebook', utm_medium: 'paid', fbclid: 'test' }],
    ['bing-ads', { utm_source: 'bing', utm_medium: 'cpc', msclkid: 'test' }],
    ['gbp', { utm_source: 'gbp', utm_medium: 'organic' }],
  ];
  return variants.map(([label, params]) => {
    const u = new URL(url);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    return { label, url: u.toString() };
  });
}

function optimizelyNames(js) {
  return [...new Set([...js.matchAll(/"name"\s*:\s*"([^"]{3,120})"/g)].map(m => m[1]))].slice(0, 150);
}

function growthbookKeys(html) {
  const key = html.match(/["'](sdk-[A-Za-z0-9]{8,})["']/)?.[1] || null;
  const host = html.match(/apiHost["']?\s*[:=]\s*["'](https:\/\/[^"']+)["']/)?.[1] || 'https://cdn.growthbook.io';
  return { key, host };
}

function summarizeGrowthbook(json) {
  if (json.encryptedFeatures) return { encrypted: true, features: [] };
  const features = Object.entries(json.features || {}).map(([key, f]) => ({
    feature: key,
    experiments: (f.rules || []).filter(r => r.variations).map(r => r.key || r.name || '(unnamed)'),
  }));
  return { encrypted: false, features };
}

export async function cmdShopify(domain, opts) {
  const maxPages = posInt(opts.pages, 20, 'pages');
  const products = [];
  let complete = false;
  let stoppedAt = null;
  for (let page = 1; page <= maxPages; page++) {
    let json;
    try { json = await getJson(`https://${domain}/products.json?limit=250&page=${page}`); } catch (err) {
      if (page === 1) throw new Error(`products.json not available (${err.message}). The store may not be on Shopify or may block it.`);
      stoppedAt = { page, error: err.message };
      break;
    }
    if (!json.products?.length) { complete = true; break; }
    products.push(...json.products);
    await sleep(500);
  }
  const rows = products.map(p => {
    const prices = (p.variants || []).map(v => Number(v.price)).filter(Number.isFinite);
    return {
      handle: p.handle,
      title: p.title,
      type: p.product_type || '',
      vendor: p.vendor || '',
      created: (p.created_at || '').slice(0, 10),
      published: (p.published_at || '').slice(0, 10),
      min_price: prices.length ? Math.min(...prices) : '',
      max_price: prices.length ? Math.max(...prices) : '',
      on_sale: (p.variants || []).some(v => Number(v.compare_at_price) > Number(v.price)),
      variants: (p.variants || []).length,
      tags: (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).join('|'),
    };
  });
  if (opts.out) writeFileSync(opts.out, toCsv(rows));
  const byMonth = {};
  for (const r of rows) if (r.created) byMonth[r.created.slice(0, 7)] = (byMonth[r.created.slice(0, 7)] || 0) + 1;
  const types = {};
  for (const r of rows) types[r.type || '(none)'] = (types[r.type || '(none)'] || 0) + 1;
  let bestsellers = null;
  try {
    const html = await get(`https://${domain}/collections/all?sort_by=best-selling`);
    bestsellers = [...new Set([...html.matchAll(/\/products\/([a-z0-9][a-z0-9-]*)/gi)].map(m => m[1].toLowerCase()))].slice(0, 30);
  } catch {}
  let apps = null;
  try { apps = detectTools(await get(`https://${domain}/`)).filter(t => SIGNATURES.find(s => s.tool === t && ['ecommerce', 'payments', 'testing', 'lifecycle'].includes(s.group))); } catch {}
  return {
    domain,
    pulled: new Date().toISOString().slice(0, 10),
    products: rows.length,
    complete,
    ...(stoppedAt ? { stopped_at: stoppedAt } : {}),
    ...(!complete && !stoppedAt ? { truncated_at_pages: maxPages } : {}),
    on_sale: rows.filter(r => r.on_sale).length,
    created_by_month: Object.fromEntries(Object.entries(byMonth).sort()),
    product_types: Object.fromEntries(Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 20)),
    bestsellers_in_order: bestsellers,
    apps,
    note: 'created is when the product was added to the store; published can be reset by relaunches. Bestseller order comes from the store\'s own best-selling sort, which some themes override. Hidden and unlisted products are not included. null means the page could not be read.',
  };
}

export async function cmdExperiments(domain) {
  const { html, source } = await getPageOrArchive(`https://${domain}/`);
  const tools = detectTools(html).filter(t => SIGNATURES.find(s => s.tool === t && s.group === 'testing'));
  const out = { domain, pulled: new Date().toISOString().slice(0, 10), source, tools };
  const opt = html.match(/cdn\.optimizely\.com\/js\/(\d+)\.js/);
  if (opt) {
    try {
      out.optimizely = { snippet: `https://cdn.optimizely.com/js/${opt[1]}.js`, names: optimizelyNames(await get(`https://cdn.optimizely.com/js/${opt[1]}.js`)) };
    } catch (err) { out.optimizely = { error: err.message }; }
  }
  const gb = growthbookKeys(html);
  if (gb.key) {
    try { out.growthbook = { client_key: gb.key, ...summarizeGrowthbook(await getJson(`${gb.host}/api/features/${gb.key}`)) }; } catch (err) { out.growthbook = { error: err.message }; }
  }
  out.note = 'Optimizely names include experiments, pages, audiences, and events; read them for test themes. Other tools keep configs server-side or need a user context, so only their presence is reported. Many sites load these tools through a tag manager, so check in a browser too.';
  return out;
}

export async function cmdPhones(url) {
  const { html, source } = await getPageOrArchive(url);
  return {
    url,
    source,
    pulled: new Date().toISOString().slice(0, 10),
    numbers_in_html: extractPhones(html),
    call_tracking: detectTools(html).filter(t => SIGNATURES.find(s => s.tool === t && s.group === 'call-tracking')),
    browser_check: utmTestUrls(url),
    note: 'Call tracking swaps numbers in the browser after the page loads, so the HTML shows only the default. Open each browser_check URL in a fresh session and record the number shown. A different number per source means that channel is tracked separately.',
  };
}
