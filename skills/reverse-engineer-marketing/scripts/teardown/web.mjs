// Every request to somebody else's server. The site under study controls some of the addresses asked for here
// (sitemap lines, redirects, an apiHost), so: http(s) only, public addresses only, checked on the address DNS gives at
// connect time and on every redirect, and never more than a size cap.

import { isIP } from 'node:net';
import { lookup as dnsLookup } from 'node:dns';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { pipeline } from 'node:stream';
import https from 'node:https';
import http from 'node:http';

export const UA = 'Mozilla/5.0 (compatible; marketingskills-teardown/1.0)';
export const WAYBACK_DELAY_MS = 1500;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const MAX_BYTES = 50 * 1024 * 1024; // the sitemap protocol's own limit
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 120000;

function ipv6Groups(ip) {
  let s = ip.toLowerCase().replace(/%.*$/, '');
  const v4 = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) s = `${s.slice(0, -v4[0].length)}${((+v4[1] << 8) | +v4[2]).toString(16)}:${((+v4[3] << 8) | +v4[4]).toString(16)}`;
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const fill = s.includes('::') ? 8 - h.length - t.length : 0;
  return [...h, ...Array(fill).fill('0'), ...t].map(g => parseInt(g, 16));
}

function isPublicAddress(ip) {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b, c] = ip.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT
      || (a === 169 && b === 254) // link-local, cloud metadata
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19))
      || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  if (version !== 6) return false;
  const g = ipv6Groups(ip);
  const v4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  // ::, ::1, IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible addresses are judged by their IPv4 part.
  if (g.slice(0, 5).every(x => x === 0) && (g[5] === 0 || g[5] === 0xffff)) return isPublicAddress(v4(g[6], g[7]));
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every(x => x === 0)) return isPublicAddress(v4(g[6], g[7])); // NAT64
  if (g[0] === 0x2002) return isPublicAddress(v4(g[1], g[2])); // 6to4
  if ((g[0] & 0xe000) !== 0x2000) return false; // only global unicast (2000::/3); drops fc00::/7, fe80::/10, ff00::/8
  return !(g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8)); // Teredo, documentation
}

function guardedLookup(isAllowed) {
  return (hostname, options, callback) => {
    const opts = typeof options === 'object' && options ? options : { family: options || 0 };
    dnsLookup(hostname, { ...opts, all: true }, (err, addresses) => {
      if (err) return callback(err);
      const bad = addresses.find(a => !isAllowed(a.address));
      if (bad) return callback(new Error(`blocked ${hostname}: resolves to non-public address ${bad.address}`));
      if (opts.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

async function readCapped(res, maxBytes, url) {
  if (Number(res.headers['content-length']) > maxBytes) {
    res.destroy();
    throw new Error(`too large ${url}: over ${maxBytes} bytes`);
  }
  const encoding = String(res.headers['content-encoding'] || 'identity').trim().toLowerCase();
  const decoders = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress };
  if (encoding !== 'identity' && !decoders[encoding]) {
    res.destroy();
    throw new Error(`unsupported content-encoding ${encoding} ${url}`);
  }
  // Decoded bytes are counted, so a compressed response can't expand past the cap either.
  const body = encoding === 'identity' ? res : pipeline(res, decoders[encoding](), () => {});
  const chunks = [];
  let total = 0;
  for await (const chunk of body) {
    total += chunk.length;
    if (total > maxBytes) {
      res.destroy();
      body.destroy();
      throw new Error(`too large ${url}: over ${maxBytes} bytes`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function safeGet(url, { headers = {}, maxBytes = MAX_BYTES, isAllowed = isPublicAddress } = {}) {
  let current = new URL(url);
  for (let hop = 0; ; hop++) {
    if (current.protocol !== 'http:' && current.protocol !== 'https:') throw new Error(`blocked ${current.href}: only http and https URLs are fetched`);
    const host = current.hostname.replace(/^\[|\]$/g, '');
    // Node skips the lookup hook for IP literals, so check them here.
    if (isIP(host) && !isAllowed(host)) throw new Error(`blocked ${current.href}: non-public address`);
    const res = await new Promise((resolve, reject) => {
      const req = (current.protocol === 'https:' ? https : http).request(current, {
        headers: { 'user-agent': UA, accept: '*/*', 'accept-encoding': 'gzip, deflate, br', ...headers },
        agent: false,
        lookup: guardedLookup(isAllowed),
        timeout: TIMEOUT_MS,
      }, resolve);
      req.on('timeout', () => req.destroy(new Error(`timeout ${current.href}`)));
      req.on('error', reject);
      req.end();
    });
    if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
      res.resume();
      if (hop >= MAX_REDIRECTS) throw new Error(`too many redirects ${url}`);
      const next = new URL(res.headers.location, current);
      // Credentials, such as the GitHub token, only go to the origin they were meant for.
      if (next.origin !== current.origin) headers = Object.fromEntries(Object.entries(headers).filter(([k]) => !/^(authorization|cookie|proxy-authorization)$/i.test(k)));
      current = next;
      continue;
    }
    if (res.statusCode < 200 || res.statusCode > 299) {
      res.resume();
      throw new Error(`${res.statusCode} ${url}`);
    }
    return { body: await readCapped(res, maxBytes, url), type: String(res.headers['content-type'] || '') };
  }
}

// In the alphabet that the server or the page itself names. Older pages are not in UTF-8.
// This script also runs on its own, without mktg, so it cannot use mktg's blood/core/words/letters.blood.
function textOf({ body, type }) {
  const inPage = body.toString('latin1', 0, 4096).match(/<meta\b[^>]*charset[^>]*/i)?.[0] ?? '';
  const [, name] = `${type} ${inPage}`.match(/charset\s*=\s*["']?\s*([\w:.-]+)/i) || [];
  try { return new TextDecoder(name).decode(body); } catch { return new TextDecoder().decode(body); }
}

export async function get(url, { binary = false } = {}) {
  const got = await safeGet(url);
  return binary ? got.body : textOf(got);
}

// The server answered that there is no such page. Every other failure says nothing about the page.
export const isMissing = err => /^(?:404|410) /.test(err.message);

export async function waybackMonthly(url, months) {
  const from = new Date();
  from.setMonth(from.getMonth() - months);
  const cdx = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}&output=json&from=${from.toISOString().slice(0, 7).replace('-', '')}&filter=statuscode:200&collapse=timestamp:6&fl=timestamp,original`;
  const rows = JSON.parse((await get(cdx)) || '[]');
  return rows.slice(1).map(([timestamp, original]) => ({ timestamp, original }));
}

// onPage gets each monthly capture that can be read. When there are some and none can be read, nobody knows what they say.
export async function readCaptures(url, months, onPage) {
  const failed = [];
  let snapshots = 0;
  let why = null;
  for (const { timestamp, original } of await waybackMonthly(url, months)) {
    try {
      const html = await get(`https://web.archive.org/web/${timestamp}id_/${original}`);
      snapshots++;
      onPage(html, { month: `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}`, capture: `https://web.archive.org/web/${timestamp}/${original}` });
    } catch (err) {
      failed.push(timestamp);
      why = err;
    }
    await sleep(WAYBACK_DELAY_MS);
  }
  if (why && !snapshots) throw why;
  return { snapshots, ...(failed.length ? { failed_snapshots: failed } : {}) };
}

// Sites that block scripted fetches are read from their latest Wayback capture instead.
export async function getPageOrArchive(url) {
  try {
    return { html: await get(url), source: 'live' };
  } catch (err) {
    const snap = await getJson(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`);
    const closest = snap.archived_snapshots?.closest;
    if (!closest?.available) throw err;
    const ts = closest.timestamp;
    return { html: await get(`https://web.archive.org/web/${ts}id_/${url}`), source: `archive ${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)} (live fetch: ${err.message.split(' ')[0]})` };
  }
}

export async function getJson(url, headers = {}) {
  return JSON.parse(new TextDecoder().decode((await safeGet(url, { headers: { accept: 'application/json', ...headers } })).body));
}
