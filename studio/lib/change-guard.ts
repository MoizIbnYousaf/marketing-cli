// lib/change-guard.ts -- who may change something, and in what form.
//
// The login alone does not say which page sent a request: a browser attaches
// the session cookie to requests from any page on localhost, another project's
// dev server included. So a change must also come from the dashboard itself, or
// from a program that sends the token.

import { hostname, networkInterfaces } from "node:os";
import { STUDIO_SESSION_COOKIE } from "./auth.ts";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);
const EVERY_ADDRESS = new Set(["0.0.0.0", "::", "[::]"]);

/** The addresses the dashboard is served on, as a browser writes them in `Origin`. */
export function dashboardOrigins(env: Record<string, string | undefined> = process.env): Set<string> {
  const port = env.DASHBOARD_PORT || "3000";
  const hosts = ["localhost", "127.0.0.1", "[::1]"];
  const bind = env.DASHBOARD_HOST;
  if (bind && EVERY_ADDRESS.has(bind)) {
    const own = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
    hosts.push(hostname(), ...own.map((a) => (a.family === "IPv6" ? `[${a.address}]` : a.address)));
  } else if (bind) {
    hosts.push(bind);
  }
  return new Set(hosts.flatMap((host) => {
    const url = `http://${host}:${port}`;
    return URL.canParse(url) ? [new URL(url).origin] : [];
  }));
}

export type ChangeRefusal = {
  readonly code: "UNAUTHORIZED" | "BAD_INPUT";
  readonly status: 403 | 415;
  readonly message: string;
  readonly fix: string;
};

/** Why this request may not change anything, or null when it may. Reads always may. */
export function changeRefusal(req: Request, origins: ReadonlySet<string>): ChangeRefusal | null {
  if (READS.has(req.method)) return null;

  // A browser names the sending page in `Origin` on every change. Without one,
  // only a caller that sends the token itself is trusted.
  const origin = req.headers.get("origin");
  const onlyCookie = !req.headers.has("authorization")
    && (req.headers.get("cookie") ?? "").includes(`${STUDIO_SESSION_COOKIE}=`);
  if (origin === null ? onlyCookie : !origins.has(origin)) {
    return {
      code: "UNAUTHORIZED",
      status: 403,
      message: "Changes are accepted only from the Studio dashboard",
      fix: "Use the dashboard that `mktg studio` opened, or call the API from a program with Authorization: Bearer <token>",
    };
  }

  // The other body types are the ones a page can send without asking first.
  const hasBody = Number(req.headers.get("content-length") ?? 0) > 0 || req.headers.has("transfer-encoding");
  const type = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (hasBody && type !== "application/json") {
    return {
      code: "BAD_INPUT",
      status: 415,
      message: "Request bodies must be JSON",
      fix: "Send Content-Type: application/json",
    };
  }
  return null;
}
