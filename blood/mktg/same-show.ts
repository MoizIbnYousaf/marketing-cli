// Calls of `mktg show` for same.ts, with a stand-in for Studio that answers what it was asked for.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Add = (more: { at?: string; env?: Record<string, string>; screen?: boolean; color?: boolean; fuller?: boolean }, ...all: string[][]) => void;

const fault = (says: string, where: string | null) => ({ rule: where ? "cut-off" : "missing", width: "phone", says, where, words: null, px: where ? 34.5 : null });
/** What Studio found, by a word in the name of the file. */
const LOOKS: Record<string, object> = {
  faulty: { state: "faults", why: "The page is very long, so its end was not looked at.", faults: [fault('On a phone the button "Book \u001b[2Ja table" is cut off by 35 px on the right.', "#book > a:nth-of-type(2)"), fault("marketing/logo.png is not there.", null)], more: 1234 },
  unchecked: { state: "unchecked", why: "The page was not checked: it took too long.", faults: [], more: 0 },
  clean: { state: "clean", why: null, faults: [], more: 0 },
};

export function shows(add: Add, shop: string): void {
  const root = join(shop, "show"), pages = ["faulty.html", "clean.html", "un checked.html", "refused.html", "caf\u00e9's.html"];
  mkdirSync(join(root, "marketing/landing"), { recursive: true });
  for (const name of pages) writeFileSync(join(root, "marketing/landing", name), "<!doctype html>");
  writeFileSync(join(shop, "elsewhere.html"), "<!doctype html>");
  const studio = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async (request) => {
    const { pathname, search } = new URL(request.url);
    if (pathname === "/api/health") return Response.json({ ok: true, version: "1", subscribers: 1 });
    if (request.headers.get("authorization") !== `Bearer ${"t".repeat(40)}`) return Response.json({ ok: false, error: { code: "UNAUTHORIZED", message: "Who are you?" } }, { status: 401 });
    if (pathname === "/api/project/current") return Response.json({ ok: true, data: { root } });
    const asked = await request.json() as { path: string; because?: string; anyway?: boolean };
    if (asked.path.includes("refused")) return Response.json({ ok: false, error: { code: "BAD_INPUT", message: "Studio does not show that", fix: "Show a page" } }, { status: 400 });
    const look = LOOKS[Object.keys(LOOKS).find((word) => asked.path.replace(" ", "").includes(word)) ?? "clean"];
    return Response.json({ ok: true, data: { shown: !(look === LOOKS.faulty && !asked.anyway) && asked.because !== "Nobody looks", id: "a1", path: asked.path, at: "/made/a1", look, heard: `${pathname}${search} ${JSON.stringify(asked)}` } });
  } });
  studio.unref();
  const env = { STUDIO_PORT: String(studio.port), MKTG_STUDIO_TOKEN: "t".repeat(40) }, as = ["--as", "codex"];
  const at = (name: string): string => `marketing/landing/${name}`;

  add({ at: "show", env }, ["show"], ["show", ...as], ["show", at("clean.html")], ["show", at("clean.html"), "--as"], ["show", at("clean.html"), at("faulty.html"), ...as], ["show", at("gone.html"), ...as], ["show", "../elsewhere.html", ...as], ["show", ".", ...as], ["show", at("refused.html"), ...as], ["show", at("clean.html"), ...as, "--loud"],
    ...pages.slice(0, 3).concat(pages[4]!).flatMap((name) => [[], ["--dry-run"], ["--anyway"], ["--because", "The \"new\" headline"], ["--because", "Nobody looks"], ["--anyway", "--dry-run"]].map((more) => ["show", at(name), ...as, ...more])),
    ["show", join(root, at("clean.html")), "--as", "claude code"], ["show", at("clean.html"), ...as, "--fields", "path,look.state"], ["show", at("clean.html"), ...as, "--input", '{"because":"x"}']);
  add({ at: "show", env, screen: true }, ["show", at("faulty.html"), ...as], ["show", at("un checked.html"), ...as], ["show", at("clean.html"), ...as, "--dry-run"], ["show", at("clean.html"), ...as, "--because", "Nobody looks"]);
  add({ at: "show", env, screen: true, color: true }, ["show", at("faulty.html"), ...as, "--anyway"]);
  add({ at: "show/marketing", env }, ["show", "landing/clean.html", ...as], ["show", "./landing/../landing/faulty.html", ...as]);
  add({ at: "show", env: { ...env, STUDIO_PORT: "9" } }, ["show", at("clean.html"), ...as]);
  add({ at: "show", env: { ...env, MKTG_STUDIO_TOKEN: "o".repeat(40) } }, ["show", at("clean.html"), ...as]);
  add({ at: "ads", env }, ["show", join(root, at("clean.html")), ...as]);
}
