#!/usr/bin/env node
import test from "node:test";
import assert from "node:assert/strict";
import { wanted, wrongInBack, wrongInClient } from "./check-sign-in-pages.mjs";

const want = wanted();
const good = () => ({
  client_id: want.client, client_name: "marketing-cli", client_uri: new URL(want.client).origin, application_type: "native",
  grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], redirect_uris: [want.back],
  scope: want.scope.join(" "), token_endpoint_auth_method: "none", dpop_bound_access_tokens: true,
});
const client = (change = () => {}, status = 200, type = "application/json") => {
  const said = good();
  change(said);
  return wrongInClient(status, type, JSON.stringify(said), want);
};

test("the source still says what the pages need", () => {
  assert.equal(want.client, "https://www.marketing-cli.com/sign-in/bluesky-client.json");
  assert.equal(want.back, "https://www.marketing-cli.com/sign-in/bluesky");
  assert.equal(want.here, "http://127.0.0.1:18423/signed-in");
  assert.ok(want.scope.includes("atproto") && want.scope.includes("blob:video/*"));
});

test("the file that says who mktg is", () => {
  assert.deepEqual(client(), []);
  assert.deepEqual(client(() => {}, 200, "application/json; charset=utf-8"), []);
  assert.match(client(() => {}, 404)[0], /answers 404/);
  assert.match(client(() => {}, 308)[0], /without a redirect/);
  assert.match(client(() => {}, 200, "text/plain")[0], /application\/json/);
  assert.match(client((s) => delete s.token_endpoint_auth_method)[0], /token_endpoint_auth_method/);
  assert.match(client((s) => { s.dpop_bound_access_tokens = "true"; })[0], /dpop_bound_access_tokens/);
  assert.match(client((s) => { s.scope = "atproto"; })[0], /scope leaves out repo:app\.bsky\.feed\.post/);
  assert.match(client((s) => { s.redirect_uris = [`${want.back}/`]; })[0], /redirect_uris/);
  assert.match(client((s) => { s.client_uri = "https://marketing-cli.com"; })[0], /client_uri/);
  assert.deepEqual(wrongInClient(200, "application/json", "<html>", want), ["is no JSON"]);
});

test("the page that leads back to the computer", () => {
  const html = `<script>location.replace("${want.here}?" + on)</script>`;
  assert.deepEqual(wrongInBack(200, "text/html; charset=utf-8", html, want), []);
  assert.match(wrongInBack(404, "text/html", html, want)[0], /answers 404/);
  assert.match(wrongInBack(200, "text/html", "<h1>Hello</h1>", want)[0], /does not lead to/);
  // The way back may stand in a script of the website itself.
  assert.deepEqual(wrongInBack(200, "text/html", '<script src="/own.js"></script>', want, `go("${want.here}")`), []);
  for (const src of ["https://stats.example/a.js", "//stats.example/a.js", "/_vercel/insights/script.js"]) {
    assert.match(wrongInBack(200, "text/html", `${html}<script async src="${src}"></script>`, want)[0], /one-time code/);
  }
});
