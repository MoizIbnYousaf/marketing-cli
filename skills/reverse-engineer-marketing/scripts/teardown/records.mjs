// What public records say: SEC filings, complaints at the CFPB, and bank data at the FDIC.

import { posInt } from './rows.mjs';
import { getJson, sleep } from './web.mjs';

function edgarDocUrl(cik, accession, doc) {
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replace(/-/g, '')}/${doc}`;
}

function monthRanges(months, now = new Date()) {
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    // CFPB's date_received_max is inclusive, so the range ends on the month's last day.
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
    out.push({ month: start.toISOString().slice(0, 7), min: start.toISOString().slice(0, 10), max: end.toISOString().slice(0, 10) });
  }
  return out;
}

const SEC_FORMS = new Set(['10-K', '10-Q', '8-K', 'S-1', 'S-1/A', 'F-1', '424B4', 'DEF 14A', '20-F', '6-K', 'D']);

export async function cmdFilings(name, opts) {
  const ua = opts.ua || process.env.SEC_USER_AGENT;
  if (!ua) throw new Error('SEC requires a contact in the User-Agent. Pass --ua "Your Name you@company.com" or set SEC_USER_AGENT.');
  const headers = { 'user-agent': ua };
  const out = { query: name, pulled: new Date().toISOString().slice(0, 10) };
  const tickers = Object.values(await getJson('https://www.sec.gov/files/company_tickers.json', headers));
  const q = name.toLowerCase();
  const rank = t => (t.ticker.toLowerCase() === q ? 0 : t.title.toLowerCase().startsWith(q) ? 1 : 2);
  const matches = tickers.filter(t => t.ticker.toLowerCase() === q || t.title.toLowerCase().includes(q))
    .sort((a, b) => rank(a) - rank(b)).slice(0, 5);
  out.public_matches = matches.map(m => ({ cik: m.cik_str, ticker: m.ticker, name: m.title }));
  const cik = opts.cik || matches[0]?.cik_str;
  if (cik) {
    const sub = await getJson(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`, headers);
    const r = sub.filings.recent;
    out.company = sub.name;
    out.filings = r.form.map((form, i) => ({ form, date: r.filingDate[i], url: edgarDocUrl(cik, r.accessionNumber[i], r.primaryDocument[i]) }))
      .filter(f => SEC_FORMS.has(f.form)).slice(0, posInt(opts.limit, 40, 'limit'));
  }
  try {
    const fts = await getJson(`https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${name}"`)}&forms=D`, headers);
    out.form_d = (fts.hits?.hits || []).slice(0, 20).map(h => {
      const [adsh, file] = h._id.split(':');
      return { filer: h._source.display_names?.[0], date: h._source.file_date, url: edgarDocUrl(h._source.ciks[0], adsh, file) };
    });
  } catch (err) { out.form_d = { error: err.message }; }
  out.note = 'Public companies: 10-K and 10-Q for customers, revenue, and sales and marketing spend; S-1 for the growth story; 8-K for events. Form D filings record private fundraises (often filed by the company or an SPV), with amounts and dates. Name matches can be wrong; check the filer.';
  return out;
}

const CFPB = 'https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/';

export async function cmdCfpb(name, opts) {
  const months = posInt(opts.months, 24, 'months');
  let company = opts.exact;
  const candidates = (await getJson(`${CFPB}?${new URLSearchParams({ search_term: name, field: 'company', size: '0' })}`))
    .aggregations?.company?.company?.buckets?.map(b => ({ company: b.key, complaints: b.doc_count })) || [];
  company ||= candidates[0]?.company;
  if (!company) return { query: name, candidates, note: 'No company found in the CFPB database. Try another spelling, or --exact "Company Name".' };
  const ranges = monthRanges(months);
  const monthly = [];
  for (const r of ranges) {
    const json = await getJson(`${CFPB}?${new URLSearchParams({ company, size: '0', date_received_min: r.min, date_received_max: r.max })}`);
    monthly.push({ month: r.month, complaints: json.hits?.total?.value ?? null });
    await sleep(250);
  }
  const window = await getJson(`${CFPB}?${new URLSearchParams({ company, size: '0', date_received_min: ranges[0].min, date_received_max: ranges[ranges.length - 1].max })}`);
  const top = key => (window.aggregations?.[key]?.[key]?.buckets || []).slice(0, 10).map(b => ({ [key]: b.key, complaints: b.doc_count }));
  return {
    query: name,
    company,
    candidates,
    pulled: new Date().toISOString().slice(0, 10),
    monthly,
    top_products: top('product'),
    top_issues: top('issue'),
    note: 'Complaint volume tracks customer volume and problems together; read it next to growth, not as growth. The latest month is partial.',
  };
}

export async function cmdFdic(name, opts) {
  const base = 'https://api.fdic.gov/banks';
  const inst = await getJson(`${base}/institutions?${new URLSearchParams({ search: `NAME:${name}`, fields: 'NAME,CERT,ASSET,DEP,ACTIVE,CITY,STALP,ESTYMD', limit: '25', sort_by: 'ASSET', sort_order: 'DESC' })}`);
  const banks = (inst.data || []).map(d => d.data);
  // FDIC search also matches former names, so only an active bank whose current name starts with the query is picked.
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const named = banks.filter(b => b.ACTIVE === 1 && norm(b.NAME).startsWith(norm(name)));
  const cert = opts.cert || (named.find(b => norm(b.NAME) === norm(name)) || (named.length === 1 ? named[0] : null))?.CERT;
  const out = { query: name, pulled: new Date().toISOString().slice(0, 10), matches: banks };
  if (!cert) out.needs_cert = 'No single active bank matched the name. Pick a CERT from matches and rerun with --cert.';
  if (cert) {
    const fin = await getJson(`${base}/financials?${new URLSearchParams({ filters: `CERT:${cert}`, fields: 'REPDTE,ASSET,DEP,NUMEMP', sort_by: 'REPDTE', sort_order: 'DESC', limit: String(posInt(opts.quarters, 12, 'quarters')) })}`);
    out.cert = cert;
    out.quarterly = (fin.data || []).map(d => d.data).map(q => ({ quarter: q.REPDTE, assets_thousands: q.ASSET, deposits_thousands: q.DEP, employees: q.NUMEMP })).reverse();
  }
  out.note = 'Dollar figures are in thousands. Fintechs that are not banks hold deposits at partner banks; look up the partner bank named in their disclosures. Credit unions report to the NCUA, not the FDIC.';
  return out;
}
