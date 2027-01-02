#!/usr/bin/env node
// The one-press sign-in to Bluesky needs two pages on the website. Bluesky reads the first one to learn who mktg is, and
// sends the browser to the second one afterwards. When one is missing, nobody can sign in, so no release goes out then.
// What the pages have to say comes from the program itself, so the two cannot drift apart.
//
//   node scripts/check-sign-in-pages.mjs                            the real website
//   node scripts/check-sign-in-pages.mjs --at http://127.0.0.1:3551  a stand-in for it
//
// The rules: https://atproto.com/specs/oauth, "Client ID Metadata Document" and "Request Fields" (read on 2027-01-01).
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8");

/** What the program sends, taken from its source. */
export function wanted() {
  const door = read("blood/core/send/bluesky/door.blood");
  const one = (text, pattern, what) => {
    const found = text.match(pattern);
    if (!found) throw new Error(`${what} is no longer where this check looks for it`);
    return found[1];
  };
  const words = (name) =>
    [...one(door, new RegExp(`fn ${name}\\(\\) -> Vec<str> \\{ \\[(.*)\\] \\}`), `fn ${name}`).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const port = one(read("blood/core/send/signins.blood"), /const PORT: str = "(\d+)"/, "PORT");
  return {
    client: one(door, /const CLIENT_ID: str = "([^"]+)"/, "CLIENT_ID"),
    back: one(door, /const RETURN_PAGE: str = "([^"]+)"/, "RETURN_PAGE"),
    scope: [...words("needed"), ...words("for_video")],
    here: `http://127.0.0.1:${port}/signed-in`,
  };
}

/** What is wrong with the file that says who mktg is. */
export function wrongInClient(status, type, text, want) {
  if (status !== 200) return [`answers ${status}. It has to be 200, without a redirect`];
  const wrong = [];
  if (!/^application\/json\s*(;|$)/i.test(type)) wrong.push(`is sent as "${type}". It has to be application/json`);
  let said;
  try {
    said = JSON.parse(text);
  } catch {
    return [...wrong, "is no JSON"];
  }
  const has = (name, value) => Array.isArray(said[name]) && said[name].includes(value);
  const same = (name, value) => {
    if (said[name] !== value) wrong.push(`${name} has to be ${JSON.stringify(value)} and is ${JSON.stringify(said[name])}`);
  };
  same("client_id", want.client);
  same("application_type", "native");
  same("token_endpoint_auth_method", "none");
  same("dpop_bound_access_tokens", true);
  for (const [name, value] of [["redirect_uris", want.back], ["response_types", "code"], ["grant_types", "authorization_code"], ["grant_types", "refresh_token"]]) {
    if (!has(name, value)) wrong.push(`${name} has to hold ${value}`);
  }
  const scope = String(said.scope ?? "").split(" ");
  for (const word of want.scope) if (!scope.includes(word)) wrong.push(`scope leaves out ${word}`);
  if (said.client_uri !== undefined && URL.parse(said.client_uri)?.origin !== new URL(want.client).origin) {
    wrong.push(`client_uri has to be on ${new URL(want.client).origin}`);
  }
  return wrong;
}

/** The scripts a page loads, as whole addresses. */
export const scripts = (html, url) => [...html.matchAll(/<script[^>]*\ssrc\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => new URL(m[1], url));
/** The website's own, and no counter of visitors: those send the address of the page along, and it holds a one-time code. */
export const isOurs = (script, url) => script.origin === new URL(url).origin && !/^\/_vercel\//.test(script.pathname);

/** What is wrong with the page that leads back to the computer. `code`: what its own scripts say. */
export function wrongInBack(status, type, text, want, code = "", url = want.back) {
  if (status !== 200) return [`answers ${status}. It has to be 200, without a redirect`];
  const wrong = [];
  if (!/^text\/html\s*(;|$)/i.test(type)) wrong.push(`is sent as "${type}". It has to be text/html`);
  if (!(text + code).includes(want.here)) wrong.push(`does not lead to ${want.here}`);
  for (const script of scripts(text, url)) {
    if (!isOurs(script, url)) wrong.push(`loads ${script.href}. The address of this page holds a one-time code, so nobody else's script may see it`);
  }
  return wrong;
}

async function get(url) {
  for (let left = 3; ; left--) {
    try {
      const r = await fetch(url, { redirect: "manual", headers: { accept: "application/json, text/html" }, signal: AbortSignal.timeout(15_000) });
      if (r.status < 500 || left === 1) return [r.status, r.headers.get("content-type") ?? "", await r.text()];
    } catch (e) {
      if (left === 1) return ["nothing", "", String(e.cause?.message ?? e.message)];
    }
    await new Promise((done) => setTimeout(done, 2_000));
  }
}

async function main() {
  const at = process.argv.indexOf("--at");
  const there = (url) => (at < 0 ? url : new URL(new URL(url).pathname, process.argv[at + 1]).href);
  const want = wanted();
  const [client, back] = [there(want.client), there(want.back)];
  const wrong = wrongInClient(...(await get(client)), want).map((one) => `${client} ${one}`);
  const page = await get(back);
  let code = "";
  for (const script of scripts(page[2], back)) if (isOurs(script, back)) code += (await get(script.href))[2];
  wrong.push(...wrongInBack(...page, want, code, back).map((one) => `${back} ${one}`));
  if (wrong.length > 0) {
    console.error(`check-sign-in-pages FAILED (${wrong.length}). Nobody can sign in to Bluesky with one press until this is repaired on the website:`);
    for (const one of wrong) console.error(`  - ${one}`);
    process.exit(1);
  }
  console.log("check-sign-in-pages OK: both pages for the Bluesky sign-in are there and say what the program needs");
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) await main();
