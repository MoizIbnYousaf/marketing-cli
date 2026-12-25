// Calls of `mktg cmo` for same.ts. The agent programs are made up, and so is the Studio that says who the CMO is.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Add = (more: { at?: string; as?: string; env?: Record<string, string>; screen?: boolean; timed?: boolean; keyed?: boolean; writes?: boolean; stdin?: string }, ...all: string[][]) => void;

const SAID = "Got it. Routing to /seo-content because your keyword plan is fresh. I recommend this.";
const at = "2026-12-01T09:00:00.000Z", codex = { agent: "codex", app: "Codex", since: at, state: "working", doing: "Writing the plan" }, other = { agent: "claude", app: null, since: at, state: "away", doing: null };
/** What is open, by the name of whoever asks. */
const OPEN: Record<string, object[]> = {
  codex: [
    { id: 3, kind: "talk", text: "Make it\u001b[2J shorter", about: null, createdAt: at, agent: "codex", state: "open" },
    { id: 4, kind: "talk", text: "This button", about: { kind: "made", page: "/made/a1", label: "Landing page", words: "Order", made: { path: "marketing/it's.html" } }, createdAt: at, agent: "codex", state: "open", pictures: [{ path: ".mktg/talk/a.png", name: "a.png" }] },
  ],
  nobody: [],
};

// An empty `--reply` is not here: today's command waits on as if nothing had been said, and Blood refuses it.
export function cmos(add: Add, shop: string, places: readonly string[]): void {
  const closed = { STUDIO_PORT: "9" };
  // Today's command dies on a plan without the day it starts, which an older version wrote (src/core/growth/plan.ts, planView).
  const dies = (place: string): boolean => { const file = join(shop, place, "marketing/growth.json"); return existsSync(file) && /"plan":\{(?!.*"starts")/.test(readFileSync(file, "utf8")); };
  for (const place of places.filter((p) => !dies(p))) add({ at: place, env: closed, keyed: true }, ["cmo", "brief"], ["cmo", "brief", "--fields", "today,areas.area"]);
  add({ at: "full", env: closed, screen: true }, ["cmo", "brief"], ["cmo", "who"]);
  for (const words of [["who"], ["take"], ["leave"], ["listen"]]) add({ at: "full", env: closed }, ["cmo", ...words], ["cmo", ...words, "--as"], ["cmo", ...words, "--as", "codex"], ["cmo", ...words, "--as", "codex", "--dry-run"], ["cmo", ...words, "--as", "a\u0001b"], ["cmo", ...words, "--as", "x".repeat(90)]);
  add({ at: "full", env: closed }, ...[["--for", "soon"], ["--for", "-1"], ["--for", "99999"], ["--to", "x", "--reply", "a"], ["--to", "3"], ["--choices", '["a","b"]'], ["--reply", "a", "--choices", "a"], ["--reply", "a", "--choices", '["a"]'], ["--reply", "a", "--choices", '["a","b","c","d","e"]']]
    .flatMap((more) => [["cmo", "listen", "--as", "codex", ...more], ["cmo", "listen", "--as", "codex", ...more, "--dry-run"]]), ["cmo", "take", "--as", "codex", "--because", "The \"person\" asked", "--dry-run"], ["cmo", "take", "--as", "codex", "--app", "Codex", "--dry-run"]);

  const studio = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async (request) => {
    const { pathname, searchParams } = new URL(request.url), ok = (data: unknown, meta?: object): Response => Response.json({ ok: true, data, ...(meta ? { meta } : {}) });
    if (pathname === "/api/health") return ok({ version: "1", subscribers: 1 });
    if (request.headers.get("authorization") !== `Bearer ${"t".repeat(40)}`) return Response.json({ ok: false, error: { code: "UNAUTHORIZED", message: "Who are you?" } }, { status: 401 });
    if (pathname === "/api/project/current") return ok({ root: join(shop, "full") });
    if (pathname === "/api/cmo" || pathname === "/api/cmo/take" || pathname === "/api/cmo/leave") return ok({ cmo: codex, agents: [codex, other], before: null });
    if (pathname === "/api/agent-requests") return ok(OPEN[searchParams.get("agent") ?? "codex"] ?? [], { cmo: "codex", pages: [] });
    return Response.json({ ok: false, error: { code: "CONFLICT", message: "Studio does not take that now", fix: "Ask later" } }, { status: 409 });
  } });
  studio.unref();
  const env = { STUDIO_PORT: String(studio.port), MKTG_STUDIO_TOKEN: "t".repeat(40) };
  add({ at: "full", env }, ["cmo", "who"], ["cmo", "who", "--fields", "cmo.agent"], ["cmo", "leave", "--as", "codex"], ["cmo", "listen", "--as", "codex", "--for", "0"], ["cmo", "listen", "--as", "claude", "--for", "0"], ["cmo", "listen", "--as", "codex", "--reply", "Done", "--for", "0"], ["cmo", "listen", "--as", "codex", "--reply", "Done", "--to", "3", "--dry-run"]);
  add({ at: "full", env, screen: true }, ["cmo", "who"], ["cmo", "listen", "--as", "codex", "--for", "0"]);

  const bin = join(shop, "agents");
  mkdirSync(join(bin, "broken"), { recursive: true });
  const program = (file: string, act: string): void => { writeFileSync(join(bin, file), `#!/bin/sh\n[ "$1" = --version ] && { echo "made-up 1.2.3"; exit 0; }\n${act}\n`); chmodSync(join(bin, file), 0o755); };
  program("claude", `echo '${JSON.stringify({ result: SAID, session_id: "s-1" })}'`); program("codex", `echo "$@"; echo '${SAID}'`); program("agy", `printf '%s\\n' "$@"`);
  program("broken/claude", "echo '{half'"); program("broken/codex", "echo no >&2; exit 3");
  const with_ = (more: string) => ({ ...closed, PATH: `${more}:/usr/bin:/bin`, MKTG_CMO_BIN: "" });
  for (const runner of [[], ["--runner", "auto"], ["--runner", "claude"], ["--runner", "codex"], ["--runner", "agy"], ["--runner", "vim"], ["--runner"]]) for (const path of [bin, join(bin, "broken"), "/nowhere"])
    add({ at: "full", env: with_(path), timed: true }, ["cmo", "audit \"my\" $(id) page", ...runner], ["cmo", "audit my page", ...runner, "--dry-run"]);
  add({ at: "full", env: with_(bin), timed: true }, ["cmo"], ["cmo", ""], ["cmo", "  "], ["cmo", "--dry-run"], ["cmo", "take", "the", "lead"], ["cmo", "who", "--runner", "codex"], ["cmo", "audit", "--timeout", "0"], ["cmo", "audit", "--timeout", "x"], ["cmo", "audit", "--timeout", "9999999"], ["cmo", "audit", "--timeout"],
    ["cmo", "audit", "--model", "sonnet"], ["cmo", "audit", "--model", "sonnet", "--runner", "codex", "--dry-run"], ["cmo", "audit", "--allowed-tools", "Bash(mktg *)", "--dry-run"], ["cmo", "audit", "--allowed-tools", "Read", "--runner", "codex"], ["cmo", "audit\u0001it"], ["cmo", "x".repeat(20_000)], ["cmo", "audit", "--fields", "routing.skillSuggested"]);
  // What a dry run would do, on a screen, is one text in Blood. Today's command prints the same as JSON below it.
  add({ at: "full", env: with_(bin), screen: true, timed: true }, ["cmo", "audit"]);
}
