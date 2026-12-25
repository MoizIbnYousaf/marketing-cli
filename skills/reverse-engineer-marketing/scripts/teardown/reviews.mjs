// What App Store reviewers write, without their names.

import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv, round1, toCsv } from './rows.mjs';
import { getJson, sleep } from './web.mjs';

// Apple's review feed: entries with a rating are reviews. Reviewer names are dropped.
function parseAppleReviews(json) {
  const entries = json.feed?.entry ? [].concat(json.feed.entry) : [];
  return entries.filter(e => e['im:rating']).map(e => ({
    id: e.id?.label || '',
    date: String(e.updated?.label || '').slice(0, 10),
    rating: Number(e['im:rating'].label),
    version: e['im:version']?.label || '',
    title: e.title?.label || '',
    text: e.content?.label || '',
  }));
}

const STOPWORDS = new Set(('a about after again all also am an and any app are as at be because been before being but by can cant could did do does dont even every for from get got had has have how i if im in into is it its ive just like make me more most my no not now of on once one only or other our out over really so some still than that the their them then there they this to too up use used using very was we were what when which while will with would you your yours its id youre thats doesnt didnt isnt wont ever much many way thing things time app apps').split(' '));

function reviewTerms(text) {
  const words = text.toLowerCase().replace(/[’']/g, '').match(/[a-z][a-z0-9]+/g) || [];
  const terms = new Set();
  for (let i = 0; i < words.length; i++) {
    if (STOPWORDS.has(words[i]) || words[i].length < 3) continue;
    terms.add(words[i]);
    if (words[i + 1] && !STOPWORDS.has(words[i + 1]) && words[i + 1].length >= 3) terms.add(`${words[i]} ${words[i + 1]}`);
  }
  return terms;
}

// Terms counted once per review. low_share and high_share compare 1-2 star reviews with 4-5 star ones.
function reviewStats(reviews, { minLow = 3 } = {}) {
  const byMonth = {};
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const low = reviews.filter(r => r.rating <= 2);
  const high = reviews.filter(r => r.rating >= 4);
  for (const r of reviews) {
    if (distribution[r.rating] != null) distribution[r.rating]++;
    if (!r.date) continue;
    const m = r.date.slice(0, 7);
    byMonth[m] ??= { month: m, reviews: 0, sum: 0, low: 0 };
    byMonth[m].reviews++;
    byMonth[m].sum += r.rating;
    if (r.rating <= 2) byMonth[m].low++;
  }
  const docFreq = list => {
    const counts = {};
    for (const r of list) for (const t of reviewTerms(`${r.title} ${r.text}`)) counts[t] = (counts[t] || 0) + 1;
    return counts;
  };
  const lowCounts = docFreq(low);
  const highCounts = docFreq(high);
  const share = (n, d) => (d ? round1((100 * n) / d) : null);
  const complaints = Object.entries(lowCounts).filter(([, n]) => n >= minLow)
    .map(([term, n]) => ({ term, low_reviews: n, low_share: share(n, low.length), high_share: share(highCounts[term] || 0, high.length) }))
    .filter(t => t.high_share == null || t.low_share > t.high_share)
    .sort((a, b) => b.low_reviews - a.low_reviews || a.term.localeCompare(b.term));
  // A two-word term usually says more than its single words, so drop words that only appear inside a listed pair.
  const pairs = complaints.filter(t => t.term.includes(' '));
  const terms = complaints.filter(t => t.term.includes(' ') || !pairs.some(p => p.term.split(' ').includes(t.term) && p.low_reviews === t.low_reviews));
  return {
    reviews: reviews.length,
    average: reviews.length ? round1(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) : null,
    distribution,
    by_month: Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month))
      .map(({ month, reviews: n, sum, low: l }) => ({ month, reviews: n, average: round1(sum / n), low_share: share(l, n) })),
    complaint_terms: terms.slice(0, 25),
    recent_low: low.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15)
      .map(r => ({ date: r.date, rating: r.rating, title: r.title, text: r.text.length > 300 ? `${r.text.slice(0, 300)}...` : r.text })),
  };
}

export async function cmdReviews(name, opts) {
  if (!name && !opts.from && !opts['app-id']) throw new Error('reviews needs an app name, --app-id, or --from reviews.csv');
  if (opts.from) {
    const rows = parseCsv(readFileSync(opts.from, 'utf8')).map(r => ({ date: String(r.date || '').slice(0, 10), rating: Number(r.rating), title: r.title || '', text: r.text || '' }))
      .filter(r => r.rating >= 1 && r.rating <= 5);
    return { source: opts.from, pulled: new Date().toISOString().slice(0, 10), ...reviewStats(rows), note: 'Stats from your CSV (date,rating,title,text). Say where it came from and when in the write-up.' };
  }
  const country = String(opts.country || 'us').toLowerCase();
  const out = { query: name, country, pulled: new Date().toISOString().slice(0, 10) };
  const fields = a => ({ app_id: a.trackId, name: a.trackName, seller: a.sellerName, seller_url: a.sellerUrl || null, rating: a.averageUserRating, ratings: a.userRatingCount, released: String(a.releaseDate || '').slice(0, 10), last_update: String(a.currentVersionReleaseDate || '').slice(0, 10) });
  let app;
  if (opts['app-id']) {
    app = (await getJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(opts['app-id'])}&country=${country}`)).results?.[0];
    if (!app) throw new Error(`No App Store app with id ${opts['app-id']} in ${country}`);
  } else {
    const results = (await getJson(`https://itunes.apple.com/search?${new URLSearchParams({ term: name, entity: 'software', country, limit: '5' })}`)).results || [];
    out.candidates = results.map(fields);
    const host = u => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');
    app = opts.domain ? results.find(r => host(r.sellerUrl) === host(opts.domain)) : results[0];
    if (!app) return { ...out, note: opts.domain ? `No result's seller site matches ${opts.domain}. Pick an app_id from candidates and rerun with --app-id.` : 'No App Store app found. Try another name or --app-id.' };
  }
  out.app = fields(app);
  const reviews = [];
  let pages = 0;
  let feedError = null;
  for (let page = 1; page <= 10; page++) {
    let json;
    try { json = await getJson(`https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${app.trackId}/sortby=mostrecent/json`); } catch (err) { feedError = `page ${page}: ${err.message}`; break; }
    const batch = parseAppleReviews(json);
    if (!batch.length) break;
    reviews.push(...batch);
    pages = page;
    await sleep(300);
  }
  if (opts.out) writeFileSync(opts.out, toCsv(reviews.map(({ date, rating, version, title, text }) => ({ date, rating, version, title, text }))));
  Object.assign(out, reviewStats(reviews));
  out.feed_capped = pages === 10;
  if (feedError) {
    out.feed_error = feedError;
    out.partial = true;
    out.warning = pages ? `The review feed failed after ${pages} page(s), so these stats cover only the newest ${reviews.length} reviews. Rerun later before using them.` : 'The review feed failed before any reviews loaded. These are not real stats: rerun later.';
  }
  out.note = 'App Store reviews with text, newest first, for one country. The feed stops at 500, so when feed_capped is true the oldest month is partial and a busy app may cover only days. ratings in app is the lifetime count for this country, including ratings without text. If no seller domain was given, the first search result was used: check app.seller. For Google Play, Trustpilot, or G2, export reviews with a scraping tool or the platform\'s API to date,rating,title,text and run reviews --from file.csv.';
  if (!opts['app-id'] && !opts.domain) out.check = 'Matched by name only. Confirm app.seller is the target, or rerun with --domain target.com.';
  return out;
}
