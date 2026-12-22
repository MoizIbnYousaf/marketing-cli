// Unit and loopback integration tests for marketing-cli v0.9.0 flows
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GlobalFlags } from "../src/types";
import { handler as brandHandler, isEphemeralUrl } from "../src/commands/brand";
import { handler as indexHandler } from "../src/commands/index";
import { handler as emailHandler, sanitizeEmailHtml } from "../src/commands/email";
import { handler as mediaHandler } from "../src/commands/media";
import { handler as adHandler, parseImageDimensions } from "../src/commands/ad";
import { handler as lintHandler } from "../src/commands/lint";
import { handler as toolHandler } from "../src/commands/tool";
import { emptySentMarker as postizEmpty, sentMarkerKey as postizKey } from "../src/core/publish/postiz/markers";
import { sentMarkerKey } from "../src/core/publish/markers";
import { uploadTypefullyMedia } from "../src/core/publish/typefully-media";
import { publishTypefully } from "../src/core/publish/typefully";

let dir: string;
const mkFlags = (overrides: Partial<GlobalFlags> = {}): GlobalFlags => ({
  json: true,
  dryRun: false,
  fields: [],
  cwd: dir,
  jsonInput: undefined,
  ...overrides,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "mktg-v09-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("shared markers & Postiz re-export compatibility", () => {
  test("postiz markers re-export keeps exact key and catalog shape", () => {
    expect(postizKey("camp", "hello", ["b", "a"])).toBe(sentMarkerKey("camp", "hello", ["a", "b"]));
    expect(sentMarkerKey("camp", "hello", ["a"], ["h1"])).not.toBe(sentMarkerKey("camp", "hello", ["a"], ["h2"]));
    expect(postizEmpty("camp")).toEqual({ version: 1, campaign: "camp", catalog: "postiz", sent: {} });
  });
});

describe("Typefully v2 media 3-step upload & marker idempotency", () => {
  test("executes POST upload init, PUT raw bytes without Bearer, GET poll until ready", async () => {
    const imgPath = join(dir, "shot.png");
    await writeFile(imgPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]));
    const calls: string[] = [];
    let putHadAuth = false;
    let uploadCount = 0;
    let putHadContentType = false;
    let pollCount = 0;

    const server = Bun.serve({
      port: 0,
      fetch: async (req) => {
        const u = new URL(req.url);
        calls.push(`${req.method} ${u.pathname}`);
        if (req.method === "POST" && u.pathname === "/v2/social-sets/42/media/upload") {
          return Response.json({ media_id: "m99", upload_url: `http://127.0.0.1:${server.port}/put/m99` });
        }
        if (req.method === "PUT" && u.pathname === "/put/m99") {
          uploadCount++;
          putHadContentType = req.headers.has("content-type");
          putHadAuth = Boolean(req.headers.get("authorization"));
          return new Response(null, { status: 200 });
        }
        if (req.method === "GET" && u.pathname === "/v2/social-sets/42/media/m99") {
          pollCount++;
          return Response.json({ status: pollCount >= 2 ? "ready" : "processing" });
        }
        if (req.method === "POST" && u.pathname === "/v2/social-sets/42/drafts") {
          const body = await req.json() as { platforms: { x: { posts: Array<{ media_ids?: string[] }> } } };
          expect(body.platforms.x.posts[0]?.media_ids).toEqual(["m99"]);
          return Response.json({ id: "d100", status: "draft" });
        }
        return Response.json({ error: "not found" }, { status: 404 });
      },
    });

    const savedBase = process.env.TYPEFULLY_API_BASE;
    const savedKey = process.env.TYPEFULLY_API_KEY;
    const savedSet = process.env.TYPEFULLY_SOCIAL_SET_ID;
    try {
      const up = await uploadTypefullyMedia({
        apiBase: `http://127.0.0.1:${server.port}/v2`,
        apiKey: "k-test",
        socialSetId: "42",
        filePath: "shot.png",
        cwd: dir,
        pollIntervalMs: 1,
      });
      expect(up.ok).toBe(true);
      if (up.ok) expect(up.mediaId).toBe("m99");
      expect(putHadAuth).toBe(false);
      expect(putHadContentType).toBe(false);

      // Idempotent publishTypefully with cwd + campaign skips duplicate send
      process.env.TYPEFULLY_API_BASE = `http://127.0.0.1:${server.port}/v2`;
      process.env.TYPEFULLY_API_KEY = "k-test";
      process.env.TYPEFULLY_SOCIAL_SET_ID = "42";
      pollCount = 2;
      const item = { type: "social" as const, adapter: "typefully", content: "launch post", metadata: { media_paths: ["shot.png"] } };
      const r1 = await publishTypefully([item], true, false, { cwd: dir, campaign: "c1" });
      expect(r1.drafts).toBe(1);
      const r2 = await publishTypefully([item], true, false, { cwd: dir, campaign: "c1" });
      expect(r2.results[0]?.status).toBe("skipped");
      expect(uploadCount).toBe(2); // Standalone upload plus the first publish, with no upload on replay.
    } finally {
      server.stop(true);
      if (savedBase === undefined) delete process.env.TYPEFULLY_API_BASE; else process.env.TYPEFULLY_API_BASE = savedBase;
      if (savedKey === undefined) delete process.env.TYPEFULLY_API_KEY; else process.env.TYPEFULLY_API_KEY = savedKey;
      if (savedSet === undefined) delete process.env.TYPEFULLY_SOCIAL_SET_ID; else process.env.TYPEFULLY_SOCIAL_SET_ID = savedSet;
    }
  });
});

describe("mktg tool dispatcher", () => {
  test("lists all 12 curated Corey MIT CLIs and boolean env status", async () => {
    const res = await toolHandler(["--list"], mkFlags());
    expect(res.ok).toBe(true);
    if (res.ok) {
      const tools = (res.data as { tools: Array<{ name: string }> }).tools;
      expect(tools.length).toBe(12);
      expect(tools.map((t) => t.name)).toContain("google-search-console");
      expect(tools.map((t) => t.name)).toContain("resend");
    }
  });
});

describe("mktg brand refs, research, evidence --strict & claims compatibility", () => {
  test("rejects ephemeral URLs, enforces idempotency replay/conflict and SHA lock", async () => {
    expect(isEphemeralUrl("https://cdn.example.com/a.png?X-Amz-Signature=abc")).toBe(true);
    expect(isEphemeralUrl("https://docs.example.com/brand?utm_source=x")).toBe(false);

    const eph = await brandHandler(["refs", "add", "bad", "--category", "brand-design", "--source", "https://cdn.example.com/a.png?token=secret"], mkFlags());
    expect(eph.ok).toBe(false);
    if (!eph.ok) expect(eph.error.code).toBe("EPHEMERAL_URL_REJECTED");

    await mkdir(join(dir, "brand"), { recursive: true });
    await writeFile(join(dir, "brand", "voice-profile.md"), "# Voice\n[Documented] Direct tone (source: brand/voice-profile.md).\n");

    const add1 = await brandHandler(["refs", "add", "voice-ref", "--title", "Voice", "--category", "brand-design", "--source", "brand/voice-profile.md", "--idempotency-key", "k1"], mkFlags());
    expect(add1.ok).toBe(true);
    const sha = add1.ok ? (add1.data as { ref: { sha256: string } }).ref.sha256 : "";

    const replay = await brandHandler(["refs", "add", "voice-ref", "--title", "Voice", "--category", "brand-design", "--source", "brand/voice-profile.md", "--idempotency-key", "k1"], mkFlags());
    expect(replay.ok).toBe(true);
    if (replay.ok) expect((replay.data as { replayed: boolean }).replayed).toBe(true);

    const badSha = await brandHandler(["refs", "rename", "voice-ref", "New Title", "--expected-sha", "deadbeef"], mkFlags());
    expect(badSha.ok).toBe(false);
    if (!badSha.ok) expect(badSha.error.code).toBe("CONFLICT");

    const okRename = await brandHandler(["refs", "rename", "voice-ref", "Voice v2", "--expected-sha", sha], mkFlags());
    expect(okRename.ok).toBe(true);

    const verify = await brandHandler(["refs", "verify", "--strict"], mkFlags());
    expect(verify.ok).toBe(true);

    const scan = await brandHandler(["refs", "scan"], mkFlags());
    expect(scan.ok).toBe(true);
    if (scan.ok) expect((scan.data as { readOnly: boolean }).readOnly).toBe(true);
  });

  test("research init, check duplicate canonicalFactKey & Calculated formula, blind-review strips conclusions", async () => {
    const init = await brandHandler(["research", "init", "q1-churn", "--question", "Why did churn rise?", "--depth", "focused"], mkFlags());
    expect(init.ok).toBe(true);

    const packPath = join(dir, "brand", "research", "q1-churn", "evidence-pack.json");
    const pack = JSON.parse(await readFile(packPath, "utf8")) as Record<string, unknown>;
    pack.evidence = [
      { evidenceId: "E-001", sourceId: "S-1", originalLink: "https://a.example", locator: "p1", recordDate: "2026-12-01", question: "q", observation: "obs1", supportsOrContradicts: "supports", limitations: "none", canonicalFactKey: "fact-dup" },
      { evidenceId: "E-002", sourceId: "S-2", originalLink: "https://b.example", locator: "p2", recordDate: "2026-12-02", question: "q", observation: "obs1 copy", supportsOrContradicts: "supports", limitations: "none", canonicalFactKey: "fact-dup" },
    ];
    pack.findings = [
      { findingId: "F-001", question: "q", finding: "Churn up 5%", basis: "Calculated", evidenceIds: ["E-001"], formulaAndAssumptions: "", caveats: "", status: "interim" },
    ];
    await writeFile(packPath, JSON.stringify(pack, null, 2));

    const badCheck = await brandHandler(["research", "check", "q1-churn"], mkFlags());
    expect(badCheck.ok).toBe(false);

    const blind = await brandHandler(["research", "blind-review-packet", "q1-churn"], mkFlags());
    expect(blind.ok).toBe(true);
    if (blind.ok) {
      expect((blind.data as Record<string, unknown>).findings).toBeUndefined();
      expect((blind.data as { rawEvidence: unknown[] }).rawEvidence).toHaveLength(2);
    }
  });

  test("evidence --strict catches unattributed [Documented] and preserves brand claims contract", async () => {
    await mkdir(join(dir, "brand"), { recursive: true });
    await writeFile(join(dir, "brand", "voice-profile.md"), "# Voice\n[Documented] No source listed here.\n");
    await writeFile(join(dir, "brand", "landscape.md"), "# Landscape\n\n## Claims Blacklist\n| Claim | Why Wrong | Instead |\n| --- | --- | --- |\n| unlimited free | untrue | free tier |\n");

    const ev = await brandHandler(["evidence", "--strict"], mkFlags());
    expect(ev.ok).toBe(false);
    if (!ev.ok) expect(ev.error.code).toBe("EVIDENCE_STRICT_FAILED");

    const cl = await brandHandler(["claims"], mkFlags());
    expect(cl.ok).toBe(true);
    if (cl.ok) expect((cl.data as { claims: Array<{ claim: string }> }).claims[0]?.claim).toBe("unlimited free");
  });
});

describe("mktg index", () => {
  test("build, --check, query, and status", async () => {
    await mkdir(join(dir, "brand"), { recursive: true });
    await writeFile(join(dir, "brand", "voice-profile.md"), "# Direct Voice\n[Documented] Keep it crisp (brand/voice-profile.md).\n");

    const b = await indexHandler(["build"], mkFlags());
    expect(b.ok).toBe(true);
    const c = await indexHandler(["build", "--check"], mkFlags());
    expect(c.ok).toBe(true);
    const q = await indexHandler(["query", "voice", "--type", "brand"], mkFlags());
    expect(q.ok).toBe(true);
    if (q.ok) expect((q.data as { count: number; readFull: boolean }).readFull).toBe(true);
    const st = await indexHandler(["status"], mkFlags());
    expect(st.ok).toBe(true);
  });
});

describe("mktg email studio", () => {
  test("sanitizer strips scripts/handlers/remote CSS and neutralizes hrefs", () => {
    const out = sanitizeEmailHtml(
      `<html><head><link rel="stylesheet" href="https://evil.example/a.css"><style>@import url("https://evil.example/b.css");</style></head><body><script>alert(1)</script><a href="javascript:alert(2)" onclick="evil()">Go</a><img src="data:image/png;base64,aa" alt="pic"></body></html>`,
      { imagesOff: true },
    );
    expect(out.sanitized).not.toContain("<script");
    expect(out.sanitized).not.toContain("onclick");
    expect(out.sanitized).toContain('data-preview-href="#blocked-js"');
    expect(out.sanitized).toContain('data-images-off="true"');
  });

  test("idempotency, SHA conflict, versions --diff, snapshot, and qa reader-state", async () => {
    await mkdir(join(dir, "brand"), { recursive: true });
    await writeFile(join(dir, "brand", "landscape.md"), "# Landscape\n\n## Claims Blacklist\n| Claim | Why | Instead |\n| --- | --- | --- |\n| guaranteed roi | false | measured outcomes |\n");
    const html1 = join(dir, "v1.html");
    const html2 = join(dir, "v2.html");
    await writeFile(html1, `<html><body><p>Welcome aboard. Save 20% this week.</p><a href="https://example.app/start">Start</a><footer>Unsubscribe</footer></body></html>`);
    await writeFile(html2, `<html><body><p>Thanks for attending! Guaranteed ROI.</p><a href="https://example.app/start">Start</a><footer>Unsubscribe</footer></body></html>`);

    const n1 = await emailHandler(["new", "welcome", "--file", html1, "--subject", "Save 20%", "--preheader", "Quick start", "--idempotency-key", "em1"], mkFlags());
    expect(n1.ok).toBe(true);
    const sha1 = n1.ok ? (n1.data as { sha256: string }).sha256 : "";

    const nr = await emailHandler(["new", "welcome", "--file", html1, "--idempotency-key", "em1"], mkFlags());
    expect(nr.ok).toBe(true);
    if (nr.ok) expect((nr.data as { replayed: boolean }).replayed).toBe(true);

    const conflict = await emailHandler(["save", "welcome", "--file", html2, "--expected-sha", "bad"], mkFlags());
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.error.code).toBe("VERSION_CONFLICT");

    const s2 = await emailHandler(["save", "welcome", "--file", html2, "--expected-sha", sha1], mkFlags());
    expect(s2.ok).toBe(true);

    const diff = await emailHandler(["versions", "welcome", "--diff", "1..2"], mkFlags());
    expect(diff.ok).toBe(true);
    if (diff.ok) expect((diff.data as { diff: string }).diff).toContain("Thanks for attending");

    const snap = await emailHandler(["snapshot", "welcome", "--images-off"], mkFlags());
    expect(snap.ok).toBe(true);
    if (snap.ok) {
      const sheet = await readFile((snap.data as { contactSheet: string }).contactSheet, "utf8");
      expect(sheet).toContain("Approximate layout preview only");
    }

    const qaFail = await emailHandler(["qa", "welcome", "--reader-state", JSON.stringify({ whyNow: "signup", confirmedAction: "registered", nextAction: "open app" })], mkFlags());
    expect(qaFail.ok).toBe(false);
  });
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

describe("mktg media (real ffmpeg lavfi)", () => {
  test.skipIf(!hasFfmpeg)("probe, check, encode, loudnorm, sample, readability on synthetic 2s clip", async () => {
    const src = join(dir, "src.mp4");
    const enc = join(dir, "enc.mp4");
    const norm = join(dir, "norm.mp4");
    const gen = spawnSync("ffmpeg", [
      "-y", "-f", "lavfi", "-i", "color=c=blue:s=320x240:r=30:d=2",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", src,
    ], { encoding: "utf8" });
    expect(gen.status).toBe(0);

    const pr = await mediaHandler(["probe", src], mkFlags());
    expect(pr.ok).toBe(true);
    const encRes = await mediaHandler(["encode", src, enc, "--preset", "x", "--fps", "30"], mkFlags());
    expect(encRes.ok).toBe(true);
    if (encRes.ok) expect((encRes.data as { verified: boolean }).verified).toBe(true);

    const lnRes = await mediaHandler(["loudnorm", enc, norm], mkFlags());
    expect(lnRes.ok).toBe(true);

    const sampRes = await mediaHandler(["sample", enc, "--out", join(dir, "samples"), "--count", "4"], mkFlags());
    expect(sampRes.ok).toBe(true);
    if (sampRes.ok) expect((sampRes.data as { verificationScope: string }).verificationScope).toBe("sampled-frames-only");

    const rdRes = await mediaHandler(["readability", enc], mkFlags());
    expect(rdRes.ok).toBe(true);
    if (rdRes.ok) expect((rdRes.data as { manualVisualCheckRequired: boolean }).manualVisualCheckRequired).toBe(true);
  });
});

describe("mktg ad & mktg lint copy", () => {
  test("ad direction gate, Jaccard divergence, lockedAssets tamper, PNG header dims, legalApproval", async () => {
    const asset = join(dir, "logo.png");
    // Minimal 1x1 PNG header bytes (valid signature + IHDR 1080x1080)
    const pngBuf = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngBuf, 0);
    pngBuf.writeUInt32BE(13, 8);
    pngBuf.write("IHDR", 12, "ascii");
    pngBuf.writeUInt32BE(1080, 16);
    pngBuf.writeUInt32BE(1080, 20);
    await writeFile(asset, pngBuf);
    expect(parseImageDimensions(pngBuf)).toEqual({ format: "png", width: 1080, height: 1080 });

    const init = await adHandler(["init", "spring", "--direction", "Minimal demo proof", "--brand-assets", "logo.png"], mkFlags());
    expect(init.ok).toBe(true);
    const blocked = await adHandler(["render", "spring"], mkFlags({ dryRun: true }));
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe("DIRECTION_UNCONFIRMED");

    await adHandler(["concept", "add", "spring", "--id", "c1", "--angle-type", "proof", "--title", "Speed", "--premise", "Launch campaigns faster with clean local brand memory", "--visual-idea", "Terminal showing instant check", "--headline", "Launch faster locally", "--body", "Keep all brand rules in git.", "--cta", "Try now", "--caption", "Short caption."], mkFlags());
    const c2 = await adHandler(["concept", "add", "spring", "--id", "c2", "--angle-type", "proof", "--title", "Speed 2", "--premise", "Launch campaigns faster with clean local brand memory", "--visual-idea", "Terminal showing instant check", "--headline", "Launch faster locally", "--body", "Keep rules in git.", "--cta", "Try now", "--caption", "One. Two. Three."], mkFlags());
    expect(c2.ok).toBe(true);
    if (c2.ok) expect((c2.data as { warnings: string[] }).warnings.length).toBeGreaterThan(0);

    const pack = await adHandler(["pack", "spring"], mkFlags());
    expect(pack.ok).toBe(true);
    if (pack.ok) expect((pack.data as { legalApproval: string }).legalApproval).toBe("not-claimed");

    // Tamper locked asset
    await writeFile(asset, Buffer.concat([pngBuf, Buffer.from("tampered")]));
    const chk = await adHandler(["check", "spring"], mkFlags());
    expect(chk.ok).toBe(false);
  });

  test("mktg lint copy catches em dashes, unresolved markers, claims, numerics, duplicates, meta-commentary", async () => {
    await mkdir(join(dir, "brand"), { recursive: true });
    await writeFile(join(dir, "brand", "landscape.md"), "# Landscape\n\n## Claims Blacklist\n| Claim | Why | Instead |\n| --- | --- | --- |\n| zero risk | untrue | low risk |\n");
    const draft = join(dir, "draft.md");
    await writeFile(
      draft,
      [
        "status: final",
        "# [Draft] Launch",
        "This has an em dash \u2014 here and [TO FILL OUT].",
        "We offer zero risk and 42% faster growth.",
        "As requested in the prompt, here is your revised draft.",
        "Our local workflow keeps brand files completely versioned inside your git repository.",
        "Our local workflow keeps brand files completely versioned inside your git repository.",
      ].join("\n"),
    );
    const res = await lintHandler(["copy", "draft.md"], mkFlags());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("LINT_FAILED");
  });
});
