import { createDbFromEnv, SqliteDb } from "./db.ts";
import { createCloudApp } from "./server.ts";
import { TokenVault } from "./vault.ts";

async function main(): Promise<void> {
  const command = process.argv[2] ?? "serve";

  if (command === "migrate") {
    const db = createDbFromEnv(process.env);
    try {
      const applied = await db.migrate();
      console.log(
        JSON.stringify({
          ok: true,
          command: "migrate",
          backend: db.backend,
          ...(db instanceof SqliteDb ? { sqlite_path: db.path } : {}),
          applied,
        }),
      );
    } finally {
      await db.close();
    }
    return;
  }

  // Fail closed immediately if AES-256-GCM master key is missing
  const vault = TokenVault.fromEnv(process.env);
  const sealKey = process.env.MKTG_SEAL_KEY;
  if (!sealKey || sealKey.trim().length < 16) {
    throw new Error("MKTG_SEAL_KEY is required (fail-closed)");
  }
  const db = createDbFromEnv(process.env);

  if (
    command === "serve" &&
    db.backend === "sqlite" &&
    (process.env.MKTG_AUTO_MIGRATE ?? "true").toLowerCase() !== "false"
  ) {
    await db.migrate();
  }

  const app = createCloudApp({
    db,
    vault,
    sealKey,
    publicUrl: process.env.MKTG_PUBLIC_URL,
    healthchecksPingUrl: process.env.HEALTHCHECKS_PING_URL,
    lateAfterSeconds: Number.parseInt(process.env.LATE_AFTER_SECONDS ?? "10800", 10),
    videoPollTimeoutSeconds: Number.parseInt(
      process.env.X_VIDEO_POLL_TIMEOUT_SECONDS ?? "1200",
      10,
    ),
    atomicRollback: (process.env.THREAD_ATOMIC_ROLLBACK ?? "true").toLowerCase() !== "false",
    verifyRemoteR2: true,
  });

  if (command === "watchdog") {
    try {
      const report = await app.runWatchdog();
      console.log(JSON.stringify({ ok: true, command: "watchdog", report }));
    } finally {
      await db.close();
    }
    return;
  }

  if (command !== "serve") {
    console.error(`Unknown command "${command}". Expected: serve | migrate | watchdog`);
    process.exit(1);
  }

  const mode = (process.env.MKTG_CLOUD_MODE ?? "single-node").toLowerCase();
  const port = Number.parseInt(process.env.PORT ?? "8080", 10);

  let stopScheduler: (() => void) | null = null;
  if (mode === "single-node" || mode === "worker") {
    stopScheduler = app.startSchedulerLoop(10_000);
  }

  let server: ReturnType<typeof Bun.serve> | null = null;
  if (mode === "single-node" || mode === "api") {
    server = Bun.serve({
      port,
      fetch: (req) => app.fetch(req),
    });
    console.log(
      JSON.stringify({
        ok: true,
        command: "serve",
        mode,
        backend: db.backend,
        ...(db instanceof SqliteDb ? { sqlite_path: db.path } : {}),
        port: server.port,
      }),
    );
  } else {
    console.log(
      JSON.stringify({
        ok: true,
        command: "serve",
        mode,
        backend: db.backend,
        ...(db instanceof SqliteDb ? { sqlite_path: db.path } : {}),
      }),
    );
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(JSON.stringify({ event: "drain_start", signal }));
    stopScheduler?.();
    await app.beginDrain();
    if (server) {
      await Promise.race([
        Promise.resolve(server.stop()),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
      server.stop(true);
    }
    await db.close();
    console.log(JSON.stringify({ event: "drain_complete", signal }));
    process.exit(0);
  };

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
}

if (import.meta.main) {
  main().catch((err) => {
    console.error("[mktg-cloud] fatal:", err);
    process.exit(1);
  });
}
