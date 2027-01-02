#!/usr/bin/env node
// tools/clis/meta-ads.js against a server on this computer that refuses what Meta's documentation says it refuses
// in the version that the tool names. Nothing leaves the computer.
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

const TOOL = path.join(import.meta.dirname, "..", "tools", "clis", "meta-ads.js");
/** https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/versioning, read on 2027-01-01. */
const CURRENT = "v27.0";
const OBJECTIVES = ["OUTCOME_APP_PROMOTION", "OUTCOME_AWARENESS", "OUTCOME_ENGAGEMENT", "OUTCOME_LEADS", "OUTCOME_SALES", "OUTCOME_TRAFFIC"];
/** The fields in the reference of each object, as far as a tool for reading ads may want them. */
const FIELDS = {
  adaccounts: ["id", "name", "account_status"],
  campaigns: ["id", "name", "status", "objective", "daily_budget"],
  adsets: ["id", "name", "status", "targeting", "daily_budget", "bid_amount"],
  ads: ["id", "name", "status", "creative"],
  insights: ["impressions", "clicks", "spend", "actions", "cost_per_action_type"],
  customaudiences: ["id", "name", "approximate_count_lower_bound", "approximate_count_upper_bound"],
};

const no = (message) => [400, { error: { message, type: "OAuthException", code: 100 } }];
function answer(method, url, body) {
  const [version, ...rest] = url.pathname.slice(1).split("/");
  if (version !== CURRENT) return no(`${version} is not the current version`);
  const kind = rest.at(-1);
  if (method === "GET") {
    const unknown = (url.searchParams.get("fields") ?? "").split(",").filter((name) => !FIELDS[kind]?.includes(name));
    return unknown.length > 0 ? no(`Tried accessing nonexisting field (${unknown.join(", ")})`) : [200, { data: [{ id: "1" }] }];
  }
  if (kind === "campaigns") {
    if (!OBJECTIVES.includes(body.objective)) return no("Objective is invalid. Use one of the outcome objectives");
    if (!Array.isArray(body.special_ad_categories)) return no("special_ad_categories is required");
    if (typeof body.is_adset_budget_sharing_enabled !== "boolean") return no("is_adset_budget_sharing_enabled is required without a campaign budget");
    return [200, { id: "9" }];
  }
  if (kind === "customaudiences") {
    const spec = typeof body.lookalike_spec === "string" ? JSON.parse(body.lookalike_spec) : body.lookalike_spec;
    if (spec.country || spec.location_spec) return no("lookalike_spec.country and location_spec are no longer accepted");
    if (!["similarity", "reach"].includes(spec.type) || !body.origin_audience_id || body.subtype !== "LOOKALIKE") return no("lookalike_spec does not match");
    return [200, { id: "9" }];
  }
  return ["ACTIVE", "PAUSED", "DELETED", "ARCHIVED"].includes(body.status) ? [200, { success: true }] : no("status is invalid");
}

let server;
let asked = [];
before(async () => {
  server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (part) => (text += part)).on("end", () => {
      const url = new URL(req.url, "http://localhost");
      const body = text ? JSON.parse(text) : undefined;
      asked.push({ method: req.method, path: url.pathname, body, key: req.headers.authorization });
      const [status, said] = answer(req.method, url, body);
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(said));
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
});
after(() => server.close());

/** Runs the tool with every call to Meta turned to the server here. */
function run(...args) {
  asked = [];
  const turned = `const real = fetch; globalThis.fetch = (url, o) => real(String(url).replace("https://graph.facebook.com", "http://127.0.0.1:${server.address().port}"), o)`;
  return new Promise((done) => {
    const child = spawn(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(turned)}`, TOOL, ...args], {
      env: { PATH: process.env.PATH, META_ACCESS_TOKEN: "not-a-real-one", META_AD_ACCOUNT_ID: "act_42" },
    });
    let out = "";
    child.stdout.on("data", (part) => (out += part));
    child.on("close", (status) => done({ status, said: JSON.parse(out) }));
  });
}

for (const args of [
  ["accounts", "list"],
  ["campaigns", "list"],
  ["campaigns", "insights", "--id", "7"],
  ["campaigns", "create", "--name", "Spring", "--objective", "OUTCOME_SALES"],
  ["campaigns", "update", "--id", "7", "--status", "PAUSED"],
  ["adsets", "list"],
  ["ads", "list", "--adset-id", "8"],
  ["audiences", "list"],
  ["audiences", "create-lookalike", "--source-id", "5"],
]) {
  test(`${args[0]} ${args[1]} is a call that the current version takes`, async () => {
    const { status, said } = await run(...args);
    assert.equal(said.error, undefined, JSON.stringify(said));
    assert.equal(status, 0);
    assert.equal(asked.length, 1);
    assert.equal(asked[0].key, "Bearer not-a-real-one");
  });
}

test("an objective from before the outcomes is refused here, with the six that work", async () => {
  const { status, said } = await run("campaigns", "create", "--name", "Spring", "--objective", "CONVERSIONS");
  assert.equal(status, 1);
  for (const one of OBJECTIVES) assert.ok(said.error.includes(one));
  assert.equal(asked.length, 0);
});

test("a country for a lookalike audience is refused here, with where to choose it", async () => {
  const { status, said } = await run("audiences", "create-lookalike", "--source-id", "5", "--country", "US");
  assert.equal(status, 1);
  assert.match(said.error, /ad set/);
  assert.equal(asked.length, 0);
});

test("a new campaign starts paused", async () => {
  await run("campaigns", "create", "--name", "Spring", "--objective", "OUTCOME_LEADS");
  assert.equal(asked[0].body.status, "PAUSED");
});
