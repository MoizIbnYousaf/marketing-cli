#!/usr/bin/env node
// Compares the addresses in the program with PRIVACY.md: whatever mktg, Studio or a tool can contact has to be named
// there. An address that is not in the list below fails, so a new service cannot be left out by mistake.
//
//   node scripts/check-privacy.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** What PRIVACY.md calls the service behind an address that the program contacts. */
export const CONTACTED = {
  "accounts.google.com": "YouTube (Google)",
  "analyticsadmin.googleapis.com": "Google Analytics",
  "analyticsdata.googleapis.com": "Google Analytics",
  "api.beehiiv.com": "Beehiiv",
  "api.convertkit.com": "Kit",
  "api.dataforseo.com": "DataForSEO",
  "api.dub.co": "Dub",
  "api.elevenlabs.io": "ElevenLabs",
  "api.github.com": "GitHub",
  "api.linkedin.com": "LinkedIn",
  "api.moz.com": "Moz",
  "api.paddle.com": "Paddle",
  "api.postiz.com": "Postiz",
  "api.resend.com": "Resend",
  "api.telegram.org": "Telegram",
  "api.tolt.com": "Tolt",
  "api.typefully.com": "Typefully",
  "api.umami.is": "Umami",
  "api.x.com": "X",
  "app.openseo.so": "app.openseo.so",
  "bsky.social": "Bluesky",
  "discord.com": "Discord",
  "github.com": "GitHub",
  "googleads.googleapis.com": "Ads",
  "graph.facebook.com": "Meta Ads",
  "graph.instagram.com": "Instagram",
  "graph.threads.com": "Threads",
  "hooks.slack.com": "Slack",
  "indexnow.yep.com": "Yep",
  "mcp.firecrawl.dev": "mcp.firecrawl.dev",
  "oauth2.googleapis.com": "YouTube (Google)",
  "plausible.io": "Plausible",
  "plc.directory": "plc.directory",
  "public.api.bsky.app": "public.api.bsky.app",
  "registry.npmjs.org": "npm",
  "sandbox-api.paddle.com": "Paddle",
  "searchconsole.googleapis.com": "Google Search Console",
  "treg.to": "treg",
  "us.posthog.com": "PostHog",
  "video.bsky.app": "Bluesky",
  "www.bing.com": "Bing",
  "www.google-analytics.com": "Google Analytics",
  "www.googleapis.com": "YouTube (Google)",
  "www.linkedin.com": "LinkedIn",
  "www.marketing-cli.com": "www.marketing-cli.com",
  "www.youtube.com": "YouTube",
  "yandex.com": "Yandex",
  "youtube.googleapis.com": "YouTube (Google)",
};

/** Only a link for the person, a source, a name to compare with, or an example. The program never asks these. */
export const ONLY_NAMED = new Set([
  "ads.tiktok.com", "adstransparency.google.com", "aistudio.google.com", "api.slack.com", "app.dataforseo.com",
  "app.slack.com", "bsky.app", "builtwith.com", "bun.sh", "chatgpt.com", "code.claude.com",
  "console.cloud.google.com", "console.x.com", "developer.amazon.com", "developers.facebook.com",
  "developers.google.com", "developers.openai.com", "developers.tiktok.com", "docs.grok.com", "docs.mistral.ai",
  "docs.npmjs.com", "docs.perplexity.ai", "docs.postiz.com", "docs.x.com", "duckduckgo.com", "elevenlabs.io",
  "ffmpeg.org", "help.instagram.com", "huggingface.co", "medium.com", "milled.com", "mxtoolbox.com",
  "news.ycombinator.com", "nodejs.org", "openai.com", "perplexity.ai", "platform.postiz.com", "postiz.com",
  "raw.githubusercontent.com", "remotion.dev", "resend.com", "search.google.com", "substack.com",
  "support.anthropic.com", "support.apple.com", "support.claude.com", "support.discord.com", "support.google.com",
  "support.reddithelp.com", "support.tiktok.com", "t.me", "tesseract-ocr.github.io", "the.page", "trends.google.com",
  "typefully.com", "web.archive.org", "web.telegram.org", "web.whatsapp.com", "www.apple.com", "www.facebook.com",
  "www.google.com", "www.instagram.com", "www.pinterest.com", "www.reddit.com", "www.threads.com", "www.tiktok.com",
  "www.w3.org", "x.com", "your-site.com",
]);

const EXAMPLE = /(?:\.example|\.invalid|\.test|^example\.(?:com|org|net))$/;

function* files(at) {
  if (fs.statSync(at).isFile()) { yield at; return; }
  for (const name of fs.readdirSync(at).sort()) yield* files(path.join(at, name));
}

/** Each address of a server in the program's own source, with the places where it stands. */
export function addresses(root = ROOT) {
  const found = new Map();
  for (const top of ["blood/core", "blood/mktg", "blood/server", "blood/app", "tools/clis", "bin", ".mcp.json"]) {
    const at = path.join(root, top);
    if (!fs.existsSync(at)) continue;
    for (const file of files(at)) {
      if (!/\.(?:blood|js|cjs|mjs|json)$/.test(file) || /_tests\.blood$|\.test\.mjs$/.test(file)) continue;
      // What follows the tests of a file in the same file is a test too.
      const source = fs.readFileSync(file, "utf8").split(/^(?:test "|@fixture)/m)[0];
      source.split("\n").forEach((line, i) => {
        if (/^\s*(?:\/\/|#|\*)/.test(line)) return;
        for (const [, host] of line.matchAll(/https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})\b/gi)) {
          const name = host.toLowerCase();
          if (EXAMPLE.test(name)) continue;
          found.set(name, [...(found.get(name) ?? []), `${path.relative(root, file)}:${i + 1}`]);
        }
      });
    }
  }
  return found;
}

/** What is wrong, in words. `page`: the text of PRIVACY.md. */
export function problems(found, page) {
  const out = [];
  for (const [host, places] of found) {
    if (ONLY_NAMED.has(host)) continue;
    const name = CONTACTED[host];
    if (!name) out.push(`${host} (${places[0]}) is not known here. Name the service in PRIVACY.md with what it gets and add it to CONTACTED, or to ONLY_NAMED when it is only a link`);
    else if (!page.includes(name)) out.push(`PRIVACY.md does not name ${name}, and ${places[0]} contacts ${host}`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const found = addresses();
  const all = problems(found, fs.readFileSync(path.join(ROOT, "PRIVACY.md"), "utf8"));
  for (const one of all) console.error(one);
  if (all.length > 0) process.exit(1);
  console.log(`PRIVACY.md names every service that the program contacts (${found.size} addresses looked at).`);
}
